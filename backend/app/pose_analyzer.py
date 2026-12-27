"""Pure-Python 3D Tennis Biomechanics Scoring Engine.

Receives 33-point 3D pose landmarks extracted by MediaPipe Pose Landmarker (Full)
(either from the browser WebGL/WASM engine or a server worker), detects individual
swing attempts via adaptive peak wrist-velocity segmentation, computes 3D joint
angles & rotational kinematics, evaluates stroke-specific mechanics rubrics, and
optionally stores annotated phase keyframe JPEGs.
"""
from __future__ import annotations

import base64
import math
import statistics
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from .models import (
    AnalysisResult,
    AttemptDetail,
    FrequencyRating,
    MechanicsFeatureResult,
    PoseFramePacket,
    SwingPhaseKeyframe,
    TimelinePoint,
    VideoInfo,
)
from .strokes import FeatureSpec, get_stroke_spec

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
STORAGE_DIR = BASE_DIR / "storage"
KEYFRAMES_DIR = STORAGE_DIR / "keyframes"

POSE_FULL_PATH = MODELS_DIR / "pose_landmarker_full.task"
POSE_LITE_PATH = MODELS_DIR / "pose_landmarker_lite.task"

# MediaPipe Pose landmark indices
L_SHOULDER, R_SHOULDER = 11, 12
L_ELBOW, R_ELBOW = 13, 14
L_WRIST, R_WRIST = 15, 16
L_HIP, R_HIP = 23, 24
L_KNEE, R_KNEE = 25, 26
L_ANKLE, R_ANKLE = 27, 28


def _sub(a: Tuple[float, float, float], b: Tuple[float, float, float]) -> Tuple[float, float, float]:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _add(a: Tuple[float, float, float], b: Tuple[float, float, float]) -> Tuple[float, float, float]:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _scale(a: Tuple[float, float, float], s: float) -> Tuple[float, float, float]:
    return (a[0] * s, a[1] * s, a[2] * s)


