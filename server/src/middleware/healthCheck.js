const Groq = require('groq-sdk')
const { logError, logInfo } = require('../utils/logger')
const { healthCheck: databaseHealthCheck } = require('../utils/database')

/**
 * Deep health check endpoint
 * Verifies all critical dependencies:
 * - API is running
 * - Groq API is accessible
 * - Optional: Database connection (when added in Phase 3)
 * - Optional: Redis connection (when added in Phase 9)
 */
async function deepHealthCheck(req, res) {
  const startTime = Date.now()

  const health = {
    status: 'checking',
    timestamp: new Date().toISOString(),
    uptime_seconds: Math.floor(process.uptime()),
    checks: {
      api: { status: 'ok', latency_ms: 0 },
      groq: { status: 'checking', latency_ms: null, error: null },
    },
    all_healthy: false,
  }

  // Check 1: Groq API
  try {
    const groqStart = Date.now()
    const groqApiKey = req.app.locals.groqApiKey
    const groqModel = req.app.locals.groqModel

    if (!groqApiKey) {
      throw new Error('GROQ_API_KEY not configured')
    }

    const groqClient = new Groq({ apiKey: groqApiKey })

    // Make a lightweight call to verify API access
    await groqClient.models.list()

    const groqLatency = Date.now() - groqStart
    health.checks.groq = {
      status: 'ok',
      latency_ms: groqLatency,
      model: groqModel,
    }

    logInfo('Groq health check passed', { latency_ms: groqLatency })
  } catch (error) {
    health.checks.groq = {
      status: 'down',
      latency_ms: Date.now() - startTime,
      error: error?.message || 'Unknown error',
    }

    logError('Groq health check failed', error, { check: 'groq' })
  }

  const databaseEnabled = Boolean(req.app.locals.databaseEnabled)
  if (databaseEnabled) {
    try {
      const dbHealth = await databaseHealthCheck()
      health.checks.database = dbHealth
      logInfo('Database health check passed', { latency_ms: dbHealth.latency_ms })
    } catch (error) {
      health.checks.database = {
        status: 'down',
        error: error?.message || 'Unknown error',
      }
      logError('Database health check failed', error, { check: 'database' })
    }
  } else {
    health.checks.database = {
      status: 'disabled',
      note: 'Database persistence is disabled by configuration',
    }
  }

  // Check 3: Redis (placeholder for Phase 9)
  // Uncomment when caching is added in Phase 9
  health.checks.redis = {
    status: 'not_configured',
    note: 'Redis connection will be added in Phase 9',
  }

  // Determine overall health
  health.all_healthy =
    health.checks.api.status === 'ok' &&
    health.checks.groq.status === 'ok' &&
    (health.checks.database.status === 'ok' || health.checks.database.status === 'disabled')

  health.status = health.all_healthy ? 'healthy' : 'degraded'

  // Return appropriate status code
  const statusCode = health.all_healthy ? 200 : 503

  logInfo('Deep health check complete', {
    all_healthy: health.all_healthy,
    duration_ms: Date.now() - startTime,
  })

  res.status(statusCode).json(health)
}

/**
 * Simple health check endpoint (for load balancers)
 * Returns immediately; doesn't check dependencies
 */
function simpleHealthCheck(_req, res) {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  })
}

module.exports = {
  deepHealthCheck,
  simpleHealthCheck,
}
