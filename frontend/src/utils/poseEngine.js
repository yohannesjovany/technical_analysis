import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'

const L_SH = 11
const R_SH = 12
const L_EL = 13
const R_EL = 14
const L_WR = 15
const R_WR = 16
const L_HIP = 23
const R_HIP = 24
const L_KNEE = 25
const R_KNEE = 26
const L_ANK = 27
const R_ANK = 28

export const SKELETON_EDGES = [
  [L_SH, R_SH],
  [L_SH, L_EL],
  [L_EL, L_WR],
  [R_SH, R_EL],
  [R_EL, R_WR],
  [L_SH, L_HIP],
  [R_SH, R_HIP],
  [L_HIP, R_HIP],
  [L_HIP, L_KNEE],
  [L_KNEE, L_ANK],
  [R_HIP, R_KNEE],
  [R_KNEE, R_ANK],
]

const KEY_JOINTS = [L_SH, R_SH, L_EL, R_EL, L_WR, R_WR, L_HIP, R_HIP, L_KNEE, R_KNEE, L_ANK, R_ANK]

let cachedLandmarker = null

export async function getPoseLandmarker() {
  if (cachedLandmarker) return cachedLandmarker
  const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
  const options = {
    baseOptions: {
      modelAssetPath: '/mediapipe/pose_landmarker_full.task',
      delegate: 'GPU',
    },
    runningMode: 'VIDEO',
    numPoses: 2,
    minPoseDetectionConfidence: 0.45,
    minPosePresenceConfidence: 0.45,
    minTrackingConfidence: 0.45,
  }
  try {
    cachedLandmarker = await PoseLandmarker.createFromOptions(vision, options)
  } catch {
    // Graceful CPU fallback if WebGL/GPU delegate unavailable
    options.baseOptions.delegate = 'CPU'
    cachedLandmarker = await PoseLandmarker.createFromOptions(vision, options)
  }
  return cachedLandmarker
}

function selectPlayerIndex(poseList, playerHint, prevCenter) {
  if (!poseList?.length) return -1
  if (poseList.length === 1) return 0

  let bestIdx = 0
  let bestScore = -1e9
  for (let i = 0; i < poseList.length; i++) {
    const lms = poseList[i]
    let minX = 1, maxX = 0, minY = 1, maxY = 0, visSum = 0
    for (const lm of lms) {
      if (lm.x < minX) minX = lm.x
      if (lm.x > maxX) maxX = lm.x
      if (lm.y < minY) minY = lm.y
      if (lm.y > maxY) maxY = lm.y
      visSum += lm.visibility ?? 1
    }
    const w = maxX - minX
    const h = maxY - minY
    const area = w * h
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    const avgVis = visSum / lms.length

    let score = area * 3.0 + cy * 0.45 + avgVis * 0.2
    if (playerHint === 'left') score += (1 - cx) * 0.85
    else if (playerHint === 'right') score += cx * 0.85
    else if (playerHint === 'center') score += (1 - Math.abs(cx - 0.5) * 2) * 0.6
    else if (playerHint === 'largest') score = area * 5.0 + avgVis * 0.1

    if (prevCenter) {
      const dist = Math.hypot(cx - prevCenter.x, cy - prevCenter.y)
      score += Math.max(0, 0.55 - dist * 1.4)
    }

    if (score > bestScore) {
      bestScore = score
      bestIdx = i
    }
  }
  return bestIdx
}

function waitForSeek(video, targetTime) {
  return new Promise((resolve) => {
    const done = () => {
      video.removeEventListener('seeked', done)
      resolve()
    }
    video.addEventListener('seeked', done, { once: true })
    video.currentTime = targetTime
  })
}

function waitForMetadata(video) {
  return new Promise((resolve, reject) => {
    if (video.readyState >= 1 && video.duration > 0) {
      resolve()
      return
    }
    const onOk = () => {
      cleanup()
      resolve()
    }
    const onErr = () => {
      cleanup()
      reject(new Error('Could not load video metadata in browser for AI pose analysis.'))
    }
    const cleanup = () => {
      video.removeEventListener('loadedmetadata', onOk)
      video.removeEventListener('error', onErr)
    }
    video.addEventListener('loadedmetadata', onOk)
    video.addEventListener('error', onErr)
  })
}

/**
 * Draw crisp lime/white skeleton overlay onto a canvas context.
 */
