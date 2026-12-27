import React, { useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

const METRIC_OPTIONS = [
  { id: 'speed', label: 'Swing speed' },
  { id: 'angles', label: 'Knee & elbow angles' },
  { id: 'rotation', label: 'Shoulder turn & X-factor' },
]

export default function BiomechCharts({ timeline = [], onSeekVideo }) {
  const [view, setView] = useState('speed')

  if (!timeline.length) return null

  const peakPoints = timeline.filter((pt) => pt.is_contact_peak)

  const handleChartClick = (state) => {
    if (state?.activePayload?.[0]?.payload?.time_s !== undefined && onSeekVideo) {
      onSeekVideo(state.activePayload[0].payload.time_s)
    }
  }

  return (
    <div className="cs-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#121614]">Biomechanics timeline</h3>
          <p className="text-xs text-[#5D6660]">
            Click any point on the chart to jump the video player
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-[#F2F4F1] p-1 text-xs">
          {METRIC_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setView(opt.id)}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                view === opt.id
                  ? 'bg-white text-[#121614] shadow-sm'
                  : 'text-[#5D6660] hover:text-[#121614]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-56 w-full">
        {view === 'speed' ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={timeline} onClick={handleChartClick}>
              <defs>
                <linearGradient id="speedGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#9EDB14" stopOpacity={0.55} />
                  <stop offset="95%" stopColor="#9EDB14" stopOpacity={0.04} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EAEEE8" />
              <XAxis
                dataKey="time_s"
                tickFormatter={(v) => `${v}s`}
                fontSize={11}
                stroke="#7A847D"
              />
              <YAxis fontSize={11} stroke="#7A847D" unit="" width={36} />
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #DCE1DA',
                  fontSize: '12px',
                }}
                formatter={(val) => [`${val} bh/s`, 'Wrist speed']}
                labelFormatter={(t) => `Time: ${t}s`}
              />
              <Area
                type="monotone"
                dataKey="wrist_speed"
                stroke="#4E7E0B"
                strokeWidth={2}
                fill="url(#speedGrad)"
              />
              {peakPoints.map((p) => (
                <ReferenceDot
                  key={p.time_s}
                  x={p.time_s}
                  y={p.wrist_speed}
                  r={5}
                  fill="#121614"
                  stroke="#D4FF4E"
                  strokeWidth={2}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        ) : view === 'angles' ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timeline} onClick={handleChartClick}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EAEEE8" />
              <XAxis
                dataKey="time_s"
                tickFormatter={(v) => `${v}s`}
                fontSize={11}
                stroke="#7A847D"
              />
              <YAxis fontSize={11} stroke="#7A847D" domain={[60, 190]} width={36} />
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #DCE1DA',
                  fontSize: '12px',
                }}
                labelFormatter={(t) => `Time: ${t}s`}
              />
              <Line
                type="monotone"
                dataKey="knee_angle_deg"
                name="Knee angle (°)"
                stroke="#2E5E24"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="elbow_angle_deg"
                name="Elbow angle (°)"
                stroke="#8CC618"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={timeline} onClick={handleChartClick}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EAEEE8" />
              <XAxis
                dataKey="time_s"
                tickFormatter={(v) => `${v}s`}
                fontSize={11}
                stroke="#7A847D"
              />
              <YAxis fontSize={11} stroke="#7A847D" domain={[0, 100]} width={36} />
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #DCE1DA',
                  fontSize: '12px',
                }}
                labelFormatter={(t) => `Time: ${t}s`}
              />
              <Line
                type="monotone"
                dataKey="shoulder_turn_deg"
                name="Shoulder turn (°)"
                stroke="#121614"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="hip_shoulder_sep_deg"
                name="Hip–shoulder sep (°)"
                stroke="#D97706"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
