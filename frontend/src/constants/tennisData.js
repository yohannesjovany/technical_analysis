export const DELIVERY_TYPES = [
  'Hand fed',
  'Racket fed',
  'Live rally',
  'Ball machine',
  'Self-fed (serve)',
]

export const INCOMING_PACES = [
  'Slow / gentle',
  'Comfortable',
  'Moderate',
  'Fast / heavy',
  'Variable',
]

export const INCOMING_HEIGHTS = [
  'Below knee',
  'Knee to waist',
  'Waist height',
  'Above waist',
  'Shoulder / high',
  'Variable',
]

export const COURT_BANDS = ['Red', 'Orange', 'Yellow', 'Green']
export const TARGET_BANDS = ['Orange', 'Yellow', 'Green']
export const ZONES = ['Zone 1', 'Zone 2', 'Zone 3']

export const OBSERVER_ROLES = [
  'Separate observer',
  'Coach feeding',
  'Video / remote observer',
]

export const OBSERVER_POSITIONS = [
  'Behind baseline · centre',
  'Behind baseline · deuce side',
  'Behind baseline · ad side',
  'Net post · side',
  'Elevated · camera tripod',
  'Opposite side · baseline',
]

export const BALL_TYPES = [
  'Red (stage 3)',
  'Orange (stage 2)',
  'Green',
  'Yellow (standard)',
]

export const COURT_LAYOUTS = [
  'Full court',
  '3/4 court (Orange)',
  'Mini court (Red)',
  'Half court',
]

export const FREQUENCY_RATINGS = ['Never', 'Rarely', 'Sometimes', 'Often', 'Always']

export const BAND_DESCRIPTIONS = {
  Red: 'behind the baseline (standing area only, not a landing target)',
  Orange: 'baseline to midpoint before the service line',
  Yellow: 'midpoint to the service line',
  Green: 'service line to net',
}

export const DEFAULT_SETUP = {
  stroke_id: 'forehand_slice',
  handedness: 'right',
  delivery_type: 'Live rally',
  incoming_pace: 'Comfortable',
  incoming_height: 'Variable',
  player_position: {
    half: 'Player half',
    band: 'Orange',
    zone: 'Zone 2',
  },
  feeder_position: {
    half: 'Opposite half',
    band: 'Yellow',
    zone: 'Zone 2',
  },
  observer_role: 'Separate observer',
  observer_position: 'Behind baseline · centre',
  landing_target: {
    enabled: true,
    band: 'Yellow',
    zone: 'Zone 3',
  },
  observation_date: new Date().toISOString().slice(0, 10),
  observer_name: '',
  player_name: '',
  ball_type: 'Green',
  racket_size: '30',
  court_layout: 'Full court',
  notes: '',
}

export const SAMPLE_YOUTUBE_URL = 'https://www.youtube.com/watch?v=T11UOOEB2dM'

export function formatPos(pos) {
  if (!pos) return ''
  return `${pos.half} · ${pos.band} · ${pos.zone}`
}

export function formatTarget(target) {
  if (!target?.enabled || !target.band || !target.zone) return 'No target'
  return `${target.band} · ${target.zone}`
}

export function ratingBadgeClass(rating) {
  switch (rating) {
    case 'Always':
      return 'bg-[#D4FF4E] text-[#121614] border-[#B9E834]'
    case 'Often':
      return 'bg-[#E9F9C6] text-[#28440E] border-[#C6E58B]'
    case 'Sometimes':
      return 'bg-[#FEF3C7] text-[#784A06] border-[#F6D36B]'
    case 'Rarely':
      return 'bg-[#FFEDD5] text-[#8A3B12] border-[#F9C08B]'
    case 'Never':
      return 'bg-[#FEE2E2] text-[#8A1C1C] border-[#F5A8A8]'
    default:
      return 'bg-[#F2F4F1] text-[#5D6660] border-[#DCE1DA]'
  }
}

export function statusColor(verdict) {
  switch (verdict) {
    case 'pass':
      return 'bg-[#E9F9C6] text-[#26410D] border-[#BCE07A]'
    case 'partial':
      return 'bg-[#FEF3C7] text-[#784A06] border-[#F5D26A]'
    case 'fail':
      return 'bg-[#FEE2E2] text-[#8A1C1C] border-[#F5A8A8]'
    default:
      return 'bg-[#F2F4F1] text-[#5D6660] border-[#DCE1DA]'
  }
}
