import React from 'react'
import { ArrowLeft, Download, FolderOpen, Lock, Plus, Sparkles } from 'lucide-react'

const TABS = [
  { id: 'setup', num: '1', label: 'Setup', enabled: true },
  { id: 'mechanics', num: '2', label: 'Mechanics', enabled: true },
  { id: 'live_ball', num: '3', label: 'Live ball', enabled: false },
  { id: 'priorities', num: '4', label: 'Priorities', enabled: false },
]

export default function Header({
  strokeLabel,
  status,
  activeTab,
  onTabChange,
  onOpenList,
  onNewAssessment,
  onExport,
  canExport,
  backendReady,
}) {
  const statusLabel = {
    draft: 'draft',
    analyzed: 'AI analyzed',
    completed: 'completed',
    not_assessed: 'not assessed',
  }[status] || 'draft'

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#E5E9E3]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        {/* Top row */}
        <div className="flex items-center justify-between h-16 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={onOpenList}
              title="Saved assessments"
              className="w-9 h-9 rounded-xl border border-[#E5E9E3] bg-white hover:bg-[#F4F6F3] flex items-center justify-center transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4 text-[#121614]" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-[#121614] truncate">
                  {strokeLabel}
                </h1>
                {status === 'analyzed' && (
                  <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#D4FF4E] px-2 py-0.5 text-[11px] font-semibold text-[#121614]">
                    <Sparkles className="w-3 h-3" />
                    AI Ready
                  </span>
                )}
              </div>
              <p className="text-xs text-[#5D6660] truncate">
                Technical observation · {statusLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`hidden md:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium border ${
                backendReady
                  ? 'bg-[#F0FFC2] text-[#26410D] border-[#C9E975]'
                  : 'bg-[#FEF3C7] text-[#784A06] border-[#F6D36B]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  backendReady ? 'bg-[#3C7A14]' : 'bg-[#D97706]'
                }`}
              />
              {backendReady ? 'Pose AI ready' : 'Connecting…'}
            </span>

            <button
              onClick={onOpenList}
              className="cs-btn-secondary py-2 px-3 text-xs hidden sm:inline-flex"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              Assessments
            </button>

            <button
              onClick={onNewAssessment}
              title="New assessment"
              className="cs-btn-secondary py-2 px-3 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New</span>
            </button>

            {canExport && (
              <button
                onClick={onExport}
                title="Export JSON report"
                className="w-9 h-9 rounded-xl border border-[#E5E9E3] bg-white hover:bg-[#F4F6F3] flex items-center justify-center transition-colors"
              >
                <Download className="w-4 h-4 text-[#121614]" />
              </button>
            )}
          </div>
        </div>

        {/* 4-Tab stepper */}
        <nav className="flex items-center gap-1 sm:gap-6 overflow-x-auto -mb-px">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                disabled={!tab.enabled}
                onClick={() => tab.enabled && onTabChange(tab.id)}
                className={`relative flex items-center gap-1.5 py-3 px-1.5 sm:px-2 text-xs sm:text-sm whitespace-nowrap transition-colors ${
                  isActive
                    ? 'font-bold text-[#121614]'
                    : tab.enabled
                    ? 'font-medium text-[#5D6660] hover:text-[#121614]'
                    : 'font-medium text-[#9AA39D] cursor-not-allowed'
                }`}
              >
                <span>{tab.num}</span>
                <span>{tab.label}</span>
                {!tab.enabled && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-[#F1F3F0] px-1.5 py-0.5 text-[10px] font-medium text-[#8A938D]">
                    <Lock className="w-2.5 h-2.5" />
                    Later
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full bg-[#121614]" />
                )}
              </button>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
