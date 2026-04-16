const { recordHttpRequest, recordRateLimitHit } = require('../utils/metrics')
const { logInfo } = require('../utils/logger')

/**
 * Middleware to record HTTP request metrics for Prometheus
 * Tracks: response time, request count, errors
 */
function metricsMiddleware(req, res, next) {
  const start = Date.now()

  // Capture the original res.end to measure complete response time
  const originalEnd = res.end

  res.end = function(...args) {
    const duration = (Date.now() - start) / 1000 // Convert to seconds

    // Use route.path if available, otherwise use req.path
    const route = req.route?.path || req.path || 'unknown'
    const method = req.method

    recordHttpRequest(method, route, res.statusCode, duration)

    // Log very slow requests (> 2 seconds)
    if (duration > 2) {
      logInfo('Slow request detected', {
        method,
        path: route,
        duration_ms: Math.round(duration * 1000),
        status_code: res.statusCode,
      })
    }

    // Call the original end method
    originalEnd.apply(res, args)
  }

  next()
}

/**
 * Middleware to record rate limit hits
 * Designed to work with express-rate-limit
 */
function rateLimitMetricsMiddleware(req, res, next) {
  // Check for rate limit headers from express-rate-limit
  const rateLimitRemaining = res.getHeader('RateLimit-Remaining')
  const rateLimitReset = res.getHeader('RateLimit-Reset')

  // If we can detect rate limit information, log it
  if (rateLimitRemaining !== undefined) {
    const remaining = parseInt(rateLimitRemaining)
    if (remaining === 0) {
      const ipRange = req.ip?.split('.').slice(0, 3).join('.') || 'unknown'
      recordRateLimitHit(req.path, ipRange)

      logInfo('Rate limit exceeded', {
        path: req.path,
        ip: req.ip,
        reset_at: new Date(parseInt(rateLimitReset) * 1000),
      })
    }
  }

  next()
}

module.exports = {
  metricsMiddleware,
  rateLimitMetricsMiddleware,
}
