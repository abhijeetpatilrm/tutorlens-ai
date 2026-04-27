const Sentry = require('@sentry/node')
const Tracing = require('@sentry/tracing')

let sentryInitialized = false

/**
 * Initialize Sentry for error tracking and performance monitoring
 * Must be called BEFORE creating the Express app
 */
function initializeSentry(options = {}) {
  const dsn = process.env.SENTRY_DSN
  const environment = process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development'
  const tracesSampleRate = parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || '0.5')

  // Only initialize Sentry if DSN is provided
  if (!dsn) {
    console.warn('⚠️ SENTRY_DSN not configured. Error tracking disabled.')
    sentryInitialized = false
    return Sentry
  }

  Sentry.init({
    dsn,
    environment,
    tracesSampleRate,
    integrations: [
      // Performance monitoring for Express
      new Tracing.Integrations.Express({
        app: true,
        request: true,
        transaction: 'name',
      }),
    ],
    // Set traces sample rate in production to lower value (10%)
    // to avoid excessive billing, in development use 100% for full insight
    ...(environment === 'production' && { tracesSampleRate: 0.1 }),
    ...(environment === 'development' && { tracesSampleRate: 1.0 }),

    // Configuration
    beforeSend(event, hint) {
      // Filter out certain errors (optional)
      if (event.exception) {
        const error = hint.originalException

        // Skip 429 (rate limit) errors in Sentry (we handle via metrics)
        if (error?.statusCode === 429) {
          return null
        }

        // Skip 4xx client errors unless they're 400 (bad request)
        if (error?.statusCode === 404 || error?.statusCode === 403) {
          return null
        }
      }

      return event
    },

    // Release tracking (optional; set in CI/CD)
    release: process.env.SENTRY_RELEASE || '1.0.0',

    // Attach stack traces to all messages
    attachStacktrace: true,
  })

  sentryInitialized = true
  return Sentry
}

/**
 * Error identity middleware for Sentry
 * Extracts user/session info and attaches to error context
 */
function sentryContextMiddleware(req, _res, next) {
  try {
    if (!sentryInitialized) {
      return next()
    }

    const sessionId = req?.body?.sessionId || req?.query?.sessionId || 'unknown'
    const ip = req.ip || 'unknown'

    Sentry.setContext('request', {
      method: req.method,
      path: req.path,
      ip,
      user_agent: req.get('user-agent'),
    })

    Sentry.setTag('session_id', sessionId)
    Sentry.setUser({
      ip_address: ip,
      id: sessionId,
    })
  } catch (e) {
    // Silently fail; don't break request if context setting fails
  }

  next()
}

/**
 * Sentry request handler middleware
 * Must be added BEFORE routes
 */
function sentryRequestHandler() {
  // If Sentry is not initialized, return no-op middleware
  if (!sentryInitialized) {
    return (_req, _res, next) => next()
  }
  return Sentry.Handlers.requestHandler()
}

/**
 * Sentry error handler middleware
 * Must be added AFTER all other middleware and error handlers
 */
function sentryErrorHandler() {
  // If Sentry is not initialized, return no-op middleware
  if (!sentryInitialized) {
    // Preserve the original error so downstream handlers can format it.
    return (err, _req, _res, next) => next(err)
  }
  return Sentry.Handlers.errorHandler()
}

module.exports = {
  initializeSentry,
  sentryContextMiddleware,
  sentryErrorHandler,
  sentryRequestHandler,
  Sentry,
}
