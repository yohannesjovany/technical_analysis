import React, { useEffect, useState } from 'react'
import { api } from './api'
import { DEFAULT_SETUP } from './constants/tennisData'
import AssessmentListModal from './components/AssessmentListModal'
import Header from './components/Header'
import MechanicsTab from './components/MechanicsTab'
import SetupTab from './components/SetupTab'

const FALLBACK_STROKES = [
  {
    stroke_id: 'forehand_slice',
    label: 'Forehand slice',
    category: 'Groundstrokes',
    description: 'A forehand backspin stroke after the bounce.',
    feature_count: 6,
    phases: [
      { id: 'preparation', number: '01', label: 'Preparation' },
      { id: 'acceleration', number: '02', label: 'Acceleration' },
      { id: 'follow_through', number: '03', label: 'Follow-Through' },
    ],
    features: [],
  },
]

export default function App() {
  const [backendReady, setBackendReady] = useState(false)
  const [strokes, setStrokes] = useState(FALLBACK_STROKES)
  const [assessments, setAssessments] = useState([])
  const [currentAssessment, setCurrentAssessment] = useState(null)
  const [setup, setSetup] = useState(DEFAULT_SETUP)
  const [activeTab, setActiveTab] = useState('setup')
  const [videos, setVideos] = useState([])
  const [selectedVideo, setSelectedVideo] = useState(null)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [listOpen, setListOpen] = useState(false)
  const [toast, setToast] = useState(null)

  const notify = (message, type = 'info') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 3800)
  }

  useEffect(() => {
    let mounted = true
    const boot = async () => {
      try {
        const [health, strokeList, asmList, vidList] = await Promise.all([
          api.health(),
          api.listStrokes(),
          api.listAssessments(),
          api.listVideos(),
        ])
        if (!mounted) return
        setBackendReady(health.status === 'ok' && health.pose_model_ready)
        if (strokeList?.length) setStrokes(strokeList)
        setAssessments(asmList || [])
        setVideos(vidList || [])
        if (vidList?.length) setSelectedVideo(vidList[0])
      } catch (err) {
        if (mounted) {
          setBackendReady(false)
          notify('Backend not reachable yet — start FastAPI server on port 8000.', 'error')
        }
      }
    }
    boot()
    return () => {
      mounted = false
    }
  }, [])

  const selectedStroke =
    strokes.find((s) => s.stroke_id === (currentAssessment?.setup?.stroke_id || setup.stroke_id)) ||
    strokes[0]

  const refreshAssessments = async () => {
    try {
      const list = await api.listAssessments()
      setAssessments(list)
    } catch {
      // ignore
    }
  }

  const handleContinueToMechanics = async () => {
    setSaving(true)
    try {
      let asm
      if (currentAssessment) {
        asm = await api.updateAssessment(currentAssessment.id, { setup })
      } else {
        asm = await api.createAssessment(setup)
      }
      setCurrentAssessment(asm)
      await refreshAssessments()
      setActiveTab('mechanics')
      notify('Setup saved — ready for AI video mechanics assessment!')
    } catch (err) {
      notify(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleUnlockSetup = async () => {
    if (!currentAssessment) return
    try {
      const updated = await api.updateAssessment(currentAssessment.id, {
        setup_locked: false,
      })
      setCurrentAssessment(updated)
      notify('Setup unlocked for editing.')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const handleUploadVideo = async (file) => {
    setUploading(true)
    try {
      const info = await api.uploadVideo(file)
      setVideos((prev) => [info, ...prev.filter((v) => v.video_id !== info.video_id)])
      setSelectedVideo(info)
      notify(`Uploaded ${info.filename} (${info.duration_s.toFixed(1)}s)`)
    } finally {
      setUploading(false)
    }
  }

  const handleImportYouTube = async (url, maxDurationS) => {
    setUploading(true)
    try {
      const info = await api.importYouTube(url, maxDurationS)
      setVideos((prev) => [info, ...prev.filter((v) => v.video_id !== info.video_id)])
      setSelectedVideo(info)
      notify(`Imported YouTube video: ${info.title || info.filename}`)
    } finally {
      setUploading(false)
    }
  }

  const handleLoadSample = async () => {
    setUploading(true)
    try {
      const info = await api.loadSampleVideo()
      setVideos((prev) => [info, ...prev.filter((v) => v.video_id !== info.video_id)])
      setSelectedVideo(info)
      notify('Loaded UTR 11 sample YouTube video!')
    } finally {
      setUploading(false)
    }
  }

  const handleRunAnalysis = async ({ video, startTimeS, maxDurationS, playerHint, onProgress }) => {
    setAnalyzing(true)
    try {
      const { extractPoseFrames } = await import('./utils/poseEngine')
      let asm = currentAssessment
      if (!asm) {
        asm = await api.createAssessment(setup)
        setCurrentAssessment(asm)
      }
      const { frames, processingTimeS, modelName } = await extractPoseFrames({
        videoUrl: video.video_url,
        startTimeS,
        maxDurationS,
        sampleFps: 12,
        playerHint,
        onProgress,
      })
      const updated = await api.scorePose(asm.id, {
        video_id: video.video_id,
        frames,
        processing_time_s: processingTimeS,
        model_name: modelName,
      })
      setCurrentAssessment(updated)
      setSetup(updated.setup)
      await refreshAssessments()
      notify(
        `AI analysis complete — ${updated.analysis.detected_swings_count} swing(s) detected!`,
      )
    } finally {
      setAnalyzing(false)
    }
  }

  const handleUpdateFeatureRating = async (featureId, newRating) => {
    if (!currentAssessment?.analysis) return
    const base =
      currentAssessment.coach_features?.[featureId] ||
      currentAssessment.analysis.features.find((f) => f.feature_id === featureId)
    if (!base) return

    const updatedFeature = {
      ...base,
      rating: newRating,
      source: newRating === base.ai_suggested_rating ? 'ai' : 'coach_override',
    }
    const nextFeatures = {
      ...(currentAssessment.coach_features || {}),
      [featureId]: updatedFeature,
    }
    setCurrentAssessment({ ...currentAssessment, coach_features: nextFeatures })
    try {
      await api.updateAssessment(currentAssessment.id, { coach_features: nextFeatures })
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const handleResetFeatureToAI = async (featureId) => {
    if (!currentAssessment?.analysis) return
    const original = currentAssessment.analysis.features.find((f) => f.feature_id === featureId)
    if (!original) return
    const nextFeatures = {
      ...(currentAssessment.coach_features || {}),
      [featureId]: original,
    }
    setCurrentAssessment({ ...currentAssessment, coach_features: nextFeatures })
    try {
      await api.updateAssessment(currentAssessment.id, { coach_features: nextFeatures })
      notify('Reset to AI suggested rating.')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  const handleUpdateMeta = async (patch) => {
    if (!currentAssessment) return
    const optimistic = { ...currentAssessment, ...patch }
    setCurrentAssessment(optimistic)
    try {
      await api.updateAssessment(currentAssessment.id, patch)
    } catch {
      // keep silent during typing
    }
  }

  const handleNewAssessment = () => {
    setCurrentAssessment(null)
    setSetup({
      ...DEFAULT_SETUP,
      observation_date: new Date().toISOString().slice(0, 10),
    })
    setActiveTab('setup')
    notify('Started a new technical observation draft.')
  }

  const handleSelectAssessment = (asm) => {
    setCurrentAssessment(asm)
    setSetup(asm.setup)
    if (asm.analysis?.video) {
      setSelectedVideo(asm.analysis.video)
    }
    setActiveTab(asm.analysis ? 'mechanics' : 'setup')
  }

  const handleDeleteAssessment = async (id) => {
    try {
      await api.deleteAssessment(id)
      const next = assessments.filter((a) => a.id !== id)
      setAssessments(next)
      if (currentAssessment?.id === id) {
        handleNewAssessment()
      }
      notify('Assessment deleted.')
    } catch (err) {
      notify(err.message, 'error')
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F7F5]">
      <Header
        strokeLabel={selectedStroke?.label || 'Forehand slice'}
        status={currentAssessment?.status || 'draft'}
        activeTab={activeTab}
        onTabChange={(tab) => {
          if (tab === 'mechanics' && !currentAssessment) {
            handleContinueToMechanics()
          } else {
            setActiveTab(tab)
          }
        }}
        onOpenList={() => setListOpen(true)}
        onNewAssessment={handleNewAssessment}
        onExport={() => {
          if (currentAssessment) window.open(api.exportUrl(currentAssessment.id), '_blank')
        }}
        canExport={Boolean(currentAssessment)}
        backendReady={backendReady}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5">
        {activeTab === 'setup' ? (
          <SetupTab
            strokes={strokes}
            setup={setup}
            onChangeSetup={(next) => {
              setSetup(next)
              if (currentAssessment) {
                setCurrentAssessment({ ...currentAssessment, setup: next })
              }
            }}
            setupLocked={Boolean(currentAssessment?.setup_locked)}
            onUnlockSetup={handleUnlockSetup}
            onContinue={handleContinueToMechanics}
            saving={saving}
          />
        ) : (
          <MechanicsTab
            stroke={selectedStroke}
            assessment={currentAssessment}
            videos={videos}
            selectedVideo={selectedVideo}
            onSelectVideo={setSelectedVideo}
            onUploadVideo={handleUploadVideo}
            onImportYouTube={handleImportYouTube}
            onLoadSample={handleLoadSample}
            onRunAnalysis={handleRunAnalysis}
            onUpdateFeatureRating={handleUpdateFeatureRating}
            onResetFeatureToAI={handleResetFeatureToAI}
            onUpdateMeta={handleUpdateMeta}
            onBackToSetup={() => setActiveTab('setup')}
            uploading={uploading}
            analyzing={analyzing}
          />
        )}
      </main>

      <AssessmentListModal
        open={listOpen}
        onClose={() => setListOpen(false)}
        assessments={assessments}
        strokes={strokes}
        currentId={currentAssessment?.id}
        onSelect={handleSelectAssessment}
        onDelete={handleDeleteAssessment}
        onNew={handleNewAssessment}
      />

      {/* Toast notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div
            className={`rounded-xl px-4 py-3 text-sm font-semibold shadow-xl border ${
              toast.type === 'error'
                ? 'bg-[#FEE2E2] text-[#8A1C1C] border-[#F5A8A8]'
                : 'bg-[#121614] text-[#D4FF4E] border-[#2C332E]'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  )
}
