const API_BASE = ''

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    },
  })

  if (!res.ok) {
    let detail = `Request failed (${res.status})`
    try {
      const data = await res.json()
      if (data?.detail) detail = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail)
    } catch {
      try {
        const text = await res.text()
        if (text) detail = text.slice(0, 300)
      } catch {
        // ignore
      }
    }
    throw new Error(detail)
  }

  return res.json()
}

export const api = {
  health: () => request('/api/health'),
  listStrokes: () => request('/api/strokes'),

  // Assessments
  listAssessments: () => request('/api/assessments'),
  getAssessment: (id) => request(`/api/assessments/${id}`),
  createAssessment: (setup) =>
    request('/api/assessments', {
      method: 'POST',
      body: JSON.stringify({ setup }),
    }),
  updateAssessment: (id, payload) =>
    request(`/api/assessments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAssessment: (id) =>
    request(`/api/assessments/${id}`, {
      method: 'DELETE',
    }),
  exportUrl: (id) => `${API_BASE}/api/assessments/${id}/export`,

  // Videos
  listVideos: () => request('/api/videos'),
  uploadVideo: (file) => {
    const fd = new FormData()
    fd.append('file', file)
    return request('/api/videos/upload', {
      method: 'POST',
      body: fd,
    })
  },
  importYouTube: (url, maxDurationS = 90) =>
    request('/api/videos/youtube', {
      method: 'POST',
      body: JSON.stringify({ url, max_duration_s: maxDurationS }),
    }),
  loadSampleVideo: () =>
    request('/api/videos/sample', {
      method: 'POST',
    }),

  // AI pose biomechanics scoring (runs MediaPipe Pose Landmarker locally + scores in FastAPI)
  scorePose: (assessmentId, payload) =>
    request(`/api/assessments/${assessmentId}/score-pose`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
}
