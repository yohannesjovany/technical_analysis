import React, { useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Play,
  RotateCcw,
  Sparkles,
  UserCheck,
} from 'lucide-react'
import {
  FREQUENCY_RATINGS,
  ratingBadgeClass,
  statusColor,
} from '../constants/tennisData'

export default function FeatureCard({
  feature,
  onOverrideRating,
  onResetToAI,
  onSeekVideo,
}) {
  const [showAttempts, setShowAttempts] = useState(false)
  const [showGuide, setShowGuide] = useState(false)

  const isRecorded = Boolean(feature.rating)
  const isOverridden = feature.source === 'coach_override'
  const isAI = feature.source === 'ai'

  return (
    <article className="cs-card p-5 space-y-4">
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <span className="w-7 h-7 rounded-full bg-[#D4FF4E] text-[#121614] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
            {feature.order}
          </span>
          <div className="min-w-0">
            <h4 className="text-base font-bold text-[#121614] leading-snug">
              {feature.title}
            </h4>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <span className="inline-flex items-center rounded-full bg-[#EEF1EC] px-2.5 py-0.5 text-[11px] font-medium text-[#4A534D]">
                {feature.evidence_level}
              </span>
              {isAI && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F0FFC2] border border-[#C6E575] px-2 py-0.5 text-[11px] font-semibold text-[#2A490C]">
                  <Sparkles className="w-3 h-3" />
                  AI assessed · {Math.round((feature.confidence || 0) * 100)}% conf
                </span>
              )}
              {isOverridden && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] border border-[#93C5FD] px-2 py-0.5 text-[11px] font-semibold text-[#1E40AF]">
                  <UserCheck className="w-3 h-3" />
                  Coach override
                </span>
              )}
            </div>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${ratingBadgeClass(
            feature.rating,
          )}`}
        >
          {feature.rating || 'Unrecorded'}
        </span>
      </div>

      {/* Prompt */}
      <p className="text-sm text-[#37403B] leading-relaxed">{feature.prompt}</p>

      {/* AI Measured Metric Box */}
      {feature.primary_metric_value !== null && feature.primary_metric_value !== undefined && (
        <div className="rounded-xl bg-[#F6F8F5] border border-[#E5E9E3] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#6E7771]">
              {feature.primary_metric_name}
            </div>
            <div className="flex items-baseline gap-2 mt-0.5">
              <span className="text-2xl font-extrabold text-[#121614] tracking-tight">
                {feature.primary_metric_value}
                {feature.primary_metric_unit}
              </span>
              <span className="text-xs text-[#5D6660]">
                Target: {feature.target_range_label}
              </span>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-xs font-semibold text-[#121614]">
              {feature.clearly_viewed_attempts} / {feature.total_attempts} swings tracked
            </div>
            {feature.ai_suggested_rating && isOverridden && (
              <button
                type="button"
                onClick={() => onResetToAI(feature.feature_id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4A6B12] hover:underline mt-1"
              >
                <RotateCcw className="w-3 h-3" />
                Reset to AI ({feature.ai_suggested_rating})
              </button>
            )}
          </div>
        </div>
      )}

      {/* AI Explanation & Cue */}
      {feature.ai_explanation && (
        <div className="text-xs text-[#4C554F] space-y-1.5 leading-relaxed">
          <p>{feature.ai_explanation}</p>
          {feature.coaching_cue && (
            <p className="text-[#23390E] bg-[#F4FDE0] border border-[#DCEFA6] rounded-lg px-3 py-2">
              <strong className="font-semibold">Coaching cue:</strong> {feature.coaching_cue}
            </p>
          )}
        </div>
      )}

      {/* Frequency Rating buttons (AI-selected, coach editable!) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[#5D6660]">
          <span>Frequency rating (click to confirm or override)</span>
          {!isRecorded && (
            <span className="font-semibold text-[#8A5A12]">
              {feature.missing_evidence_reason || 'Missing evidence'}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {FREQUENCY_RATINGS.map((rating) => {
            const selected = feature.rating === rating
            const isAiPick = feature.ai_suggested_rating === rating
            return (
              <button
                key={rating}
                type="button"
                onClick={() => onOverrideRating(feature.feature_id, rating)}
                className={`relative rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all ${
                  selected
                    ? 'bg-[#D4FF4E] border-[#121614] text-[#121614] shadow-sm'
                    : 'bg-white border-[#D8DDD7] text-[#5D6660] hover:border-[#8A938D] hover:text-[#121614]'
                }`}
              >
                {rating}
                {isAiPick && !selected && (
                  <span
                    title="AI suggested"
                    className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#8CC618]"
                  />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Expandable per-attempt tally & details */}
      {feature.attempts?.length > 0 && (
        <div className="border-t border-[#F0F2EE] pt-3">
          <button
            type="button"
            onClick={() => setShowAttempts((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold text-[#121614] py-1 hover:text-[#3A5410]"
          >
            <span>Per-attempt AI tally &amp; timestamps ({feature.attempts.length})</span>
            {showAttempts ? (
              <ChevronUp className="w-4 h-4 text-[#5D6660]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[#5D6660]" />
            )}
          </button>

          {showAttempts && (
            <div className="mt-2.5 space-y-2">
              {feature.attempts.map((att) => (
                <div
                  key={att.attempt_number}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#EAEEE8] bg-[#FAFBF9] px-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#121614]">
                        Swing #{att.attempt_number}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${statusColor(
                          att.rating,
                        )}`}
                      >
                        {att.rating}
                      </span>
                      {att.metric_value !== null && att.metric_value !== undefined && (
                        <span className="font-mono font-semibold text-[#121614]">
                          {att.metric_value}
                          {att.metric_unit}
                        </span>
                      )}
                    </div>
                    <p className="text-[#5D6660] mt-0.5">{att.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSeekVideo(Math.max(0, att.contact_time_s - 0.35))}
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white border border-[#D8DDD7] px-2.5 py-1.5 text-[11px] font-semibold text-[#121614] hover:bg-[#D4FF4E] transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    {att.contact_time_s.toFixed(1)}s
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Expandable rating guide */}
      <div className="border-t border-[#F0F2EE] pt-2">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-semibold text-[#5D6660] py-1 hover:text-[#121614]"
        >
          <span>Rating guide · examples &amp; acceptable variations</span>
          {showGuide ? (
            <ChevronUp className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>
        {showGuide && (
          <div className="mt-2 rounded-xl bg-[#F6F8F5] p-3 text-xs text-[#4A534D] space-y-1.5 leading-relaxed">
            <p>
              <strong className="text-[#121614]">Pass criterion:</strong> {feature.rating_guide}
            </p>
            <p>
              <strong className="text-[#121614]">Acceptable variations:</strong>{' '}
              {feature.acceptable_variations}
            </p>
          </div>
        )}
      </div>
    </article>
  )
}
