import React, { useState } from 'react'

/**
 * Interactive SVG Tennis Court matching the mobile app's exact color subdivisions:
 * Red (behind baseline), Orange (baseline -> midpoint), Yellow (midpoint -> service line), Green (service line -> net).
 * Allows clicking directly on zones to set landing target, Player (P) position, or Feeder (F) position.
 */
const ZONE_LIST = ['Zone 1', 'Zone 2', 'Zone 3']

export default function CourtDiagram({
  playerPosition,
  feederPosition,
  landingTarget,
  disabled = false,
  onChangePlayerPos,
  onChangeFeederPos,
  onChangeLandingTarget,
}) {
  const [clickMode, setClickMode] = useState('target') // 'target' | 'player' | 'feeder'

  // SVG coordinate system
  const courtLeft = 92
  const courtW = 246
  const zoneW = courtW / 3
  const netY = 236

  // Bands from top (opposite baseline side) down to net, then mirrored for player half
  const bandRows = [
    // Opposite half (where target & typically feeder are)
    { half: 'Opposite half', band: 'Red', y: 24, h: 42, fill: '#7D3222', label: 'Red', allowTarget: false },
    { half: 'Opposite half', band: 'Orange', y: 66, h: 58, fill: '#8B5920', label: 'Orange', allowTarget: true },
    { half: 'Opposite half', band: 'Yellow', y: 124, h: 56, fill: '#6C7D22', label: 'Yellow', allowTarget: true },
    { half: 'Opposite half', band: 'Green', y: 180, h: 56, fill: '#2B5B20', label: 'Green', allowTarget: true },
    // Player half (facing net upward)
    { half: 'Player half', band: 'Green', y: 236, h: 56, fill: '#2B5B20', label: 'Green', allowTarget: false },
    { half: 'Player half', band: 'Yellow', y: 292, h: 56, fill: '#6C7D22', label: 'Yellow', allowTarget: false },
    { half: 'Player half', band: 'Orange', y: 348, h: 58, fill: '#8B5920', label: 'Orange', allowTarget: false },
    { half: 'Player half', band: 'Red', y: 406, h: 42, fill: '#7D3222', label: 'Red', allowTarget: false },
  ]

  function handleCellClick(row, zoneName) {
    if (disabled) return
    if (clickMode === 'target' && row.allowTarget) {
      onChangeLandingTarget({ enabled: true, band: row.band, zone: zoneName })
    } else if (clickMode === 'player') {
      onChangePlayerPos({ half: row.half, band: row.band, zone: zoneName })
    } else if (clickMode === 'feeder') {
      onChangeFeederPos({ half: row.half, band: row.band, zone: zoneName })
    }
  }

  function getPinCenter(pos) {
    if (!pos) return null
    const row = bandRows.find((r) => r.half === pos.half && r.band === pos.band)
    const zi = ZONE_LIST.indexOf(pos.zone)
    if (!row || zi < 0) return null
    return {
      x: courtLeft + zi * zoneW + zoneW / 2,
      y: row.y + row.h / 2,
    }
  }

  const pCenter = getPinCenter(playerPosition)
  const fCenter = getPinCenter(feederPosition)
  // Offset slightly if P and F share the same cell
  const sameCell =
    playerPosition?.half === feederPosition?.half &&
    playerPosition?.band === feederPosition?.band &&
    playerPosition?.zone === feederPosition?.zone

  return (
    <div className="space-y-3">
      {/* Click mode selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[#5D6660]">23.77 × 8.23 m · fixed player view</span>
        {!disabled && (
          <div className="inline-flex rounded-xl bg-[#F2F4F1] p-1 text-xs">
            {[
              { id: 'target', label: 'Tap target' },
              { id: 'player', label: 'Place P' },
              { id: 'feeder', label: 'Place F' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setClickMode(m.id)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  clickMode === m.id
                    ? 'bg-white text-[#121614] shadow-sm'
                    : 'text-[#5D6660] hover:text-[#121614]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Court SVG container */}
      <div className="rounded-2xl overflow-hidden bg-[#2E6220] border border-[#234C18] p-2">
        <svg viewBox="0 0 380 472" className="w-full max-w-[400px] mx-auto select-none">
          {/* Outer lawn stripes */}
          <rect x="0" y="0" width="380" height="472" fill="#2E6220" rx="12" />
          {[0, 48, 96, 144, 192, 240, 288, 336].map((x, idx) => (
            <rect
              key={x}
              x={x}
              y="0"
              width="48"
              height="472"
              fill={idx % 2 === 0 ? '#326A23' : '#2B5B1E'}
              opacity="0.55"
            />
          ))}

          {/* Court bands & clickable cells */}
          {bandRows.map((row) => (
            <g key={`${row.half}-${row.band}`}>
              {/* Left band label */}
              <text
                x="78"
                y={row.y + row.h / 2 + 4}
                textAnchor="end"
                fill="rgba(255,255,255,0.92)"
                fontSize="12"
                fontWeight="600"
              >
                {row.label}
              </text>

              {ZONE_LIST.map((zoneName, zi) => {
                const x = courtLeft + zi * zoneW
                const isTarget =
                  row.allowTarget &&
                  landingTarget?.enabled &&
                  landingTarget?.band === row.band &&
                  landingTarget?.zone === zoneName
                const isClickable =
                  !disabled && (clickMode !== 'target' || row.allowTarget)

                return (
                  <g
                    key={zoneName}
                    onClick={() => handleCellClick(row, zoneName)}
                    className={isClickable ? 'cursor-pointer' : ''}
                  >
                    <rect
                      x={x}
                      y={row.y}
                      width={zoneW}
                      height={row.h}
                      fill={isTarget ? '#A8C438' : row.fill}
                      fillOpacity={isTarget ? 0.92 : 0.88}
                      stroke={isTarget ? '#F6FF8A' : 'none'}
                      strokeWidth={isTarget ? 3 : 0}
                    />
                    {/* Hover indicator tint handled softly via opacity */}
                    {isTarget && (
                      <rect
                        x={x + 2}
                        y={row.y + 2}
                        width={zoneW - 4}
                        height={row.h - 4}
                        fill="#D4FF4E"
                        fillOpacity="0.22"
                        stroke="#F6FF8A"
                        strokeWidth="1.5"
                      />
                    )}
                    {/* Subtle zone label inside opposite target grid */}
                    {row.band === 'Orange' && row.half === 'Opposite half' && (
                      <text
                        x={x + zoneW / 2}
                        y={row.y + 15}
                        textAnchor="middle"
                        fill="rgba(255,255,255,0.5)"
                        fontSize="9"
                        fontWeight="600"
                      >
                        Z{zi + 1}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>
          ))}

          {/* Court official markings (singles sidelines, baselines, service lines, dashed subdivisions) */}
          {/* Vertical dashed zone dividers */}
          <line
            x1={courtLeft + zoneW}
            y1="24"
            x2={courtLeft + zoneW}
            y2="448"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <line
            x1={courtLeft + zoneW * 2}
            y1="24"
            x2={courtLeft + zoneW * 2}
            y2="448"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* Horizontal dashed midpoints between baseline & service line */}
          <line
            x1={courtLeft}
            y1="124"
            x2={courtLeft + courtW}
            y2="124"
            stroke="rgba(255,255,255,0.8)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <line
            x1={courtLeft}
            y1="348"
            x2={courtLeft + courtW}
            y2="348"
            stroke="rgba(255,255,255,0.8)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* Outer court box (baselines + singles sidelines) */}
          <rect
            x={courtLeft}
            y="66"
            width={courtW}
            height="340"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          {/* Red behind baseline outline */}
          <rect
            x={courtLeft}
            y="24"
            width={courtW}
            height="42"
            fill="none"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="1.8"
          />
          <rect
            x={courtLeft}
            y="406"
            width={courtW}
            height="42"
            fill="none"
            stroke="rgba(255,255,255,0.75)"
            strokeWidth="1.8"
          />

          {/* Service lines */}
          <line x1={courtLeft} y1="180" x2={courtLeft + courtW} y2="180" stroke="#FFFFFF" strokeWidth="2.2" />
          <line x1={courtLeft} y1="292" x2={courtLeft + courtW} y2="292" stroke="#FFFFFF" strokeWidth="2.2" />

          {/* Center service lines */}
          <line
            x1={courtLeft + courtW / 2}
            y1="180"
            x2={courtLeft + courtW / 2}
            y2="292"
            stroke="#FFFFFF"
            strokeWidth="2.2"
          />
          {/* Center hash marks on baselines */}
          <line x1={courtLeft + courtW / 2} y1="66" x2={courtLeft + courtW / 2} y2="73" stroke="#FFFFFF" strokeWidth="2.2" />
          <line x1={courtLeft + courtW / 2} y1="399" x2={courtLeft + courtW / 2} y2="406" stroke="#FFFFFF" strokeWidth="2.2" />

          {/* Net line */}
          <line
            x1={courtLeft - 14}
            y1={netY}
            x2={courtLeft + courtW + 14}
            y2={netY}
            stroke="#FFFFFF"
            strokeWidth="4"
          />
          <line
            x1={courtLeft - 14}
            y1={netY}
            x2={courtLeft + courtW + 14}
            y2={netY}
            stroke="#1F2937"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <text
            x="72"
            y={netY + 4}
            textAnchor="end"
            fill="rgba(255,255,255,0.78)"
            fontSize="9"
            fontWeight="700"
            letterSpacing="0.06em"
          >
            NET
          </text>

          {/* Subtle arrow from Player to Target if both exist */}
          {pCenter && landingTarget?.enabled && landingTarget.band && landingTarget.zone && (() => {
            const tRow = bandRows.find(
              (r) => r.allowTarget && r.band === landingTarget.band
            )
            const tZi = ZONE_LIST.indexOf(landingTarget.zone)
            if (!tRow || tZi < 0) return null
            const tx = courtLeft + tZi * zoneW + zoneW / 2
            const ty = tRow.y + tRow.h / 2
            return (
              <line
                x1={pCenter.x}
                y1={pCenter.y}
                x2={tx}
                y2={ty}
                stroke="#D4FF4E"
                strokeWidth="2"
                strokeDasharray="5 5"
                opacity="0.7"
              />
            )
          })()}

          {/* Feeder Pin (F) */}
          {fCenter && (
            <g transform={`translate(${fCenter.x + (sameCell ? 14 : 0)}, ${fCenter.y})`}>
              <circle r="15" fill="#D5EF9C" stroke="#121614" strokeWidth="2.2" />
              <text
                y="5"
                textAnchor="middle"
                fill="#121614"
                fontSize="13"
                fontWeight="800"
              >
                F
              </text>
            </g>
          )}

          {/* Player Pin (P) */}
          {pCenter && (
            <g transform={`translate(${pCenter.x + (sameCell ? -14 : 0)}, ${pCenter.y})`}>
              <circle r="15" fill="#D4FF4E" stroke="#121614" strokeWidth="2.4" />
              <text
                y="5"
                textAnchor="middle"
                fill="#121614"
                fontSize="13"
                fontWeight="800"
              >
                P
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* Legend pills matching screenshot */}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1DA] bg-white px-3 py-1 text-xs font-medium text-[#37403B]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D4FF4E] border border-[#121614]" />
          P · player
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1DA] bg-white px-3 py-1 text-xs font-medium text-[#37403B]">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D5EF9C] border border-[#121614]" />
          F · feeder / partner
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1DA] bg-white px-3 py-1 text-xs font-medium text-[#37403B]">
          <span className="w-2.5 h-2.5 rounded-sm bg-[#A8C438] border border-[#121614]" />
          Target zone
        </span>
      </div>
    </div>
  )
}
