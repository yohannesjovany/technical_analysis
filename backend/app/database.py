"""Lightweight SQLite persistence for assessments and uploaded videos."""
from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import List, Optional

from .models import Assessment, VideoInfo

BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "storage"
DB_PATH = STORAGE_DIR / "assessments.db"


def _connect() -> sqlite3.Connection:
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _connect() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS assessments (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                status TEXT NOT NULL,
                stroke_id TEXT NOT NULL,
                data_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS videos (
                video_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                source_type TEXT NOT NULL,
                data_json TEXT NOT NULL
            )
            """
        )
        conn.commit()


def save_assessment(assessment: Assessment) -> Assessment:
    with _connect() as conn:
        conn.execute(
            """
            INSERT INTO assessments (id, created_at, updated_at, status, stroke_id, data_json)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                updated_at = excluded.updated_at,
                status = excluded.status,
                stroke_id = excluded.stroke_id,
                data_json = excluded.data_json
            """,
            (
                assessment.id,
                assessment.created_at,
                assessment.updated_at,
                assessment.status,
                assessment.setup.stroke_id,
                assessment.model_dump_json(),
            ),
        )
        conn.commit()
    return assessment


def get_assessment(assessment_id: str) -> Optional[Assessment]:
    with _connect() as conn:
        row = conn.execute(
            "SELECT data_json FROM assessments WHERE id = ?", (assessment_id,)
        ).fetchone()
    if not row:
        return None
    return Assessment.model_validate_json(row["data_json"])


def list_assessments() -> List[Assessment]:
    with _connect() as conn:
        rows = conn.execute(
            "SELECT data_json FROM assessments ORDER BY updated_at DESC"
        ).fetchall()
    return [Assessment.model_validate_json(r["data_json"]) for r in rows]


def delete_assessment(assessment_id: str) -> bool:
    with _connect() as conn:
        cur = conn.execute("DELETE FROM assessments WHERE id = ?", (assessment_id,))
        conn.commit()
    return cur.rowcount > 0


def save_video(video: VideoInfo, created_at: str) -> VideoInfo:
    with _connect() as conn:
        conn.execute(
            """
            INSERT INTO videos (video_id, created_at, source_type, data_json)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(video_id) DO UPDATE SET
                data_json = excluded.data_json
            """,
            (video.video_id, created_at, video.source_type, video.model_dump_json()),
        )
        conn.commit()
    return video


def get_video(video_id: str) -> Optional[VideoInfo]:
    with _connect() as conn:
        row = conn.execute(
            "SELECT data_json FROM videos WHERE video_id = ?", (video_id,)
        ).fetchone()
    if not row:
        return None
    return VideoInfo.model_validate_json(row["data_json"])


def list_videos() -> List[VideoInfo]:
    with _connect() as conn:
        rows = conn.execute(
            "SELECT data_json FROM videos ORDER BY created_at DESC"
        ).fetchall()
    return [VideoInfo.model_validate_json(r["data_json"]) for r in rows]
