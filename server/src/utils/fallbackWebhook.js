const crypto = require('crypto')
const { logError, logInfo } = require('./logger')

function parseBoolean(value, defaultValue) {
  if (value === undefined || value === null || value === '') return defaultValue
  return String(value).toLowerCase() === 'true'
}

function parseTimeout(value, defaultValue = 5000) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return defaultValue
  }
  return parsed
}

function getWebhookConfig() {
  const url = (process.env.EVALUATION_WEBHOOK_URL || '').trim()
  const enabled = parseBoolean(process.env.EVALUATION_WEBHOOK_ENABLED, true)
  const timeoutMs = parseTimeout(process.env.EVALUATION_WEBHOOK_TIMEOUT_MS, 5000)
  const requireHttps = parseBoolean(process.env.EVALUATION_WEBHOOK_REQUIRE_HTTPS, true)
  const secret = (process.env.EVALUATION_WEBHOOK_SECRET || '').trim()
  const token = (process.env.EVALUATION_WEBHOOK_TOKEN || '').trim()

  return {
    enabled,
    url,
    timeoutMs,
    requireHttps,
    secret,
    token,
  }
}

function isAllowedWebhookUrl(url) {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:') return true

    // Allow local plain HTTP only for local testing.
    return parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  } catch {
    return false
  }
}

async function sendEvaluationFallback(payload) {
  const { enabled, url, timeoutMs, requireHttps, secret, token } = getWebhookConfig()
  if (!enabled || !url) {
    return { delivered: false, reason: 'disabled_or_missing_url' }
  }

  if (requireHttps && !isAllowedWebhookUrl(url)) {
    logError('Evaluation fallback webhook blocked due to insecure or invalid URL', null, { target: url })
    return { delivered: false, reason: 'insecure_or_invalid_url' }
  }

  const controller = new AbortController()
  const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs)
  const requestBody = JSON.stringify(payload)
  const timestamp = new Date().toISOString()
  const signature = secret
    ? `sha256=${crypto.createHmac('sha256', secret).update(`${timestamp}.${requestBody}`).digest('hex')}`
    : ''

  const headers = {
    'Content-Type': 'application/json',
    'X-TutorLens-Event': 'evaluation.generated',
    'X-TutorLens-Timestamp': timestamp,
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  if (signature) {
    headers['X-TutorLens-Signature'] = signature
  }

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: requestBody,
      signal: controller.signal,
    })

    if (!response.ok) {
      logError('Evaluation fallback webhook returned non-2xx response', null, {
        status: response.status,
        statusText: response.statusText,
      })
      return { delivered: false, reason: `http_${response.status}` }
    }

    logInfo('Evaluation fallback webhook delivered', { target: url })
    return { delivered: true }
  } catch (error) {
    logError('Evaluation fallback webhook failed', error)
    return { delivered: false, reason: error?.name || 'request_failed' }
  } finally {
    clearTimeout(timeoutHandle)
  }
}

module.exports = {
  sendEvaluationFallback,
}
