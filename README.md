# CourtSense · Tennis Technical Assessment Web App

Full-stack tennis technical assessment web app built with **FastAPI** (backend), **MediaPipe Pose Landmarker** (free local AI 3D pose detection), and **React + Tailwind CSS** (frontend).

## Scope Implemented
1. **1 Setup (Manual Coach Configuration)**
   - Select test stroke (`Forehand slice`, `Forehand topspin`, `Two-handed backhand`, `One-handed backhand`, `Serve`, `Forehand volley`, `Backhand volley`) & dominant hand (`Right-handed` / `Left-handed`).
   - Configure Delivery (`Hand fed`, `Racket fed`, `Live rally`, `Ball machine`, `Self-fed (serve)`), Incoming pace, and Incoming height.
   - Interactive top-down SVG court diagram (`23.77 × 8.23 m · fixed player view`) with **Red / Orange / Yellow / Green** subdivisions, draggable/clickable **P** (player), **F** (feeder/partner), and **Landing target** selection.
   - Observer role & position, ball stage (`Red`, `Orange`, `Green`, `Yellow`), racket size, court layout, observation date, observer ID, player ID, and notes.
   - Auto-locks setup once AI mechanics evidence is recorded (with one-click unlock if needed).

2. **2 Mechanics (AI-Powered Pose Assessment)**
   - Upload any local video (`.mp4`, `.mov`, `.webm`, `.mkv`), import a YouTube URL via `yt-dlp`, or click **Load sample** to load the test video (`https://www.youtube.com/watch?v=T11UOOEB2dM`).
   - Runs **MediaPipe Pose Landmarker (Full)** (`@mediapipe/tasks-vision` + local `pose_landmarker_full.task` model & WASM runtime — 100% free, local, offline-capable, GPU/WebGL accelerated with CPU fallback) to extract 33 3D landmarks per frame with multi-person player tracking.
   - Sends raw 3D landmark sequences to the **FastAPI** biomechanics scoring engine, which detects individual swing attempts via adaptive peak wrist-velocity segmentation, computes 3D knee flexion, shoulder turn, hip–shoulder separation (X-factor), elbow extension, trunk lean, and vertical wrist path, saves phase keyframes via `ffmpeg`, and persists everything in SQLite.
   - Auto-populates every rubric feature card (`01 Preparation`, `02 Acceleration`, `03 Follow-Through`) with frequency rating (`Never`, `Rarely`, `Sometimes`, `Often`, `Always`), confidence score, exact measured metrics vs target range, per-attempt timestamps, coaching cues, and rating guides.
   - Coaches can confirm or override any AI rating, jump directly to any swing timestamp, inspect phase keyframes, toggle the **live synchronized `<canvas>` skeleton overlay** with wrist velocity trail right over video playback, and view interactive biomechanics timeline charts.

3. **3 Live ball & 4 Priorities**
   - Intentionally reserved as upcoming tabs (`Later`).

## Quick Start

```bash
cd "tennis-assessment-app"
chmod +x start.sh
./start.sh
```

Then open:
- Frontend: `http://localhost:5173`
- FastAPI Docs: `http://localhost:8000/docs`

### Manual Start
Backend:
```bash
cd tennis-assessment-app/backend
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Frontend:
```bash
cd tennis-assessment-app/frontend
npm run dev
```

## Notes
- SQLite database, uploaded videos, annotated videos, and keyframe snapshots are stored locally in `backend/storage/`.
- MediaPipe pose model (`pose_landmarker_full.task`) is stored in `backend/models/`.
- Export any assessment as structured JSON directly from the top-right download button.
