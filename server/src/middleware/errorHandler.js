const { logError } = require('../utils/logger')

function errorHandler(err, req, res, _next) {
  const statusCode = err?.statusCode || 500
  const sessionId = req?.body?.sessionId || 'unknown'
  const path = req?.path || 'unknown'

  // Log all errors with context for debugging
  if (statusCode >= 500) {
    logError('Unhandled API error', err, {
      statusCode,
      path,
      sessionId,
      method: req?.method,
      ip: req?.ip,
    })
  } else {
    logError('API error', err, {
      statusCode,
      path,
      sessionId,
      errorType: err?.name,
    })
  }

  // Determine if we should expose the error message to the client
  const shouldExposeError = err?.expose || (statusCode >= 400 && statusCode < 500)

  const message = shouldExposeError
    ? err.message
    : statusCode >= 500
      ? 'Internal server error. Please try again later.'
      : 'Request error.'

  // Never expose stack traces or internal details to clients
  res.status(statusCode).json({
    error: message,
    // Only include request ID in non-production for debugging
    ...(process.env.NODE_ENV !== 'production' && { debug: { statusCode, path } }),
  })
}

module.exports = { errorHandler }