export function drawPoseOverlay(ctx, width, height, landmarks, handedness = 'right', trail = []) {
  ctx.clearRect(0, 0, width, height)
  if (!landmarks?.length) return

  const domWrist = handedness === 'left' ? L_WR : R_WR
  const domElbow = handedness === 'left' ? L_EL : R_EL
  const domShoulder = handedness === 'left' ? L_SH : R_SH

  // Motion trail behind hitting wrist
  if (trail.length >= 2) {
    for (let i = 1; i < trail.length; i++) {
      const alpha = i / trail.length
      ctx.beginPath()
      ctx.moveTo(trail[i - 1].x * width, trail[i - 1].y * height)
      ctx.lineTo(trail[i].x * width, trail[i].y * height)
      ctx.strokeStyle = `rgba(212, 255, 78, ${alpha * 0.9})`
      ctx.lineWidth = Math.max(2, alpha * 6)
      ctx.lineCap = 'round'
      ctx.stroke()
    }
  }

  // Skeleton bones
  for (const [a, b] of SKELETON_EDGES) {
    const la = landmarks[a]
    const lb = landmarks[b]
    if (!la || !lb) continue
    if ((la.v ?? la.visibility ?? 1) < 0.25 || (lb.v ?? lb.visibility ?? 1) < 0.25) continue

    const isHitArm =
      (a === domShoulder && b === domElbow) || (a === domElbow && b === domWrist)
    const x1 = la.x * width
    const y1 = la.y * height
    const x2 = lb.x * width
    const y2 = lb.y * height

    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.strokeStyle = 'rgba(18, 22, 20, 0.72)'
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.strokeStyle = isHitArm ? '#D4FF4E' : '#F4FAF0'
    ctx.lineWidth = isHitArm ? 3 : 2
    ctx.stroke()
  }

  // Joints
  for (const idx of KEY_JOINTS) {
    const lm = landmarks[idx]
    if (!lm || (lm.v ?? lm.visibility ?? 1) < 0.25) continue
    const x = lm.x * width
    const y = lm.y * height
    const isDom = idx === domWrist
    ctx.beginPath()
    ctx.arc(x, y, isDom ? 7 : 4, 0, Math.PI * 2)
    ctx.fillStyle = isDom ? '#D4FF4E' : '#FFFFFF'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#121614'
    ctx.stroke()
  }
}

/**
 * Sample frames from videoUrl using MediaPipe Pose Landmarker (Full)
 * and return frame packets ready for FastAPI biomechanics scoring.
 */
export async function extractPoseFrames({
  videoUrl,
  startTimeS = 0,
  maxDurationS = 30,
  sampleFps = 12,
  playerHint = 'auto',
  onProgress,
}) {
  const t0 = performance.now()
  onProgress?.({ stage: 'Loading MediaPipe Pose Landmarker (Full)…', pct: 5 })

  const landmarker = await getPoseLandmarker()

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.crossOrigin = 'anonymous'
  video.src = videoUrl
  await waitForMetadata(video)

  const duration = video.duration
  const startS = Math.max(0, Math.min(startTimeS, Math.max(0, duration - 1)))
  const endS = Math.min(duration, startS + maxDurationS)
  const step = 1 / sampleFps
  const totalSteps = Math.max(1, Math.floor((endS - startS) / step))

  const frames = []
  let prevCenter = null
  let lastTsMs = -1

  for (let i = 0; i <= totalSteps; i++) {
    const t = Math.min(endS, startS + i * step)
    await waitForSeek(video, t)

    let tsMs = Math.round(t * 1000)
    if (tsMs <= lastTsMs) tsMs = lastTsMs + 1
    lastTsMs = tsMs

    const res = landmarker.detectForVideo(video, tsMs)
    const idx = selectPlayerIndex(res.landmarks, playerHint, prevCenter)

    if (idx >= 0) {
      const lms = res.landmarks[idx]
      const wlms = res.worldLandmarks?.[idx] || lms

      let minX = 1, maxX = 0, minY = 1, maxY = 0
      for (const lm of lms) {
        if (lm.x < minX) minX = lm.x
        if (lm.x > maxX) maxX = lm.x
        if (lm.y < minY) minY = lm.y
        if (lm.y > maxY) maxY = lm.y
      }
      prevCenter = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 }

      frames.push({
        time_s: Number(t.toFixed(3)),
        has_pose: true,
        landmarks: lms.map((p) => ({
          x: Number(p.x.toFixed(4)),
          y: Number(p.y.toFixed(4)),
          z: Number(p.z.toFixed(4)),
          visibility: Number((p.visibility ?? 1).toFixed(3)),
        })),
        world_landmarks: wlms.map((p) => ({
          x: Number(p.x.toFixed(4)),
          y: Number(p.y.toFixed(4)),
          z: Number(p.z.toFixed(4)),
          visibility: Number((p.visibility ?? 1).toFixed(3)),
        })),
      })
    } else {
      frames.push({
        time_s: Number(t.toFixed(3)),
        has_pose: false,
      })
    }

    if (i % 3 === 0 || i === totalSteps) {
      const pct = Math.min(92, 10 + Math.round((i / totalSteps) * 82))
      onProgress?.({
        stage: `Detecting 3D pose landmarks… (${i}/${totalSteps} frames)`,
        pct,
      })
    }
  }

  video.src = ''
  const processingTimeS = (performance.now() - t0) / 1000
  onProgress?.({ stage: 'Scoring biomechanics & saving keyframes…', pct: 95 })

  return {
    frames,
    processingTimeS: Number(processingTimeS.toFixed(2)),
    modelName: 'MediaPipe Pose Landmarker (Full · 33 3D landmarks · WebGL/WASM)',
  }
}
