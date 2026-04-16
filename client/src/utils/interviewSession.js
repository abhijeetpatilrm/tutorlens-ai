const SESSION_STORAGE_KEY = 'tutorlens-ai.session'

function createEmptySession() {
  return {
    sessionId: crypto.randomUUID(),
    startTime: null,
    endTime: null,
    totalResponses: 0,
  }
}

function readSessionFromStorage() {
  if (typeof window === 'undefined') {
    return null
  }

  const storedValue = window.localStorage.getItem(SESSION_STORAGE_KEY)

  if (!storedValue) {
    return null
  }

  try {
    const parsedValue = JSON.parse(storedValue)

    if (!parsedValue || typeof parsedValue !== 'object' || Array.isArray(parsedValue)) {
      return null
    }

    return {
      sessionId: typeof parsedValue.sessionId === 'string' && parsedValue.sessionId.trim() ? parsedValue.sessionId : crypto.randomUUID(),
      startTime: typeof parsedValue.startTime === 'string' && parsedValue.startTime.trim() ? parsedValue.startTime : null,
      endTime: typeof parsedValue.endTime === 'string' && parsedValue.endTime.trim() ? parsedValue.endTime : null,
      totalResponses: Number.isFinite(parsedValue.totalResponses) ? Math.max(0, Math.trunc(parsedValue.totalResponses)) : 0,
    }
  } catch {
    return null
  }
}

function writeSessionToStorage(session) {
  if (typeof window === 'undefined') {
    return session
  }

  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session))
  return session
}

function ensureInterviewSession() {
  const existingSession = readSessionFromStorage()

  if (existingSession) {
    return existingSession
  }

  return writeSessionToStorage(createEmptySession())
}

function updateInterviewSession(updater) {
  const currentSession = ensureInterviewSession()
  const nextSession = updater(currentSession)
  return writeSessionToStorage(nextSession)
}

function markSessionStarted(startTime = new Date().toISOString()) {
  return updateInterviewSession((session) =>
    session.startTime
      ? session
      : {
          ...session,
          startTime,
          endTime: null,
          totalResponses: 0,
        },
  )
}

function incrementInterviewResponses() {
  return updateInterviewSession((session) => ({
    ...session,
    totalResponses: session.totalResponses + 1,
  }))
}

function markSessionEnded(endTime = new Date().toISOString()) {
  return updateInterviewSession((session) => ({
    ...session,
    endTime,
  }))
}

function resetInterviewSessionProgress() {
  return updateInterviewSession((session) => ({
    ...session,
    startTime: null,
    endTime: null,
    totalResponses: 0,
  }))
}

function shortenSessionId(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId.trim()) {
    return '—'
  }

  return sessionId.trim().slice(0, 8)
}

function formatDuration(startTime, endTime) {
  if (!startTime || !endTime) {
    return '0 sec'
  }

  const startDate = new Date(startTime)
  const endDate = new Date(endTime)

  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return '0 sec'
  }

  const totalSeconds = Math.max(0, Math.round((endDate.getTime() - startDate.getTime()) / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60

  if (minutes === 0) {
    return `${seconds} sec`
  }

  return `${minutes} min ${seconds} sec`
}

export {
  ensureInterviewSession,
  formatDuration,
  incrementInterviewResponses,
  markSessionEnded,
  markSessionStarted,
  resetInterviewSessionProgress,
  shortenSessionId,
}