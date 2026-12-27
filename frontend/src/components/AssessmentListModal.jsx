import React from 'react'
import { FolderOpen, Plus, Sparkles, Trash2, X } from 'lucide-react'

export default function AssessmentListModal({
  open,
  onClose,
  assessments,
  strokes,
  currentId,
  onSelect,
  onDelete,
  onNew,
}) {
  if (!open) return null

  const strokeLabel = (id) => strokes.find((s) => s.stroke_id === id)?.label || id

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-[#E5E9E3] overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0F2EE]">
          <div className="flex items-center gap-2">
            <FolderOpen className="w-5 h-5 text-[#4E7E0B]" />
            <h2 className="text-base font-bold text-[#121614]">Saved assessments</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-[#F2F4F1] flex items-center justify-center"
          >
            <X className="w-4 h-4 text-[#5D6660]" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-2.5 flex-1">
          {assessments.length === 0 ? (
            <div className="text-center py-8 text-sm text-[#5D6660]">
              No saved assessments yet. Complete Setup and continue to Mechanics to save your
              first assessment.
            </div>
          ) : (
            assessments.map((asm) => {
              const active = asm.id === currentId
              return (
                <div
                  key={asm.id}
                  onClick={() => {
                    onSelect(asm)
                    onClose()
                  }}
                  className={`cursor-pointer rounded-xl border p-3.5 transition-all flex items-center justify-between gap-3 ${
                    active
                      ? 'border-[#121614] bg-[#F5FFD2]'
                      : 'border-[#E5E9E3] bg-white hover:border-[#B6C0B3]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#121614] truncate">
                        {strokeLabel(asm.setup.stroke_id)}
                      </span>
                      {asm.status === 'analyzed' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#D4FF4E] px-2 py-0.5 text-[10px] font-bold text-[#121614]">
                          <Sparkles className="w-2.5 h-2.5" />
                          {Math.round(asm.analysis?.overall_score || 0)}/100
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#5D6660] mt-0.5 truncate">
                      {asm.setup.observer_name || 'No observer'} · {asm.setup.delivery_type} ·{' '}
                      {asm.setup.observation_date}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete(asm.id)
                    }}
                    title="Delete assessment"
                    className="p-2 rounded-lg text-[#8A938D] hover:text-[#B91C1C] hover:bg-[#FEE2E2] shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )
            })
          )}
        </div>

        <div className="p-4 border-t border-[#F0F2EE] bg-[#FAFBF9]">
          <button
            type="button"
            onClick={() => {
              onNew()
              onClose()
            }}
            className="cs-btn-primary w-full py-2.5"
          >
            <Plus className="w-4 h-4" />
            New technical assessment
          </button>
        </div>
      </div>
    </div>
  )
}