def _dot(a: Tuple[float, float, float], b: Tuple[float, float, float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _norm(a: Tuple[float, float, float]) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def _angle_3pt(
    a: Tuple[float, float, float],
    b: Tuple[float, float, float],
    c: Tuple[float, float, float],
) -> float:
    v1 = _sub(a, b)
    v2 = _sub(c, b)
    n1 = _norm(v1)
    n2 = _norm(v2)
    if n1 < 1e-6 or n2 < 1e-6:
        return 180.0
    cos_ang = max(-1.0, min(1.0, _dot(v1, v2) / (n1 * n2)))
    return math.degrees(math.acos(cos_ang))


def _horiz_yaw_deg(
    left_pt: Tuple[float, float, float],
    right_pt: Tuple[float, float, float],
) -> float:
    dx = right_pt[0] - left_pt[0]
    dz = right_pt[2] - left_pt[2]
    if abs(dx) < 1e-6 and abs(dz) < 1e-6:
        return 0.0
    return abs(math.degrees(math.atan2(abs(dz), max(abs(dx), 1e-5))))


def _signed_yaw_deg(
    left_pt: Tuple[float, float, float],
    right_pt: Tuple[float, float, float],
) -> float:
    return math.degrees(math.atan2(right_pt[2] - left_pt[2], right_pt[0] - left_pt[0]))


def _trunk_lean_deg(
    mid_hip: Tuple[float, float, float],
    mid_shoulder: Tuple[float, float, float],
) -> float:
    vec = _sub(mid_shoulder, mid_hip)
    n = _norm(vec)
    if n < 1e-6:
        return 0.0
    cos_ang = max(-1.0, min(1.0, _dot(vec, (0.0, -1.0, 0.0)) / n))
    return math.degrees(math.acos(cos_ang))


def _smooth_series(values: List[float], radius: int = 2) -> List[float]:
    """Symmetric Gaussian-like moving average smoothing."""
    n = len(values)
    if n < 3:
        return list(values)
    out: List[float] = []
    for i in range(n):
        lo = max(0, i - radius)
        hi = min(n, i + radius + 1)
        total = 0.0
        wsum = 0.0
        for j in range(lo, hi):
            w = float((radius + 1) - abs(i - j))
            total += values[j] * w
            wsum += w
        out.append(total / wsum if wsum > 0 else values[i])
    return out


def _percentile(values: List[float], pct: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    idx = (len(s) - 1) * (pct / 100.0)
    lo = int(math.floor(idx))
    hi = int(math.ceil(idx))
    if lo == hi:
        return s[lo]
    return s[lo] + (s[hi] - s[lo]) * (idx - lo)


def _find_peaks(signal: List[float], min_distance: int, height: float, prominence: float) -> List[int]:
    """Adaptive local-maximum peak finder with distance & prominence filtering."""
    n = len(signal)
    candidates: List[Tuple[float, int]] = []
    for i in range(1, n - 1):
        val = signal[i]
        if val < height:
            continue
        if val >= signal[i - 1] and val >= signal[i + 1] and (val > signal[i - 1] or val > signal[i + 1]):
            lo = max(0, i - min_distance)
            hi = min(n, i + min_distance + 1)
            left_min = min(signal[lo:i]) if i > lo else val
            right_min = min(signal[i + 1:hi]) if i + 1 < hi else val
            prom = val - max(left_min, right_min)
            if prom >= prominence:
                candidates.append((val, i))

    # Greedy non-maximum suppression by height
    candidates.sort(reverse=True)
    selected: List[int] = []
    for _, idx in candidates:
        if all(abs(idx - prev) >= min_distance for prev in selected):
            selected.append(idx)
    selected.sort()
    return selected


def _rate_frequency(pass_count: int, partial_count: int, total_viewed: int) -> Optional[FrequencyRating]:
    if total_viewed == 0:
        return None
    score = (pass_count + 0.5 * partial_count) / total_viewed
    if score >= 0.90:
        return "Always"
    if score >= 0.68:
        return "Often"
    if score >= 0.42:
        return "Sometimes"
    if score >= 0.18:
        return "Rarely"
    return "Never"


def _evaluate_value(value: float, spec: FeatureSpec) -> str:
    lo, hi = spec.pass_range
    if lo <= value <= hi:
        return "pass"
    plo, phi = spec.partial_range
    if plo <= value <= phi:
        return "partial"
    return "fail"


def _extract_ffmpeg_keyframe(video_path: Optional[Path], timestamp_s: float, out_path: Path) -> bool:
    if not video_path or not video_path.exists():
        return False
    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        f"{max(0.0, timestamp_s):.3f}",
        "-i",
        str(video_path),
        "-frames:v",
        "1",
        "-vf",
        "scale='min(640,iw)':-2",
        "-q:v",
        "4",
        str(out_path),
    ]
    proc = subprocess.run(cmd, capture_output=True)
    return proc.returncode == 0 and out_path.exists()


def _save_base64_image(data_url: str, out_path: Path) -> bool:
    try:
        payload = data_url.split(",", 1)[1] if "," in data_url else data_url
        out_path.write_bytes(base64.b64decode(payload))
        return True
    except Exception:
        return False


def score_pose_frames(
    video_info: VideoInfo,
    video_path: Optional[Path],
    stroke_id: str,
    handedness: str,
    frames: List[PoseFramePacket],
    processing_time_s: float = 0.0,
    model_name: str = "MediaPipe Pose Landmarker (Full · 33 3D landmarks)",
    client_keyframes: Optional[Dict[str, str]] = None,
) -> AnalysisResult:
    """Analyze a sequence of MediaPipe Pose Landmarker frames into a full mechanics assessment."""
    t0 = time.time()
    KEYFRAMES_DIR.mkdir(parents=True, exist_ok=True)
    stroke_spec = get_stroke_spec(stroke_id)

    is_left = handedness == "left"
    dom_wrist_idx = L_WRIST if is_left else R_WRIST
    alt_wrist_idx = R_WRIST if is_left else L_WRIST
    dom_elbow_idx = L_ELBOW if is_left else R_ELBOW
    dom_shoulder_idx = L_SHOULDER if is_left else R_SHOULDER

    records: List[Dict] = []
    frames_processed = len(frames)
    frames_with_pose = 0

    for fr in frames:
        if not fr.has_pose or not fr.landmarks or len(fr.landmarks) < 29:
            records.append(
                {
                    "sample_idx": len(records),
                    "time_s": round(fr.time_s, 3),
                    "has_pose": False,
                    "conf": 0.0,
                }
            )
            continue

        frames_with_pose += 1
        lms = fr.landmarks
        wlms = fr.world_landmarks if fr.world_landmarks and len(fr.world_landmarks) >= 29 else lms

        def wp(i: int) -> Tuple[float, float, float]:
            p = wlms[i]
            return (float(p.x), float(p.y), float(p.z))

        l_sh, r_sh = wp(L_SHOULDER), wp(R_SHOULDER)
        l_hip, r_hip = wp(L_HIP), wp(R_HIP)
        l_knee, r_knee = wp(L_KNEE), wp(R_KNEE)
        l_ank, r_ank = wp(L_ANKLE), wp(R_ANKLE)
        dom_sh, dom_el, dom_wr = wp(dom_shoulder_idx), wp(dom_elbow_idx), wp(dom_wrist_idx)

        mid_sh = _scale(_add(l_sh, r_sh), 0.5)
        mid_hip = _scale(_add(l_hip, r_hip), 0.5)
        mid_ank = _scale(_add(l_ank, r_ank), 0.5)
        body_h = max(0.35, _norm(_sub(mid_sh, mid_ank)))

        ys = [float(p.y) for p in lms]
        box_h = max(0.08, max(ys) - min(ys))

        sh_turn = _horiz_yaw_deg(l_sh, r_sh)
        sh_yaw_s = _signed_yaw_deg(l_sh, r_sh)
        hip_yaw_s = _signed_yaw_deg(l_hip, r_hip)
        x_factor = min(90.0, abs(((sh_yaw_s - hip_yaw_s + 180.0) % 360.0) - 180.0))

        l_knee_ang = _angle_3pt(l_hip, l_knee, l_ank)
        r_knee_ang = _angle_3pt(r_hip, r_knee, r_ank)
        knee_ang = (l_knee_ang + r_knee_ang) / 2.0
        elbow_ang = _angle_3pt(dom_sh, dom_el, dom_wr)
        trunk_lean = _trunk_lean_deg(mid_hip, mid_sh)

        wrist_rel_sh_pct = (mid_sh[1] - dom_wr[1]) / body_h * 100.0
        wrist_ext_pct = _norm(_sub(dom_wr, mid_sh)) / body_h * 100.0

        vis_vals = [
            float(lms[i].visibility if lms[i].visibility is not None else 1.0)
            for i in (dom_shoulder_idx, dom_elbow_idx, dom_wrist_idx, L_HIP, R_HIP, L_KNEE, R_KNEE)
        ]
        conf = sum(vis_vals) / len(vis_vals)

        records.append(
            {
                "sample_idx": len(records),
                "time_s": round(fr.time_s, 3),
                "has_pose": True,
                "conf": conf,
                "dom_wr_2d": (float(lms[dom_wrist_idx].x), float(lms[dom_wrist_idx].y)),
                "alt_wr_2d": (float(lms[alt_wrist_idx].x), float(lms[alt_wrist_idx].y)),
                "box_h": box_h,
                "wrist_rel_sh_pct": wrist_rel_sh_pct,
                "wrist_ext_pct": wrist_ext_pct,
                "sh_turn": sh_turn,
                "x_factor": x_factor,
                "knee_ang": knee_ang,
                "elbow_ang": elbow_ang,
                "trunk_lean": trunk_lean,
            }
        )

    pose_rate = (frames_with_pose / frames_processed) if frames_processed > 0 else 0.0
    warnings: List[str] = []
    if frames_with_pose < 6:
        warnings.append(
            "Very few player poses were detected. Try a clearer clip where the player's full body is visible."
        )

    # Estimate effective sampling fps
    times = [r["time_s"] for r in records]
    if len(times) >= 2 and times[-1] > times[0]:
        effective_fps = max(1.0, (len(times) - 1) / (times[-1] - times[0]))
    else:
        effective_fps = 12.0

    # Wrist velocities (body heights per second)
    valid_indices = [i for i, r in enumerate(records) if r["has_pose"]]
    wrist_speeds = [0.0] * len(records)
    dom_energy = 0.0
    alt_energy = 0.0

    for k in range(1, len(valid_indices)):
        i_prev = valid_indices[k - 1]
        i_curr = valid_indices[k]
        dt = records[i_curr]["time_s"] - records[i_prev]["time_s"]
        if 0.01 < dt < 0.6:
            bh = (records[i_curr]["box_h"] + records[i_prev]["box_h"]) / 2.0
            dx_d = records[i_curr]["dom_wr_2d"][0] - records[i_prev]["dom_wr_2d"][0]
            dy_d = records[i_curr]["dom_wr_2d"][1] - records[i_prev]["dom_wr_2d"][1]
            dx_a = records[i_curr]["alt_wr_2d"][0] - records[i_prev]["alt_wr_2d"][0]
            dy_a = records[i_curr]["alt_wr_2d"][1] - records[i_prev]["alt_wr_2d"][1]
            spd_d = math.hypot(dx_d, dy_d) / bh / dt
            spd_a = math.hypot(dx_a, dy_a) / bh / dt
            dom_energy += spd_d
            alt_energy += spd_a
            wrist_speeds[i_curr] = min(spd_d, 18.0)

    wrist_speeds_smooth = _smooth_series(wrist_speeds, radius=2)

    min_dist = max(4, int(round(effective_fps * 1.1)))
    non_zero = [s for s in wrist_speeds_smooth if s > 0.1]
    peaks: List[int] = []
    if len(non_zero) >= 5:
        median_spd = statistics.median(non_zero)
        p75_spd = _percentile(non_zero, 75.0)
        prom = max(0.45, (p75_spd - median_spd) * 0.6)
        height_thresh = max(1.2, median_spd + prom * 0.5)
        peaks = _find_peaks(wrist_speeds_smooth, min_dist, height_thresh, prom)

    if not peaks and len(valid_indices) >= 10 and max(wrist_speeds_smooth, default=0.0) > 0.7:
        best_i = max(range(len(wrist_speeds_smooth)), key=lambda i: wrist_speeds_smooth[i])
        peaks = [best_i]
        warnings.append("Only 1 clear swing peak was detected automatically; verify with the video player.")
    elif len(peaks) > 12:
        peaks = sorted(sorted(peaks, key=lambda i: wrist_speeds_smooth[i], reverse=True)[:12])

    # Build timeline for Recharts
    stride = max(1, len(records) // 220)
    peak_set = set(peaks)
    timeline: List[TimelinePoint] = []
    for i in range(0, len(records), stride):
        r = records[i]
        if not r["has_pose"]:
            continue
        near_peak = any(abs(i - p) <= max(1, stride // 2) for p in peak_set)
        timeline.append(
            TimelinePoint(
                time_s=round(r["time_s"], 2),
                wrist_speed=round(wrist_speeds_smooth[i], 2),
                wrist_height_ratio=round(r["wrist_rel_sh_pct"], 1),
                shoulder_turn_deg=round(r["sh_turn"], 1),
                knee_angle_deg=round(r["knee_ang"], 1),
                elbow_angle_deg=round(r["elbow_ang"], 1),
                hip_shoulder_sep_deg=round(r["x_factor"], 1),
                trunk_lean_deg=round(r["trunk_lean"], 1),
                is_contact_peak=near_peak,
            )
        )

    # Extract per-swing biomechanical measurements
    swing_windows: List[Dict] = []
    for sw_num, pk in enumerate(peaks, start=1):
        prep_offset = max(2, int(round(effective_fps * 0.42)))
        follow_offset = max(2, int(round(effective_fps * 0.35)))
        lo_idx = max(0, pk - prep_offset)
        hi_idx = min(len(records) - 1, pk + follow_offset)

        prep_slice = [records[j] for j in range(lo_idx, max(lo_idx + 1, pk)) if records[j]["has_pose"]]
        contact_slice = [records[j] for j in range(max(0, pk - 1), min(len(records), pk + 2)) if records[j]["has_pose"]]
        follow_slice = [records[j] for j in range(min(len(records) - 1, pk + 1), hi_idx + 1) if records[j]["has_pose"]]
        if not contact_slice:
            continue

        prep_rec = min(prep_slice, key=lambda r: r["knee_ang"]) if prep_slice else contact_slice[0]
        contact_rec = records[pk] if records[pk]["has_pose"] else contact_slice[0]
        follow_rec = max(follow_slice, key=lambda r: r["wrist_rel_sh_pct"]) if follow_slice else contact_slice[-1]

        prep_knee = min(r["knee_ang"] for r in prep_slice) if prep_slice else contact_rec["knee_ang"]
        prep_turn = max(r["sh_turn"] for r in prep_slice) if prep_slice else contact_rec["sh_turn"]
        contact_elbow = sum(r["elbow_ang"] for r in contact_slice) / len(contact_slice)
        contact_trunk = sum(r["trunk_lean"] for r in contact_slice) / len(contact_slice)
        max_x_factor = max(r["x_factor"] for r in (prep_slice + contact_slice))

        prep_wr_h = max(r["wrist_rel_sh_pct"] for r in prep_slice) if prep_slice else contact_rec["wrist_rel_sh_pct"]
        slot_wr_h = min(r["wrist_rel_sh_pct"] for r in (prep_slice + contact_slice))
        contact_wr_h = contact_rec["wrist_rel_sh_pct"]
        follow_wr_h = max(r["wrist_rel_sh_pct"] for r in follow_slice) if follow_slice else contact_rec["wrist_rel_sh_pct"]
        follow_ext = max(r["wrist_ext_pct"] for r in follow_slice) if follow_slice else contact_rec["wrist_ext_pct"]

        all_slice = prep_slice + contact_slice + follow_slice
        avg_conf = sum(r["conf"] for r in all_slice) / len(all_slice)

        swing_windows.append(
            {
                "attempt_number": sw_num,
                "start_time_s": round(records[lo_idx]["time_s"], 2),
                "prep_time_s": round(prep_rec["time_s"], 2),
                "contact_time_s": round(contact_rec["time_s"], 2),
                "follow_through_time_s": round(follow_rec["time_s"], 2),
                "end_time_s": round(records[hi_idx]["time_s"], 2),
                "prep_rec": prep_rec,
                "contact_rec": contact_rec,
                "follow_rec": follow_rec,
                "avg_conf": avg_conf,
                "metrics": {
                    "prep_knee_angle": round(prep_knee, 1),
                    "prep_shoulder_turn": round(prep_turn, 1),
                    "max_hip_shoulder_sep": round(max_x_factor, 1),
                    "swing_vertical_drop": round(prep_wr_h - contact_wr_h, 1),
                    "swing_vertical_rise": round(follow_wr_h - slot_wr_h, 1),
                    "contact_elbow_angle": round(contact_elbow, 1),
                    "contact_trunk_lean": round(contact_trunk, 1),
                    "follow_wrist_height": round(follow_wr_h, 1),
                    "follow_extension_ratio": round(follow_ext, 1),
                },
            }
        )

    # Save keyframe snapshots (via client annotated dataUrl OR ffmpeg frame grab)
    keyframes: List[SwingPhaseKeyframe] = []
    attempt_contact_urls: Dict[int, str] = {}
    run_stamp = int(time.time())
    client_keyframes = client_keyframes or {}

    for sw in swing_windows[:6]:
        sw_num = sw["attempt_number"]
        for phase_name, rec, badge in (
            ("preparation", sw["prep_rec"], "Preparation"),
            ("contact", sw["contact_rec"], "Contact"),
            ("follow_through", sw["follow_rec"], "Follow-Through"),
        ):
            kf_filename = f"{video_info.video_id}_{run_stamp}_sw{sw_num}_{phase_name}.jpg"
            kf_path = KEYFRAMES_DIR / kf_filename
            saved = False
            key = f"{sw_num}_{phase_name}"
            if key in client_keyframes and client_keyframes[key]:
                saved = _save_base64_image(client_keyframes[key], kf_path)
            if not saved:
                saved = _extract_ffmpeg_keyframe(video_path, rec["time_s"], kf_path)
            if saved:
                kf_url = f"/media/keyframes/{kf_filename}"
                if phase_name == "contact":
                    attempt_contact_urls[sw_num] = kf_url
                keyframes.append(
                    SwingPhaseKeyframe(
                        attempt_number=sw_num,
                        phase=phase_name,  # type: ignore[arg-type]
                        timestamp_s=round(rec["time_s"], 2),
                        image_url=kf_url,
                        caption=f"Swing #{sw_num} · {badge} ({rec['time_s']:.2f}s)",
                        metrics={
                            "knee_angle_deg": round(rec["knee_ang"], 1),
                            "shoulder_turn_deg": round(rec["sh_turn"], 1),
                            "elbow_angle_deg": round(rec["elbow_ang"], 1),
                            "trunk_lean_deg": round(rec["trunk_lean"], 1),
                        },
                    )
                )

    # Evaluate every mechanics feature
    features_out: List[MechanicsFeatureResult] = []
    phase_bucket: Dict[str, List[float]] = {p["id"]: [] for p in stroke_spec.phases}
    strengths: List[str] = []
    areas_to_watch: List[str] = []
    rating_points = {"Always": 100.0, "Often": 80.0, "Sometimes": 55.0, "Rarely": 30.0, "Never": 10.0}

    for fspec in stroke_spec.features:
        attempts: List[AttemptDetail] = []
        vals: List[float] = []
        pass_c = partial_c = fail_c = 0

        for sw in swing_windows:
            val = sw["metrics"].get(fspec.metric_key)
            if val is None or sw["avg_conf"] < 0.30:
                attempts.append(
                    AttemptDetail(
                        attempt_number=sw["attempt_number"],
                        start_time_s=sw["start_time_s"],
                        prep_time_s=sw["prep_time_s"],
                        contact_time_s=sw["contact_time_s"],
                        follow_through_time_s=sw["follow_through_time_s"],
                        end_time_s=sw["end_time_s"],
                        rating="unclear",
                        metric_value=None,
                        metric_unit=fspec.metric_unit,
                        summary="Low landmark visibility during this attempt.",
                        keyframe_url=attempt_contact_urls.get(sw["attempt_number"]),
                    )
                )
                continue

            verdict = _evaluate_value(val, fspec)
            vals.append(val)
            if verdict == "pass":
                pass_c += 1
                msg = f"Measured {val:.1f}{fspec.metric_unit} — within target ({fspec.target_range_label})."
            elif verdict == "partial":
                partial_c += 1
                msg = f"Measured {val:.1f}{fspec.metric_unit} — borderline vs target ({fspec.target_range_label})."
            else:
                fail_c += 1
                msg = f"Measured {val:.1f}{fspec.metric_unit} — outside target ({fspec.target_range_label})."

            attempts.append(
                AttemptDetail(
                    attempt_number=sw["attempt_number"],
                    start_time_s=sw["start_time_s"],
                    prep_time_s=sw["prep_time_s"],
                    contact_time_s=sw["contact_time_s"],
                    follow_through_time_s=sw["follow_through_time_s"],
                    end_time_s=sw["end_time_s"],
                    rating=verdict,  # type: ignore[arg-type]
                    metric_value=round(val, 1),
                    metric_unit=fspec.metric_unit,
                    summary=msg,
                    keyframe_url=attempt_contact_urls.get(sw["attempt_number"]),
                )
            )

        clearly_viewed = pass_c + partial_c + fail_c
        freq_rating = _rate_frequency(pass_c, partial_c, clearly_viewed)
        avg_val = round(sum(vals) / len(vals), 1) if vals else None
        avg_conf = round(sum(sw["avg_conf"] for sw in swing_windows) / len(swing_windows), 2) if swing_windows else 0.0

        if freq_rating is not None and avg_val is not None:
            explanation = (
                f"Across {clearly_viewed} clearly tracked swing{'s' if clearly_viewed != 1 else ''}, "
                f"average {fspec.metric_name.lower()} was {avg_val:.1f}{fspec.metric_unit} "
                f"(target: {fspec.target_range_label}). "
                f"Breakdown: {pass_c} on target, {partial_c} partial, {fail_c} outside target."
            )
            pts = rating_points[freq_rating]
            phase_bucket[fspec.phase_id].append(pts)
            if pts >= 80.0:
                strengths.append(f"{fspec.title} ({freq_rating} · avg {avg_val:.1f}{fspec.metric_unit})")
            elif pts <= 55.0:
                areas_to_watch.append(f"{fspec.title} ({freq_rating} · avg {avg_val:.1f}{fspec.metric_unit})")
            missing_reason = None
            source = "ai"
        else:
            explanation = "Not enough clearly tracked swing attempts to compute a reliable frequency rating."
            missing_reason = "No clearly tracked attempts" if not swing_windows else "Low pose visibility"
            source = "unrecorded"

        features_out.append(
            MechanicsFeatureResult(
                feature_id=fspec.feature_id,
                phase_id=fspec.phase_id,
                order=fspec.order,
                title=fspec.title,
                evidence_level=fspec.evidence_level,
                prompt=fspec.prompt,
                clearly_viewed_attempts=clearly_viewed,
                total_attempts=len(swing_windows),
                rating=freq_rating,
                ai_suggested_rating=freq_rating,
                confidence=avg_conf,
                source=source,  # type: ignore[arg-type]
                missing_evidence_reason=missing_reason,
                primary_metric_name=fspec.metric_name,
                primary_metric_value=avg_val,
                primary_metric_unit=fspec.metric_unit,
                target_range_label=fspec.target_range_label,
                ai_explanation=explanation,
                coaching_cue=fspec.coaching_cue,
                rating_guide=fspec.rating_guide,
                acceptable_variations=fspec.acceptable_variations,
                attempts=attempts,
            )
        )

    phase_scores = {
        pid: round(sum(vals) / len(vals), 1) if vals else 0.0
        for pid, vals in phase_bucket.items()
    }
    all_pts = [p for vals in phase_bucket.values() for p in vals]
    overall_score = round(sum(all_pts) / len(all_pts), 1) if all_pts else 0.0

    detected_side = "left" if alt_energy > dom_energy * 1.35 else "right"
    if (handedness == "right" and detected_side == "left") or (handedness == "left" and detected_side == "right"):
        warnings.append(
            f"Movement energy appears stronger on the player's {detected_side} wrist than the selected {handedness}-handed setup. "
            "Check if this is a backhand view or verify handedness."
        )

    overall_summary = (
        f"Analyzed {frames_processed} sampled frames ({pose_rate * 100:.0f}% pose lock) for "
        f"{stroke_spec.label} ({handedness}-handed). Detected {len(swing_windows)} swing "
        f"attempt{'s' if len(swing_windows) != 1 else ''} with an overall mechanics index of {overall_score:.0f}/100."
    )

    total_time = round(processing_time_s + (time.time() - t0), 2)

    return AnalysisResult(
        video=video_info,
        model_name=model_name,
        analyzed_at=datetime.now(timezone.utc).isoformat(),
        frames_processed=frames_processed,
        frames_with_pose=frames_with_pose,
        pose_detection_rate=round(pose_rate, 3),
        processing_time_s=total_time,
        detected_swings_count=len(swing_windows),
        dominant_side_detected=detected_side,
        overall_score=overall_score,
        phase_scores=phase_scores,
        overall_summary=overall_summary,
        strengths=strengths[:4],
        areas_to_watch=areas_to_watch[:4],
        features=features_out,
        keyframes=keyframes,
        timeline=timeline,
        warnings=warnings,
        pose_tracks=[
            {
                "time_s": fr.time_s,
                "has_pose": fr.has_pose,
                "landmarks": [
                    {"x": round(p.x, 4), "y": round(p.y, 4), "v": round(p.visibility if p.visibility is not None else 1.0, 2)}
                    for p in (fr.landmarks or [])
                ],
            }
            for fr in frames[::max(1, len(frames) // 450)]
            if fr.has_pose and fr.landmarks
        ],
    )
