"""FastAPI server for the Tennis Technical Assessment Web App."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from . import database, pose_analyzer, video_service
from .models import (
    AnalysisResult,
    Assessment,
    CreateAssessmentRequest,
    ScorePoseRequest,
    UpdateAssessmentRequest,
    VideoInfo,
    YouTubeImportRequest,
)
from .strokes import list_strokes_payload

BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "storage"

app = FastAPI(
    title="CourtSense · Tennis Technical Assessment API",
    version="1.0.0",
    description="Manual technical assessment setup + free AI pose-based mechanics assessment (MediaPipe Pose Landmarker).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    video_service.ensure_dirs()
    database.init_db()


# Serve uploaded videos, annotated overlays, and keyframes
video_service.ensure_dirs()
app.mount("/media", StaticFiles(directory=str(STORAGE_DIR)), name="media")


@app.get("/api/health")
def health() -> Dict:
    model_ready = (
        pose_analyzer.POSE_FULL_PATH.exists() or pose_analyzer.POSE_LITE_PATH.exists()
    )
    sample_exists = (video_service.UPLOADS_DIR / f"{video_service.SAMPLE_VIDEO_ID}.mp4").exists()
    return {
        "status": "ok",
        "pose_model_ready": model_ready,
        "sample_video_ready": sample_exists,
        "sample_youtube_url": video_service.SAMPLE_YOUTUBE_URL,
    }


@app.get("/api/strokes")
def get_strokes() -> List[Dict]:
    return list_strokes_payload()


# ---- Assessments CRUD ----


@app.get("/api/assessments", response_model=List[Assessment])
def list_assessments() -> List[Assessment]:
    return database.list_assessments()


@app.post("/api/assessments", response_model=Assessment)
def create_assessment(req: CreateAssessmentRequest) -> Assessment:
    now = datetime.now(timezone.utc).isoformat()
    setup = req.setup
    if not setup.observation_date:
        setup.observation_date = datetime.now().strftime("%Y-%m-%d")

    assessment = Assessment(
        id=f"asm_{uuid.uuid4().hex[:10]}",
        created_at=now,
        updated_at=now,
        status="draft",
        setup_locked=False,
        setup=setup,
    )
    return database.save_assessment(assessment)


@app.get("/api/assessments/{assessment_id}", response_model=Assessment)
def get_assessment(assessment_id: str) -> Assessment:
    asm = database.get_assessment(assessment_id)
    if not asm:
        raise HTTPException(status_code=404, detail="Assessment not found")
    return asm


@app.patch("/api/assessments/{assessment_id}", response_model=Assessment)
def update_assessment(assessment_id: str, req: UpdateAssessmentRequest) -> Assessment:
    asm = database.get_assessment(assessment_id)
    if not asm:
        raise HTTPException(status_code=404, detail="Assessment not found")

    if req.setup is not None:
        asm.setup = req.setup
    if req.status is not None:
        asm.status = req.status
    if req.setup_locked is not None:
        asm.setup_locked = req.setup_locked
    if req.observation_set_name is not None:
        asm.observation_set_name = req.observation_set_name
    if req.balls_observed is not None:
        asm.balls_observed = req.balls_observed
    if req.grip_observed is not None:
        asm.grip_observed = req.grip_observed
    if req.coach_features is not None:
        asm.coach_features = req.coach_features

    asm.updated_at = datetime.now(timezone.utc).isoformat()
    return database.save_assessment(asm)


@app.delete("/api/assessments/{assessment_id}")
def delete_assessment(assessment_id: str) -> Dict:
    deleted = database.delete_assessment(assessment_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Assessment not found")
    return {"deleted": True, "id": assessment_id}


# ---- Videos ----


@app.get("/api/videos", response_model=List[VideoInfo])
def list_videos() -> List[VideoInfo]:
    return database.list_videos()


@app.post("/api/videos/upload", response_model=VideoInfo)
async def upload_video(file: UploadFile = File(...)) -> VideoInfo:
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing filename")
    raw = await file.read()
    if len(raw) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    try:
        return video_service.save_uploaded_video(file.filename, raw)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Upload processing failed: {exc}")


@app.post("/api/videos/youtube", response_model=VideoInfo)
def import_youtube(req: YouTubeImportRequest) -> VideoInfo:
    url = req.url.strip()
    if not url or ("youtube.com" not in url and "youtu.be" not in url):
        raise HTTPException(status_code=400, detail="Please provide a valid YouTube URL.")
    try:
        return video_service.import_youtube_video(url, max_duration_s=req.max_duration_s)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/videos/sample", response_model=VideoInfo)
def load_sample_video() -> VideoInfo:
    try:
        return video_service.get_or_register_sample_video()
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


# ---- AI Pose Analysis ----


@app.post("/api/assessments/{assessment_id}/score-pose", response_model=Assessment)
def score_assessment_pose(assessment_id: str, req: ScorePoseRequest) -> Assessment:
    asm = database.get_assessment(assessment_id)
    if not asm:
        raise HTTPException(status_code=404, detail="Assessment not found")

    video_info = database.get_video(req.video_id)
    if not video_info:
        raise HTTPException(status_code=404, detail="Video not found")

    video_path = video_service.get_video_path(req.video_id)

    try:
        analysis: AnalysisResult = pose_analyzer.score_pose_frames(
            video_info=video_info,
            video_path=video_path,
            stroke_id=asm.setup.stroke_id,
            handedness=asm.setup.handedness,
            frames=req.frames,
            processing_time_s=req.processing_time_s,
            model_name=req.model_name,
            client_keyframes=req.client_keyframes,
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Biomechanics scoring failed: {exc}")

    asm.analysis = analysis
    asm.balls_observed = analysis.detected_swings_count
    asm.setup_locked = True
    asm.status = "analyzed"
    asm.coach_features = {f.feature_id: f for f in analysis.features}
    asm.updated_at = datetime.now(timezone.utc).isoformat()
    return database.save_assessment(asm)


@app.get("/api/assessments/{assessment_id}/export")
def export_assessment(assessment_id: str) -> JSONResponse:
    asm = database.get_assessment(assessment_id)
    if not asm:
        raise HTTPException(status_code=404, detail="Assessment not found")
    return JSONResponse(
        content=asm.model_dump(),
        headers={"Content-Disposition": f'attachment; filename="{assessment_id}.json"'},
    )
