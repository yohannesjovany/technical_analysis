"""Video upload, YouTube import (yt-dlp), and ffmpeg/ffprobe metadata service."""
from __future__ import annotations

import json
import subprocess
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, Tuple

from . import database
from .models import VideoInfo

BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "storage"
UPLOADS_DIR = STORAGE_DIR / "uploads"
ANNOTATED_DIR = STORAGE_DIR / "annotated"
KEYFRAMES_DIR = STORAGE_DIR / "keyframes"

SAMPLE_YOUTUBE_URL = "https://www.youtube.com/watch?v=T11UOOEB2dM"
SAMPLE_VIDEO_ID = "sample_yt_T11UOOEB2dM"


def ensure_dirs() -> None:
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    ANNOTATED_DIR.mkdir(parents=True, exist_ok=True)
    KEYFRAMES_DIR.mkdir(parents=True, exist_ok=True)


def get_video_path(video_id: str) -> Optional[Path]:
    ensure_dirs()
    for ext in (".mp4", ".mov", ".webm", ".mkv", ".avi"):
        p = UPLOADS_DIR / f"{video_id}{ext}"
        if p.exists():
            return p
    return None


def probe_video_metadata(video_path: Path) -> Tuple[float, float, int, int]:
    """Return (duration_s, fps, width, height) using ffprobe."""
    cmd = [
        "ffprobe",
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(video_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise ValueError(f"Could not probe video file: {video_path.name}")

    data = json.loads(proc.stdout or "{}")
    duration_s = float(data.get("format", {}).get("duration") or 0.0)
    fps = 30.0
    width = 1280
    height = 720

    for stream in data.get("streams", []):
        if stream.get("codec_type") == "video":
            width = int(stream.get("width") or width)
            height = int(stream.get("height") or height)
            if not duration_s and stream.get("duration"):
                duration_s = float(stream["duration"])
            r_rate = stream.get("r_frame_rate") or stream.get("avg_frame_rate") or "30/1"
            if "/" in r_rate:
                num, den = r_rate.split("/", 1)
                try:
                    d = float(den)
                    if d > 0:
                        fps = float(num) / d
                except ValueError:
                    pass
            break

    return round(duration_s, 2), round(float(fps), 2), width, height


def ensure_h264_mp4(src_path: Path, dst_path: Path, max_duration_s: Optional[int] = None) -> Path:
    """Convert any video into browser-friendly H.264 MP4 (faststart)."""
    cmd = ["ffmpeg", "-y", "-i", str(src_path)]
    if max_duration_s and max_duration_s > 0:
        cmd += ["-t", str(max_duration_s)]
    cmd += [
        "-vf",
        "scale='min(1280,iw)':-2",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "23",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        str(dst_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True)
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg transcoding failed: {proc.stderr[-500:]}")
    return dst_path


def save_uploaded_video(filename: str, raw_bytes: bytes) -> VideoInfo:
    ensure_dirs()
    video_id = f"vid_{uuid.uuid4().hex[:10]}"
    suffix = Path(filename).suffix.lower() or ".mp4"
    raw_path = UPLOADS_DIR / f"{video_id}_raw{suffix}"
    final_path = UPLOADS_DIR / f"{video_id}.mp4"
    raw_path.write_bytes(raw_bytes)

    try:
        ensure_h264_mp4(raw_path, final_path, max_duration_s=180)
        if raw_path.exists():
            raw_path.unlink()
    except Exception:
        if final_path.exists():
            final_path.unlink()
        raw_path.rename(UPLOADS_DIR / f"{video_id}{suffix}")
        final_path = UPLOADS_DIR / f"{video_id}{suffix}"

    duration_s, fps, width, height = probe_video_metadata(final_path)
    info = VideoInfo(
        video_id=video_id,
        filename=filename,
        source_type="upload",
        title=Path(filename).stem,
        duration_s=duration_s,
        fps=fps,
        width=width,
        height=height,
        video_url=f"/media/uploads/{final_path.name}",
    )
    database.save_video(info, datetime.now(timezone.utc).isoformat())
    return info


def _find_ytdlp_bin() -> str:
    local_bin = BASE_DIR / "yt-dlp"
    if local_bin.exists():
        return str(local_bin)
    venv_bin = BASE_DIR / ".venv" / "bin" / "yt-dlp"
    if venv_bin.exists():
        return str(venv_bin)
    return "yt-dlp"


def import_youtube_video(
    url: str,
    max_duration_s: int = 90,
    fixed_video_id: Optional[str] = None,
    source_type: str = "youtube",
) -> VideoInfo:
    ensure_dirs()
    video_id = fixed_video_id or f"yt_{uuid.uuid4().hex[:10]}"
    final_path = UPLOADS_DIR / f"{video_id}.mp4"

    if fixed_video_id and final_path.exists():
        existing = database.get_video(fixed_video_id)
        if existing:
            return existing

    ytdlp_bin = _find_ytdlp_bin()

    title = "Tennis video"
    try:
        meta_proc = subprocess.run(
            [ytdlp_bin, "--no-playlist", "--dump-single-json", "--skip-download", url],
            capture_output=True,
            text=True,
            timeout=30,
        )
        if meta_proc.returncode == 0 and meta_proc.stdout.strip():
            meta = json.loads(meta_proc.stdout)
            title = meta.get("title") or title
    except Exception:
        pass

    raw_template = str(UPLOADS_DIR / f"{video_id}_raw.%(ext)s")
    dl_cmd = [
        ytdlp_bin,
        "--no-playlist",
        "-f",
        "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]/best",
        "--merge-output-format",
        "mp4",
        "-o",
        raw_template,
        url,
    ]
    if max_duration_s and max_duration_s > 0:
        dl_cmd += ["--download-sections", f"*0-{max_duration_s}"]

    proc = subprocess.run(dl_cmd, capture_output=True, text=True, timeout=240)
    raw_candidates = list(UPLOADS_DIR.glob(f"{video_id}_raw.*"))

    if proc.returncode != 0 or not raw_candidates:
        dl_cmd_fallback = [
            ytdlp_bin,
            "--no-playlist",
            "-f",
            "best[height<=720][ext=mp4]/best[height<=720]/best",
            "-o",
            raw_template,
            url,
        ]
        proc2 = subprocess.run(dl_cmd_fallback, capture_output=True, text=True, timeout=240)
        raw_candidates = list(UPLOADS_DIR.glob(f"{video_id}_raw.*"))
        if proc2.returncode != 0 or not raw_candidates:
            err_msg = (proc2.stderr or proc.stderr or "Unknown yt-dlp error")[-600:]
            raise RuntimeError(f"Could not download YouTube video: {err_msg}")

    raw_path = raw_candidates[0]
    try:
        ensure_h264_mp4(raw_path, final_path, max_duration_s=max_duration_s)
    finally:
        for p in raw_candidates:
            try:
                p.unlink()
            except OSError:
                pass

    duration_s, fps, width, height = probe_video_metadata(final_path)
    info = VideoInfo(
        video_id=video_id,
        filename=final_path.name,
        source_type=source_type,  # type: ignore[arg-type]
        source_url=url,
        title=title,
        duration_s=duration_s,
        fps=fps,
        width=width,
        height=height,
        video_url=f"/media/uploads/{final_path.name}",
    )
    database.save_video(info, datetime.now(timezone.utc).isoformat())
    return info


def get_or_register_sample_video() -> VideoInfo:
    """Return the pre-downloaded sample YouTube video if available, else download it."""
    ensure_dirs()
    existing = database.get_video(SAMPLE_VIDEO_ID)
    final_path = UPLOADS_DIR / f"{SAMPLE_VIDEO_ID}.mp4"
    if existing and final_path.exists():
        return existing
    if final_path.exists():
        duration_s, fps, width, height = probe_video_metadata(final_path)
        info = VideoInfo(
            video_id=SAMPLE_VIDEO_ID,
            filename=final_path.name,
            source_type="sample",
            source_url=SAMPLE_YOUTUBE_URL,
            title="Can a D2 Player Beat a D1 Player? - UTR 11 Tennis Highlights",
            duration_s=duration_s,
            fps=fps,
            width=width,
            height=height,
            video_url=f"/media/uploads/{final_path.name}",
        )
        database.save_video(info, datetime.now(timezone.utc).isoformat())
        return info
    return import_youtube_video(
        SAMPLE_YOUTUBE_URL,
        max_duration_s=75,
        fixed_video_id=SAMPLE_VIDEO_ID,
        source_type="sample",
    )
