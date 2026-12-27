import React, { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Film,
  Loader2,
  Play,
  Sparkles,
  UploadCloud,
  Youtube,
} from 'lucide-react'
import BiomechCharts from './BiomechCharts'
import FeatureCard from './FeatureCard'
import { drawPoseOverlay } from '../utils/poseEngine'
import { SAMPLE_YOUTUBE_URL, formatPos, formatTarget } from '../constants/tennisData'

export default function MechanicsTab({
  stroke,
  assessment,
  videos,
  selectedVideo,
  onSelectVideo,
  onUploadVideo,
  onImportYouTube,
  onLoadSample,
  onRunAnalysis,
  onUpdateFeatureRating,
  onResetFeatureToAI,
  onUpdateMeta,
  onBackToSetup,
  uploading,
  analyzing,
}) {
  const [ytUrl, setYtUrl] = useState('')
  const [sourceMode, setSourceMode] = useState('upload') // 'upload' | 'youtube'
  const [showAnnotated, setShowAnnotated] = useState(true)
  const [activePhase, setActivePhase] = useState('preparation')
  const [startTimeS, setStartTimeS] = useState(0)
  const [maxDurationS, setMaxDurationS] = useState(30)
  const [playerHint, setPlayerHint] = useState('auto')
  const [showGripDetail, setShowGripDetail] = useState(false)
  const [localError, setLocalError] = useState('')
  const [selectedKeyframe, setSelectedKeyframe] = useState(null)
  const [analysisProgress, setAnalysisProgress] = useState(null)
  const fileInputRef = useRef(null)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)

  const analysis = assessment?.analysis
  const featureMap = assessment?.coach_features || {}
  const mergedFeatures = (analysis?.features || []).map(
    (f) => featureMap[f.feature_id] || f,
  )

  const phases = stroke?.phases || [
    { id: 'preparation', number: '01', label: 'Preparation' },
    { id: 'acceleration', number: '02', label: 'Acceleration' },
    { id: 'follow_through', number: '03', label: 'Follow-Through' },
  ]

  const totalFeatures = stroke?.features?.length || mergedFeatures.length || 6
  const recordedFeatures = mergedFeatures.filter((f) => Boolean(f.rating)).length
  const phaseFeatures = mergedFeatures.filter((f) => f.phase_id === activePhase)

  const currentPhaseIdx = phases.findIndex((p) => p.id === activePhase)
  const nextPhase = currentPhaseIdx >= 0 && currentPhaseIdx < phases.length - 1 ? phases[currentPhaseIdx + 1] : null

  const videoSrc = selectedVideo?.video_url || analysis?.video?.video_url

  // Sync real-time skeleton overlay canvas onto video playback
  useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    const tracks = analysis?.pose_tracks || []
    if (!video || !canvas || !showAnnotated || !tracks.length) {
      if (canvas) {
        const ctx = canvas.getContext('2d')
        ctx?.clearRect(0, 0, canvas.width, canvas.height)
      }
      return
    }

    let rafId = null
    const domWristIdx = assessment?.setup?.handedness === 'left' ? 15 : 16

    const render = () => {
      if (video.videoWidth && video.videoHeight) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
        }
        const t = video.currentTime
        // Find nearest track within 0.22s
        let bestIdx = -1
        let bestDiff = 0.22
        for (let i = 0; i < tracks.length; i++) {
          const diff = Math.abs(tracks[i].time_s - t)
          if (diff < bestDiff) {
            bestDiff = diff
            bestIdx = i
          }
        }
        const ctx = canvas.getContext('2d')
        if (ctx) {
          if (bestIdx >= 0 && tracks[bestIdx].landmarks?.length) {
            const trail = []
            for (let k = Math.max(0, bestIdx - 6); k <= bestIdx; k++) {
              const wr = tracks[k].landmarks?.[domWristIdx]
              if (wr) trail.push(wr)
            }
            drawPoseOverlay(
              ctx,
              canvas.width,
              canvas.height,
              tracks[bestIdx].landmarks,
              assessment?.setup?.handedness || 'right',
              trail,
            )
          } else {
            ctx.clearRect(0, 0, canvas.width, canvas.height)
          }
        }
      }
      rafId = requestAnimationFrame(render)
    }

    rafId = requestAnimationFrame(render)
    return () => {
      if (rafId) cancelAnimationFrame(rafId)
    }
  }, [analysis?.pose_tracks, showAnnotated, videoSrc, assessment?.setup?.handedness])

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setLocalError('')
    try {
      await onUploadVideo(file)
    } catch (err) {
      setLocalError(err.message)
    }
    e.target.value = ''
  }

  const handleDrop = async (e) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    setLocalError('')
    try {
      await onUploadVideo(file)
    } catch (err) {
      setLocalError(err.message)
    }
  }

  const handleYouTubeSubmit = async (e) => {
    e.preventDefault()
    if (!ytUrl.trim()) {
      setLocalError('Paste a YouTube URL first.')
      return
    }
    setLocalError('')
    try {
      await onImportYouTube(ytUrl.trim(), 90)
      setYtUrl('')
    } catch (err) {
      setLocalError(err.message)
    }
  }

  const handleSampleClick = async () => {
    setLocalError('')
    try {
      await onLoadSample()
    } catch (err) {
      setLocalError(err.message)
    }
  }

  const handleAnalyzeClick = async () => {
    const vid = selectedVideo || analysis?.video
    if (!vid) {
      setLocalError('Upload a video or load the sample YouTube clip first.')
      return
    }
    setLocalError('')
    setAnalysisProgress({ stage: 'Starting MediaPipe Pose Landmarker…', pct: 2 })
    try {
      await onRunAnalysis({
        video: vid,
        maxDurationS: Number(maxDurationS) || 30,
        startTimeS: Number(startTimeS) || 0,
        playerHint,
        onProgress: (p) => setAnalysisProgress(p),
      })
      setShowAnnotated(true)
    } catch (err) {
      setLocalError(err.message)
    } finally {
      setAnalysisProgress(null)
    }
  }

  const seekVideoTo = (seconds) => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, seconds)
      videoRef.current.play?.().catch(() => {})
    }
  }

  return (
    <div className="space-y-5 pb-16">
      {/* Header Summary Card (matches screenshot 4) */}
      <div className="cs-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#121614]">
              {stroke?.label} ·{' '}
              {assessment?.setup?.handedness === 'left' ? 'Left-handed' : 'Right-handed'} player
            </h2>
            <p className="text-sm text-[#5D6660] mt-0.5">{stroke?.description}</p>
            <div className="flex flex-wrap items-center gap-2 mt-2.5 text-xs text-[#5D6660]">
              <span className="rounded-full bg-[#F2F4F1] px-2.5 py-1 font-medium text-[#121614]">
                {assessment?.setup?.delivery_type}
              </span>
              <span className="rounded-full bg-[#F2F4F1] px-2.5 py-1">
                Pace: {assessment?.setup?.incoming_pace}
              </span>
              <span className="rounded-full bg-[#F2F4F1] px-2.5 py-1">
                Height: {assessment?.setup?.incoming_height}
              </span>
              <span className="rounded-full bg-[#F2F4F1] px-2.5 py-1">
                Target: {formatTarget(assessment?.setup?.landing_target)}
              </span>
              <button
                type="button"
                onClick={onBackToSetup}
                className="text-[#4B6B12] font-semibold hover:underline ml-1"
              >
                Edit setup
              </button>
            </div>
          </div>

          <div className="text-right">
            <div className="text-xs font-semibold text-[#5D6660]">
              {recordedFeatures} / {totalFeatures} mechanics features recorded
            </div>
            <div className="w-48 h-2 rounded-full bg-[#ECEFE9] overflow-hidden mt-1.5 ml-auto">
              <div
                className="h-full bg-[#9EDB14] transition-all duration-500 rounded-full"
                style={{ width: `${totalFeatures ? (recordedFeatures / totalFeatures) * 100 : 0}%` }}
              />
            </div>
            {analysis && (
              <div className="text-xs font-bold text-[#121614] mt-1.5">
                AI Mechanics Index: <span className="text-[#3E6A0C]">{Math.round(analysis.overall_score)}/100</span>
              </div>
            )}
          </div>
        </div>

        {/* Balls observed + Observation set inputs (matches screenshot 4) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
          <div>
            <label className="cs-label">Balls / serves observed · Auto-filled by AI</label>
            <input
              type="number"
              min="0"
              className="cs-input"
              placeholder="Run AI analysis or enter count"
              value={assessment?.balls_observed ?? ''}
              onChange={(e) =>
                onUpdateMeta({
                  balls_observed: e.target.value === '' ? null : Number(e.target.value),
                })
              }
            />
          </div>
          <div>
            <label className="cs-label">Observation set / attempts · Required</label>
            <input
              type="text"
              className="cs-input"
              value={assessment?.observation_set_name || 'Mechanics set 1'}
              onChange={(e) => onUpdateMeta({ observation_set_name: e.target.value })}
            />
          </div>
        </div>

        <p className="text-xs text-[#6E7771] leading-relaxed">{stroke?.context_note}</p>
      </div>

      {/* Main 2-column workspace: Video & AI on left, Structured Mechanics Rubric on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Video Source, Pose Analysis Controls, Player, Keyframes, Charts */}
        <div className="lg:col-span-6 space-y-5">
          {/* Video Source & AI Runner Card */}
          <section className="cs-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#D4FF4E] flex items-center justify-center">
                  <Sparkles className="w-4 h-4 text-[#121614]" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#121614]">AI Pose Video Analysis</h3>
                  <p className="text-[11px] text-[#5D6660]">
                    Powered by free MediaPipe Pose Landmarker (33 3D landmarks)
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-xl bg-[#F2F4F1] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setSourceMode('upload')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium ${
                    sourceMode === 'upload'
                      ? 'bg-white text-[#121614] shadow-sm'
                      : 'text-[#5D6660]'
                  }`}
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  Upload
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('youtube')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium ${
                    sourceMode === 'youtube'
                      ? 'bg-white text-[#121614] shadow-sm'
                      : 'text-[#5D6660]'
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5" />
                  YouTube
                </button>
              </div>
            </div>

            {sourceMode === 'upload' ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded-2xl border-2 border-dashed border-[#CFD7CC] bg-[#FAFBF9] hover:border-[#121614] hover:bg-[#F5FDE0]/40 transition-all p-5 text-center space-y-2"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
                {uploading ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="w-7 h-7 text-[#557A0E] animate-spin" />
                    <span className="text-sm font-semibold text-[#121614]">
                      Uploading &amp; preparing video…
                    </span>
                  </div>
                ) : (
                  <>
                    <UploadCloud className="w-8 h-8 mx-auto text-[#4E7E0B]" />
                    <div className="text-sm font-semibold text-[#121614]">
                      Drop a tennis video here, or click to browse
                    </div>
                    <p className="text-xs text-[#6E7771]">MP4, MOV, WebM, MKV</p>
                  </>
                )}
              </div>
            ) : (
              <form onSubmit={handleYouTubeSubmit} className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="url"
                    className="cs-input flex-1"
                    placeholder="https://www.youtube.com/watch?v=..."
                    value={ytUrl}
                    onChange={(e) => setYtUrl(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={uploading}
                    className="cs-btn-secondary shrink-0 px-4"
                  >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Import'}
                  </button>
                </div>
                <p className="text-[11px] text-[#6E7771]">
                  First 90 seconds will be imported for fast browser playback &amp; pose analysis.
                </p>
              </form>
            )}

            {/* Quick sample video button (user's exact test URL!) */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6F8F5] border border-[#E5E9E3] px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#121614] flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-[#4E7E0B]" />
                  Test YouTube Video (UTR 11 Highlights)
                </div>
                <div className="text-[11px] text-[#6E7771] truncate">{SAMPLE_YOUTUBE_URL}</div>
              </div>
              <button
                type="button"
                onClick={handleSampleClick}
                disabled={uploading}
                className="cs-btn-secondary py-1.5 px-3 text-xs shrink-0"
              >
                {uploading ? 'Loading…' : 'Load sample'}
              </button>
            </div>

            {/* Saved video library selector */}
            {videos.length > 0 && (
              <div>
                <label className="cs-label">Active video</label>
                <select
                  className="cs-select text-xs"
                  value={selectedVideo?.video_id || ''}
                  onChange={(e) => {
                    const found = videos.find((v) => v.video_id === e.target.value)
                    if (found) onSelectVideo(found)
                  }}
                >
                  {videos.map((v) => (
                    <option key={v.video_id} value={v.video_id}>
                      {v.title || v.filename} ({v.duration_s.toFixed(1)}s · {v.width}×{v.height})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Analysis window & player target controls */}
            {(selectedVideo || analysis?.video) && (
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="cs-label">Start (s)</label>
                  <input
                    type="number"
                    min="0"
                    max={Math.max(0, Math.floor((selectedVideo?.duration_s || 60) - 5))}
                    className="cs-input text-xs py-2"
                    value={startTimeS}
                    onChange={(e) => setStartTimeS(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="cs-label">Analyze len (s)</label>
                  <input
                    type="number"
                    min="5"
                    max="90"
                    className="cs-input text-xs py-2"
                    value={maxDurationS}
                    onChange={(e) => setMaxDurationS(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="cs-label">Target player</label>
                  <select
                    className="cs-select text-xs py-2"
                    value={playerHint}
                    onChange={(e) => setPlayerHint(e.target.value)}
                  >
                    <option value="auto">Auto (near player)</option>
                    <option value="largest">Largest</option>
                    <option value="center">Center</option>
                    <option value="left">Left side</option>
                    <option value="right">Right side</option>
                  </select>
                </div>
              </div>
            )}

            {localError && (
              <div className="rounded-xl border border-[#F5A8A8] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#8A1C1C]">
                {localError}
              </div>
            )}

            {analyzing && analysisProgress && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#37403B]">
                  <span className="font-medium truncate">{analysisProgress.stage}</span>
                  <span className="font-bold">{analysisProgress.pct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#ECEFE9] overflow-hidden">
                  <div
                    className="h-full bg-[#9EDB14] transition-all duration-300 rounded-full"
                    style={{ width: `${analysisProgress.pct}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleAnalyzeClick}
              disabled={analyzing || uploading || (!selectedVideo && !analysis?.video)}
              className="cs-btn-primary w-full py-3"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Running MediaPipe Pose Analysis…
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  {analysis ? 'Re-run AI Pose Analysis' : 'Run AI Pose Analysis'}
                </>
              )}
            </button>
          </section>

          {/* Video Player Card with live synchronized AI Pose Skeleton Overlay */}
          {videoSrc && (
            <section className="cs-card overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-[#F0F2EE]">
                <span className="text-xs font-bold text-[#121614] flex items-center gap-1.5">
                  <Play className="w-3.5 h-3.5 text-[#4E7E0B]" />
                  {showAnnotated && analysis?.pose_tracks?.length
                    ? 'AI Pose Overlay Player'
                    : 'Original Video'}
                </span>
                <div className="flex items-center gap-2">
                  {analysis?.pose_tracks?.length > 0 && (
                    <div className="inline-flex rounded-lg bg-[#F2F4F1] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setShowAnnotated(true)}
                        className={`px-2 py-1 rounded-md font-semibold ${
                          showAnnotated ? 'bg-[#D4FF4E] text-[#121614]' : 'text-[#5D6660]'
                        }`}
                      >
                        Skeleton
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAnnotated(false)}
                        className={`px-2 py-1 rounded-md font-semibold ${
                          !showAnnotated ? 'bg-white text-[#121614] shadow-sm' : 'text-[#5D6660]'
                        }`}
                      >
                        Original
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="relative bg-black flex items-center justify-center">
                <video
                  ref={videoRef}
                  key={videoSrc}
                  src={videoSrc}
                  controls
                  playsInline
                  crossOrigin="anonymous"
                  className="w-full max-h-[380px] object-contain block"
                />
                <canvas
                  ref={canvasRef}
                  className={`absolute inset-0 w-full h-full object-contain pointer-events-none transition-opacity ${
                    showAnnotated && analysis?.pose_tracks?.length ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              </div>
              {analysis && (
                <div className="px-4 py-2.5 bg-[#FAFBF9] border-t border-[#F0F2EE] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5D6660]">
                  <span>
                    {analysis.frames_with_pose}/{analysis.frames_processed} frames tracked (
                    {Math.round(analysis.pose_detection_rate * 100)}%)
                  </span>
                  <span>
                    {analysis.detected_swings_count} swings · processed in{' '}
                    {analysis.processing_time_s}s
                  </span>
                </div>
              )}
            </section>
          )}

          {/* AI Warnings */}
          {analysis?.warnings?.length > 0 && (
            <div className="rounded-2xl border border-[#F5D26A] bg-[#FEF9E7] p-4 space-y-1.5">
              {analysis.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2 text-xs text-[#784A06]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Biomechanics Charts */}
          {analysis?.timeline?.length > 0 && (
            <BiomechCharts timeline={analysis.timeline} onSeekVideo={seekVideoTo} />
          )}

          {/* Keyframe Snapshots Gallery */}
          {analysis?.keyframes?.length > 0 && (
            <section className="cs-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#121614]">
                Detected phase keyframes ({analysis.keyframes.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {analysis.keyframes.map((kf, idx) => (
                  <button
                    key={`${kf.attempt_number}-${kf.phase}-${idx}`}
                    type="button"
                    onClick={() => setSelectedKeyframe(kf)}
                    className="group text-left rounded-xl overflow-hidden border border-[#E5E9E3] bg-[#FAFBF9] hover:border-[#121614] transition-all"
                  >
                    <div className="aspect-video bg-black overflow-hidden">
                      <img
                        src={kf.image_url}
                        alt={kf.caption}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="p-2">
                      <div className="text-[11px] font-bold text-[#121614] truncate">
                        Swing #{kf.attempt_number} · {kf.phase.replace('_', ' ')}
                      </div>
                      <div className="text-[10px] text-[#5D6660]">{kf.timestamp_s.toFixed(2)}s</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN: AI Summary + Phase Selector + Feature Rubric Cards */}
        <div className="lg:col-span-6 space-y-4">
          {/* AI Overall Summary Card */}
          {analysis && (
            <section className="cs-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#D4FF4E] px-2.5 py-0.5 text-[11px] font-bold text-[#121614]">
                    <Sparkles className="w-3 h-3" />
                    AI Assessment Summary
                  </div>
                  <p className="text-sm text-[#37403B] mt-2 leading-relaxed">
                    {analysis.overall_summary}
                  </p>
                </div>
                <div className="text-center shrink-0 rounded-2xl bg-[#121614] text-white px-4 py-2.5">
                  <div className="text-2xl font-extrabold leading-none text-[#D4FF4E]">
                    {Math.round(analysis.overall_score)}
                  </div>
                  <div className="text-[10px] uppercase tracking-wider text-white/70 mt-1">
                    Index
                  </div>
                </div>
              </div>

              {(analysis.strengths?.length > 0 || analysis.areas_to_watch?.length > 0) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {analysis.strengths?.length > 0 && (
                    <div className="rounded-xl bg-[#F4FDE0] border border-[#D4EC99] p-3 space-y-1">
                      <div className="text-[11px] font-bold text-[#2B490E] flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Strengths
                      </div>
                      <ul className="text-xs text-[#314A16] space-y-1">
                        {analysis.strengths.map((s, i) => (
                          <li key={i}>• {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {analysis.areas_to_watch?.length > 0 && (
                    <div className="rounded-xl bg-[#FEF9E7] border border-[#F5D882] p-3 space-y-1">
                      <div className="text-[11px] font-bold text-[#784A06] flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Areas to develop
                      </div>
                      <ul className="text-xs text-[#784A06] space-y-1">
                        {analysis.areas_to_watch.map((a, i) => (
                          <li key={i}>• {a}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Phase Selector Cards (exact match to screenshot 4!) */}
          <div className="grid grid-cols-3 gap-2.5">
            {phases.map((phase) => {
              const items = mergedFeatures.filter((f) => f.phase_id === phase.id)
              const specCount = (stroke?.features || []).filter((f) => f.phase_id === phase.id).length
              const total = items.length || specCount
              const done = items.filter((f) => Boolean(f.rating)).length
              const isSelected = activePhase === phase.id
              const phaseScore = analysis?.phase_scores?.[phase.id]

              return (
                <button
                  key={phase.id}
                  type="button"
                  onClick={() => setActivePhase(phase.id)}
                  className={`rounded-2xl border p-3.5 text-center transition-all ${
                    isSelected
                      ? 'bg-[#D4FF4E] border-[#B2E228] text-[#121614] shadow-sm'
                      : 'bg-white border-[#E0E5DE] text-[#121614] hover:border-[#A8B2A6]'
                  }`}
                >
                  <div className="text-[11px] font-semibold opacity-75">{phase.number}</div>
                  <div className="text-sm font-bold leading-tight mt-0.5">{phase.label}</div>
                  <div className="text-xs opacity-80 mt-1">
                    {done} of {total}
                  </div>
                  {phaseScore !== undefined && analysis && (
                    <div className="text-[10px] font-bold mt-1 opacity-85">
                      {Math.round(phaseScore)}%
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {/* Grip Observed Dropdown Card (matches screenshot 4) */}
          <div className="cs-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGripDetail((v) => !v)}
              className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-[#FAFBF9]"
            >
              <span className="text-sm font-semibold text-[#121614]">
                Grip observed · {assessment?.grip_observed || 'Not recorded'}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#5D6660] transition-transform ${
                  showGripDetail ? 'rotate-180' : ''
                }`}
              />
            </button>
            {showGripDetail && (
              <div className="px-4 pb-4 pt-2 border-t border-[#F0F2EE] space-y-2.5">
                <p className="text-xs text-[#6E7771]">
                  2D body pose landmarks cannot reliably identify exact hand bevel placement.
                  Select visually if confirmed from playback:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Not recorded',
                    'Continental',
                    'Eastern',
                    'Semi-Western',
                    'Western',
                    'Two-handed (C/E)',
                  ].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onUpdateMeta({ grip_observed: g })}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                        (assessment?.grip_observed || 'Not recorded') === g
                          ? 'bg-[#D4FF4E] border-[#121614] text-[#121614]'
                          : 'bg-white border-[#D8DDD7] text-[#5D6660]'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Empty state before analysis OR Feature Cards */}
          {!analysis ? (
            <div className="cs-card p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#F0FFC2] flex items-center justify-center mx-auto">
                <Sparkles className="w-6 h-6 text-[#3E6A0C]" />
              </div>
              <h3 className="text-base font-bold text-[#121614]">
                Ready for AI mechanics assessment
              </h3>
              <p className="text-sm text-[#5D6660] max-w-md mx-auto leading-relaxed">
                Upload a video clip or click <strong>Load sample</strong> to test with your UTR 11
                YouTube video, then press <strong>Run AI Pose Analysis</strong>. MediaPipe Pose
                will automatically detect swings and score every mechanics feature for{' '}
                <strong>{stroke?.label}</strong>.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1 text-xs text-[#6E7771]">
                <span>• Setup player: {formatPos(assessment?.setup?.player_position)}</span>
                <span>• Target: {formatTarget(assessment?.setup?.landing_target)}</span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {phaseFeatures.map((feature) => (
                <FeatureCard
                  key={feature.feature_id}
                  feature={feature}
                  onOverrideRating={onUpdateFeatureRating}
                  onResetToAI={onResetFeatureToAI}
                  onSeekVideo={seekVideoTo}
                />
              ))}

              {/* Next Phase Button (matches bottom lime button in screenshot 6) */}
              {nextPhase && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setActivePhase(nextPhase.id)}
                    className="cs-btn-primary px-6"
                  >
                    {nextPhase.label}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Keyframe preview modal */}
      {selectedKeyframe && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setSelectedKeyframe(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={selectedKeyframe.image_url}
              alt={selectedKeyframe.caption}
              className="w-full max-h-[65vh] object-contain bg-black"
            />
            <div className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#121614]">{selectedKeyframe.caption}</div>
                <div className="text-xs text-[#5D6660] mt-0.5 flex flex-wrap gap-3">
                  <span>Knee: {selectedKeyframe.metrics?.knee_angle_deg}°</span>
                  <span>Turn: {selectedKeyframe.metrics?.shoulder_turn_deg}°</span>
                  <span>Elbow: {selectedKeyframe.metrics?.elbow_angle_deg}°</span>
                  <span>Trunk: {selectedKeyframe.metrics?.trunk_lean_deg}°</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    seekVideoTo(Math.max(0, selectedKeyframe.timestamp_s - 0.25))
                    setSelectedKeyframe(null)
                  }}
                  className="cs-btn-primary py-2 px-3 text-xs"
                >
                  <Play className="w-3.5 h-3.5" />
                  Jump to video
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedKeyframe(null)}
                  className="cs-btn-secondary py-2 px-3 text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
