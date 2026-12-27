"""Pydantic models for the Tennis Technical Assessment API."""
from __future__ import annotations

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


Handedness = Literal["right", "left"]
FrequencyRating = Literal["Never", "Rarely", "Sometimes", "Often", "Always"]
AssessmentStatus = Literal["draft", "analyzed", "completed", "not_assessed"]
FeatureSource = Literal["ai", "coach_override", "manual", "unrecorded"]


class CourtPosition(BaseModel):
    half: Literal["Player half", "Opposite half"] = "Player half"
    band: Literal["Red", "Orange", "Yellow", "Green"] = "Orange"
    zone: Literal["Zone 1", "Zone 2", "Zone 3"] = "Zone 2"


class LandingTarget(BaseModel):
    enabled: bool = True
    band: Optional[Literal["Orange", "Yellow", "Green"]] = "Yellow"
    zone: Optional[Literal["Zone 1", "Zone 2", "Zone 3"]] = "Zone 3"


class SetupConfig(BaseModel):
    stroke_id: str = "forehand_slice"
    handedness: Handedness = "right"
    # Delivery
    delivery_type: str = "Live rally"
    incoming_pace: str = "Comfortable"
    incoming_height: str = "Variable"
    # Court positions & target
    player_position: CourtPosition = Field(default_factory=CourtPosition)
    feeder_position: CourtPosition = Field(
        default_factory=lambda: CourtPosition(half="Opposite half", band="Yellow", zone="Zone 2")
    )
    observer_role: str = "Separate observer"
    observer_position: str = "Behind baseline · centre"
    landing_target: LandingTarget = Field(default_factory=LandingTarget)
    # Stroke, equipment & context
    observation_date: str = ""
    observer_name: str = ""
    player_name: str = ""
    ball_type: str = "Green"
    racket_size: str = "30"
    court_layout: str = "Full court"
    notes: str = ""


class AttemptDetail(BaseModel):
    attempt_number: int
    start_time_s: float
    prep_time_s: float
    contact_time_s: float
    follow_through_time_s: float
    end_time_s: float
    rating: Literal["pass", "partial", "fail", "unclear"]
    metric_value: Optional[float] = None
    metric_unit: str = ""
    summary: str = ""
    keyframe_url: Optional[str] = None


class MechanicsFeatureResult(BaseModel):
    feature_id: str
    phase_id: str
    order: int
    title: str
    evidence_level: str = "Provisional coaching guidance"
    prompt: str = ""
    clearly_viewed_attempts: int = 0
    total_attempts: int = 0
    rating: Optional[FrequencyRating] = None
    ai_suggested_rating: Optional[FrequencyRating] = None
    confidence: float = 0.0
    source: FeatureSource = "unrecorded"
    missing_evidence_reason: Optional[str] = None
    primary_metric_name: str = ""
    primary_metric_value: Optional[float] = None
    primary_metric_unit: str = ""
    target_range_label: str = ""
    ai_explanation: str = ""
    coaching_cue: str = ""
    rating_guide: str = ""
    acceptable_variations: str = ""
    attempts: List[AttemptDetail] = Field(default_factory=list)


class SwingPhaseKeyframe(BaseModel):
    attempt_number: int
    phase: Literal["preparation", "contact", "follow_through"]
    timestamp_s: float
    image_url: str
    caption: str = ""
    metrics: Dict[str, float] = Field(default_factory=dict)


class TimelinePoint(BaseModel):
    time_s: float
    wrist_speed: float
    wrist_height_ratio: float
    shoulder_turn_deg: float
    knee_angle_deg: float
    elbow_angle_deg: float
    hip_shoulder_sep_deg: float
    trunk_lean_deg: float
    is_contact_peak: bool = False


class VideoInfo(BaseModel):
    video_id: str
    filename: str
    source_type: Literal["upload", "youtube", "sample"]
    source_url: Optional[str] = None
    title: Optional[str] = None
    duration_s: float
    fps: float
    width: int
    height: int
    video_url: str
    annotated_video_url: Optional[str] = None


class PosePoint(BaseModel):
    x: float
    y: float
    z: float = 0.0
    visibility: Optional[float] = 1.0


class PoseFramePacket(BaseModel):
    time_s: float
    has_pose: bool = False
    landmarks: Optional[List[PosePoint]] = None
    world_landmarks: Optional[List[PosePoint]] = None


class ScorePoseRequest(BaseModel):
    video_id: str
    frames: List[PoseFramePacket]
    processing_time_s: float = 0.0
    model_name: str = "MediaPipe Pose Landmarker (Full · 33 3D landmarks)"
    client_keyframes: Optional[Dict[str, str]] = None


class AnalysisResult(BaseModel):
    video: VideoInfo
    model_name: str
    analyzed_at: str
    frames_processed: int
    frames_with_pose: int
    pose_detection_rate: float
    processing_time_s: float
    detected_swings_count: int
    dominant_side_detected: str
    overall_score: float
    phase_scores: Dict[str, float]
    grip_observed: str = "Not reliably visible from 2D pose"
    grip_note: str = (
        "2D body pose landmarks do not resolve exact hand bevel contact. "
        "Confirm grip visually during playback if needed."
    )
    overall_summary: str
    strengths: List[str] = Field(default_factory=list)
    areas_to_watch: List[str] = Field(default_factory=list)
    features: List[MechanicsFeatureResult] = Field(default_factory=list)
    keyframes: List[SwingPhaseKeyframe] = Field(default_factory=list)
    timeline: List[TimelinePoint] = Field(default_factory=list)
    warnings: List[str] = Field(default_factory=list)
    pose_tracks: List[Dict] = Field(default_factory=list)


class Assessment(BaseModel):
    id: str
    created_at: str
    updated_at: str
    status: AssessmentStatus = "draft"
    setup_locked: bool = False
    setup: SetupConfig
    observation_set_name: str = "Mechanics set 1"
    balls_observed: Optional[int] = None
    grip_observed: str = "Not recorded"
    analysis: Optional[AnalysisResult] = None
    coach_features: Dict[str, MechanicsFeatureResult] = Field(default_factory=dict)


class CreateAssessmentRequest(BaseModel):
    setup: SetupConfig


class UpdateAssessmentRequest(BaseModel):
    setup: Optional[SetupConfig] = None
    status: Optional[AssessmentStatus] = None
    setup_locked: Optional[bool] = None
    observation_set_name: Optional[str] = None
    balls_observed: Optional[int] = None
    grip_observed: Optional[str] = None
    coach_features: Optional[Dict[str, MechanicsFeatureResult]] = None


class YouTubeImportRequest(BaseModel):
    url: str
    max_duration_s: int = 90


class AnalyzeVideoRequest(BaseModel):
    video_id: str
    sample_fps: float = Field(default=15.0, ge=5.0, le=30.0)
    max_duration_s: float = Field(default=45.0, ge=5.0, le=120.0)
    start_time_s: float = Field(default=0.0, ge=0.0)
    player_hint: Literal["auto", "largest", "center", "left", "right"] = "auto"
