const ADMIN_TOKEN_KEY = 'tutorlens-ai.admin.token'
const ADMIN_PROFILE_KEY = 'tutorlens-ai.admin.profile'

function readStorageValue(key) {
  if (typeof window === 'undefined') {
    return null
  }

  return window.localStorage.getItem(key)
}

function writeStorageValue(key, value) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.setItem(key, value)
}

function removeStorageValue(key) {
  if (typeof window === 'undefined') {
    return
  }

  window.localStorage.removeItem(key)
}

function saveAdminSession({ token, admin }) {
  if (token) {
    writeStorageValue(ADMIN_TOKEN_KEY, token)
  }

  if (admin) {
    writeStorageValue(ADMIN_PROFILE_KEY, JSON.stringify(admin))
  }
}

function getAdminToken() {
  return readStorageValue(ADMIN_TOKEN_KEY) || ''
}

function getAdminProfile() {
  const raw = readStorageValue(ADMIN_PROFILE_KEY)
  if (!raw) {
    return null
  }

  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null
    }

    return parsed
  } catch {
    return null
  }
}

function isAdminAuthenticated() {
  return Boolean(getAdminToken())
}

function getAdminAuthHeaders() {
  const token = getAdminToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

function clearAdminSession() {
  removeStorageValue(ADMIN_TOKEN_KEY)
  removeStorageValue(ADMIN_PROFILE_KEY)
}

export {
  clearAdminSession,
  getAdminAuthHeaders,
  getAdminProfile,
  getAdminToken,
  isAdminAuthenticated,
  saveAdminSession,
}
