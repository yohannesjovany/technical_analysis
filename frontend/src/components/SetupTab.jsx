import React, { useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Lock,
  Unlock,
} from 'lucide-react'
import CourtDiagram from './CourtDiagram'
import {
  BALL_TYPES,
  BAND_DESCRIPTIONS,
  COURT_BANDS,
  COURT_LAYOUTS,
  DELIVERY_TYPES,
  INCOMING_HEIGHTS,
  INCOMING_PACES,
  OBSERVER_POSITIONS,
  OBSERVER_ROLES,
  TARGET_BANDS,
  ZONES,
  formatPos,
  formatTarget,
} from '../constants/tennisData'

export default function SetupTab({
  strokes,
  setup,
  onChangeSetup,
  setupLocked,
  onUnlockSetup,
  onContinue,
  saving,
}) {
  const [openSections, setOpenSections] = useState({
    stroke: true,
    delivery: true,
    court: true,
    context: true,
  })
  const [error, setError] = useState('')

  const selectedStroke = strokes.find((s) => s.stroke_id === setup.stroke_id) || strokes[0]

  const toggle = (key) => setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }))

  const update = (patch) => {
    setError('')
    onChangeSetup({ ...setup, ...patch })
  }

  const updatePosField = (key, field, value) => {
    setError('')
    onChangeSetup({
      ...setup,
      [key]: { ...setup[key], [field]: value },
    })
  }

  const handleContinue = () => {
    if (!setup.observation_date?.trim()) {
      setError('Please enter an observation date (YYYY-MM-DD).')
      return
    }
    if (!setup.observer_name?.trim()) {
      setError('Please enter the observer name / ID.')
      return
    }
    if (!setup.racket_size?.trim()) {
      setError('Please enter the racket length / size.')
      return
    }
    setError('')
    onContinue()
  }

  const strokeCategories = Array.from(new Set(strokes.map((s) => s.category)))

  return (
    <div className="space-y-5 pb-12">
      {/* Observation setup summary card (matches screenshot 3) */}
      <div className="cs-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-[#121614]">
              Observation setup
            </h2>
            <p className="text-sm text-[#5D6660] mt-1">
              Setup at a glance ·{' '}
              <span className="font-medium text-[#121614]">{setup.delivery_type}</span> ·{' '}
              <span className="font-medium text-[#121614]">{setup.ball_type}</span> ·{' '}
              <span className="font-medium text-[#121614]">{setup.court_layout}</span>
            </p>
            <p className="text-sm text-[#5D6660] mt-1">
              Player: <span className="text-[#121614]">{formatPos(setup.player_position)}</span> →{' '}
              <span className="font-medium text-[#121614]">
                {formatTarget(setup.landing_target)}
              </span>
              {setup.landing_target?.enabled && setup.landing_target?.band && (
                <span> — {BAND_DESCRIPTIONS[setup.landing_target.band]}; one third of singles width.</span>
              )}
            </p>
          </div>
          {setupLocked && (
            <button
              type="button"
              onClick={onUnlockSetup}
              className="cs-btn-secondary py-2 px-3 text-xs"
            >
              <Unlock className="w-3.5 h-3.5" />
              Unlock to edit
            </button>
          )}
        </div>

        {setupLocked && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#F3F5F2] px-3.5 py-2.5 text-xs text-[#5D6660]">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>
              Setup is locked because AI analysis evidence is recorded. Equipment and task
              conditions are preserved; unlock to modify or create a new sample.
            </span>
          </div>
        )}
      </div>

      {/* Stroke Selection Card */}
      <section className="cs-card overflow-hidden">
        <button
          type="button"
          onClick={() => toggle('stroke')}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-[#FAFBF9] transition-colors"
        >
          <div>
            <h3 className="text-base font-bold text-[#121614]">Test stroke & handedness</h3>
            <p className="text-xs text-[#5D6660] mt-0.5">
              {selectedStroke?.label || setup.stroke_id} ·{' '}
              {setup.handedness === 'right' ? 'Right-handed' : 'Left-handed'}
            </p>
          </div>
          {openSections.stroke ? (
            <ChevronUp className="w-5 h-5 text-[#7D9B24]" />
          ) : (
            <ChevronDown className="w-5 h-5 text-[#7D9B24]" />
          )}
        </button>

        {openSections.stroke && (
          <div className="px-5 pb-5 space-y-4 border-t border-[#F0F2EE] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="cs-label mb-0">Player dominant hand · Required</span>
              <div className="inline-flex rounded-xl bg-[#F2F4F1] p-1">
                {[
                  { id: 'right', label: 'Right-handed' },
                  { id: 'left', label: 'Left-handed' },
                ].map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    disabled={setupLocked}
                    onClick={() => update({ handedness: h.id })}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all disabled:cursor-not-allowed ${
                      setup.handedness === h.id
                        ? 'bg-[#D4FF4E] text-[#121614] shadow-sm'
                        : 'text-[#5D6660] hover:text-[#121614]'
                    }`}
                  >
                    {h.label}
                  </button>
                ))}
              </div>
            </div>

            {strokeCategories.map((cat) => (
              <div key={cat}>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7A847D] mb-2">
                  {cat}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {strokes
                    .filter((s) => s.category === cat)
                    .map((stroke) => {
                      const active = setup.stroke_id === stroke.stroke_id
                      return (
                        <button
                          key={stroke.stroke_id}
                          type="button"
                          disabled={setupLocked}
                          onClick={() => update({ stroke_id: stroke.stroke_id })}
                          className={`text-left rounded-xl border p-3.5 transition-all disabled:cursor-not-allowed ${
                            active
                              ? 'border-[#121614] bg-[#F5FFD2] ring-1 ring-[#121614]'
                              : 'border-[#E0E5DE] bg-white hover:border-[#B8C2B5]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[#121614]">
                              {stroke.label}
                            </span>
                            {active && (
                              <span className="w-5 h-5 rounded-full bg-[#D4FF4E] border border-[#121614] flex items-center justify-center shrink-0">
                                <Check className="w-3 h-3 text-[#121614]" strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#5D6660] mt-1 line-clamp-2">
                            {stroke.description}
                          </p>
                          <p className="text-[11px] font-medium text-[#466114] mt-1.5">
                            {stroke.feature_count} AI mechanics features
                          </p>
                        </button>
                      )
                    })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Main 2-column grid for Delivery + Context on left, Court & Target on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-5">
          {/* Delivery Card */}
          <section className="cs-card overflow-hidden">
            <button
              type="button"
              onClick={() => toggle('delivery')}
              className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-[#FAFBF9] transition-colors"
            >
              <h3 className="text-base font-bold text-[#121614]">Delivery</h3>
              {openSections.delivery ? (
                <ChevronUp className="w-5 h-5 text-[#7D9B24]" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[#7D9B24]" />
              )}
            </button>
            {openSections.delivery && (
              <div className="px-5 pb-5 space-y-4 border-t border-[#F0F2EE] pt-4">
                <div>
                  <label className="cs-label">Delivery / incoming ball · Required</label>
                  <select
                    className="cs-select"
                    disabled={setupLocked}
                    value={setup.delivery_type}
                    onChange={(e) => update({ delivery_type: e.target.value })}
                  >
                    {DELIVERY_TYPES.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="cs-label">Incoming pace · Required</label>
                  <select
                    className="cs-select"
                    disabled={setupLocked}
                    value={setup.incoming_pace}
                    onChange={(e) => update({ incoming_pace: e.target.value })}
                  >
                    {INCOMING_PACES.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="cs-label">Incoming height · Required</label>
                  <select
                    className="cs-select"
                    disabled={setupLocked}
                    value={setup.incoming_height}
                    onChange={(e) => update({ incoming_height: e.target.value })}
                  >
                    {INCOMING_HEIGHTS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </section>

          {/* Stroke, equipment & context Card (matches screenshot 1) */}
          <section className="cs-card overflow-hidden">
            <button
              type="button"
              onClick={() => toggle('context')}
              className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-[#FAFBF9] transition-colors"
            >
              <h3 className="text-base font-bold text-[#121614]">
                Stroke, equipment &amp; context
              </h3>
              {openSections.context ? (
                <ChevronUp className="w-5 h-5 text-[#7D9B24]" />
              ) : (
                <ChevronDown className="w-5 h-5 text-[#7D9B24]" />
              )}
            </button>
            {openSections.context && (
              <div className="px-5 pb-5 space-y-4 border-t border-[#F0F2EE] pt-4">
                <p className="text-xs font-medium text-[#5D6660]">
                  Stroke: <span className="text-[#121614]">{selectedStroke?.label}</span> ·{' '}
                  {setup.handedness === 'right' ? 'Right-handed' : 'Left-handed'}
                </p>

                <div>
                  <label className="cs-label">Observation date (YYYY-MM-DD) · Required</label>
                  <input
                    type="date"
                    className="cs-input"
                    disabled={setupLocked}
                    value={setup.observation_date}
                    onChange={(e) => update({ observation_date: e.target.value })}
                  />
                </div>

                <div>
                  <label className="cs-label">Observer name / ID · Required</label>
                  <input
                    type="text"
                    className="cs-input"
                    placeholder="e.g. Coach Alex"
                    disabled={setupLocked}
                    value={setup.observer_name}
                    onChange={(e) => update({ observer_name: e.target.value })}
                  />
                </div>

                <div>
                  <label className="cs-label">Player name / ID (optional)</label>
                  <input
                    type="text"
                    className="cs-input"
                    placeholder="e.g. Player 1 (UTR 11)"
                    disabled={setupLocked}
                    value={setup.player_name}
                    onChange={(e) => update({ player_name: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="cs-label">Ball · Required</label>
                    <select
                      className="cs-select"
                      disabled={setupLocked}
                      value={setup.ball_type}
                      onChange={(e) => update({ ball_type: e.target.value })}
                    >
                      {BALL_TYPES.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="cs-label">Racket length / size · Required</label>
                    <input
                      type="text"
                      className="cs-input"
                      placeholder="e.g. 27, 29, 30"
                      disabled={setupLocked}
                      value={setup.racket_size}
                      onChange={(e) => update({ racket_size: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="cs-label">
                    Court layout · match the markings · Required
                  </label>
                  <select
                    className="cs-select"
                    disabled={setupLocked}
                    value={setup.court_layout}
                    onChange={(e) => update({ court_layout: e.target.value })}
                  >
                    {COURT_LAYOUTS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="cs-label">Context notes (optional)</label>
                  <textarea
                    rows={2}
                    className="cs-input resize-none"
                    placeholder="Camera angle, weather, wind, specific focus cues…"
                    disabled={setupLocked}
                    value={setup.notes}
                    onChange={(e) => update({ notes: e.target.value })}
                  />
                </div>

                <p className="text-[11px] text-[#7A847D] leading-relaxed">
                  Select a different stroke above. Equipment and task conditions are preserved
                  once AI mechanics evidence is recorded.
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Court positions & target card (matches screenshots 2 & 3) */}
        <section className="cs-card overflow-hidden lg:col-span-7">
          <button
            type="button"
            onClick={() => toggle('court')}
            className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-[#FAFBF9] transition-colors"
          >
            <h3 className="text-base font-bold text-[#121614]">Court positions &amp; target</h3>
            {openSections.court ? (
              <ChevronUp className="w-5 h-5 text-[#7D9B24]" />
            ) : (
              <ChevronDown className="w-5 h-5 text-[#7D9B24]" />
            )}
          </button>

          {openSections.court && (
            <div className="px-5 pb-5 space-y-5 border-t border-[#F0F2EE] pt-4">
              <CourtDiagram
                playerPosition={setup.player_position}
                feederPosition={setup.feeder_position}
                landingTarget={setup.landing_target}
                disabled={setupLocked}
                onChangePlayerPos={(pos) => update({ player_position: pos })}
                onChangeFeederPos={(pos) => update({ feeder_position: pos })}
                onChangeLandingTarget={(target) => update({ landing_target: target })}
              />

              {/* Position dropdowns */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="cs-label">Player starting position</label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      className="cs-select text-xs"
                      disabled={setupLocked}
                      value={setup.player_position.band}
                      onChange={(e) => updatePosField('player_position', 'band', e.target.value)}
                    >
                      {COURT_BANDS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    <select
                      className="cs-select text-xs"
                      disabled={setupLocked}
                      value={setup.player_position.zone}
                      onChange={(e) => updatePosField('player_position', 'zone', e.target.value)}
                    >
                      {ZONES.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="cs-label">Feeder / hitting partner position</label>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      className="cs-select text-xs"
                      disabled={setupLocked}
                      value={setup.feeder_position.band}
                      onChange={(e) => updatePosField('feeder_position', 'band', e.target.value)}
                    >
                      {COURT_BANDS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                    <select
                      className="cs-select text-xs"
                      disabled={setupLocked}
                      value={setup.feeder_position.zone}
                      onChange={(e) => updatePosField('feeder_position', 'zone', e.target.value)}
                    >
                      {ZONES.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="cs-label">Observer role</label>
                  <select
                    className="cs-select"
                    disabled={setupLocked}
                    value={setup.observer_role}
                    onChange={(e) => update({ observer_role: e.target.value })}
                  >
                    {OBSERVER_ROLES.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="cs-label">Observer position</label>
                  <select
                    className="cs-select"
                    disabled={setupLocked}
                    value={setup.observer_position}
                    onChange={(e) => update({ observer_position: e.target.value })}
                  >
                    {OBSERVER_POSITIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Landing target grid buttons (exact match to screenshot 2) */}
              <div className="pt-2 space-y-3 border-t border-[#F0F2EE]">
                <h4 className="text-sm font-bold text-[#121614]">Landing target</h4>
                <div className="space-y-2">
                  {TARGET_BANDS.map((band) => (
                    <div key={band} className="grid grid-cols-4 gap-2 items-center">
                      <span className="text-xs font-semibold text-[#37403B]">{band}</span>
                      {ZONES.map((zone) => {
                        const active =
                          setup.landing_target?.enabled &&
                          setup.landing_target?.band === band &&
                          setup.landing_target?.zone === zone
                        return (
                          <button
                            key={`${band}-${zone}`}
                            type="button"
                            disabled={setupLocked}
                            onClick={() =>
                              update({
                                landing_target: { enabled: true, band, zone },
                              })
                            }
                            className={`flex items-center justify-center gap-1 rounded-xl border py-2 px-2 text-xs font-semibold transition-all disabled:cursor-not-allowed ${
                              active
                                ? 'bg-[#D4FF4E] border-[#B2E228] text-[#121614] shadow-sm'
                                : 'bg-white border-[#D8DDD7] text-[#5D6660] hover:border-[#9FA99F]'
                            }`}
                          >
                            {active && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                            {zone}
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={setupLocked}
                  onClick={() =>
                    update({
                      landing_target: { enabled: false, band: null, zone: null },
                    })
                  }
                  className={`rounded-xl border px-4 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed ${
                    !setup.landing_target?.enabled
                      ? 'bg-[#121614] border-[#121614] text-white'
                      : 'bg-white border-[#D8DDD7] text-[#5D6660] hover:border-[#9FA99F]'
                  }`}
                >
                  No target
                </button>

                {/* Target explanation text */}
                <div className="rounded-xl bg-[#F6F8F5] border border-[#E5E9E3] p-3.5 text-xs text-[#5D6660] space-y-1.5 leading-relaxed">
                  <div className="font-bold text-[#121614]">
                    {formatTarget(setup.landing_target)}
                  </div>
                  {setup.landing_target?.enabled && setup.landing_target?.band && (
                    <p>
                      {setup.landing_target.band} · {setup.landing_target.zone} ·{' '}
                      {BAND_DESCRIPTIONS[setup.landing_target.band]}; one third of singles width.
                    </p>
                  )}
                  <p>A legal ball touching the target boundary counts as on target.</p>
                  <p>
                    Lane numbers follow the player&apos;s view facing the net. Red: behind baseline;
                    Orange: baseline to midpoint before service line; Yellow: midpoint to service
                    line; Green: service line to net.
                  </p>
                  <p>
                    Court lines are scaled to this layout. Colored subdivisions are fixed coaching
                    conventions, not proficiency standards. Red is a standing area, not a landing
                    target.
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Validation error */}
      {error && (
        <div className="rounded-xl border border-[#F5A8A8] bg-[#FEE2E2] px-4 py-3 text-sm font-medium text-[#8A1C1C]">
          {error}
        </div>
      )}

      {/* Primary Continue CTA (matches bottom lime button in screenshot 1) */}
      <button
        type="button"
        onClick={handleContinue}
        disabled={saving}
        className="cs-btn-primary w-full py-3.5 text-base"
      >
        {saving ? 'Saving setup…' : 'Continue to Mechanics'}
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  )
}
