const client = require('prom-client')

/**
 * Prometheus metrics for observability
 * All metrics are collected and exposed via /metrics endpoint
 */

// Default metrics (CPU, memory, GC)
client.collectDefaultMetrics()

// ============ REQUEST METRICS ============

const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency in seconds',
  buckets: [0.1, 0.5, 1, 2, 5],
  labelNames: ['method', 'route', 'status_code'],
})

const httpRequestTotal = new client.Counter({
  name: 'http_request_total',
  help: 'Total HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
})

const httpRequestErrors = new client.Counter({
  name: 'http_request_errors_total',
  help: 'Total HTTP errors by status code',
  labelNames: ['status_code', 'error_type'],
})

// ============ BUSINESS METRICS ============

const interviewRequestsTotal = new client.Counter({
  name: 'interview_requests_total',
  help: 'Total interview requests started',
  labelNames: ['status'],
})

const interviewDuration = new client.Histogram({
  name: 'interview_duration_seconds',
  help: 'Interview generation latency',
  buckets: [0.1, 0.5, 1, 2, 5],
  labelNames: ['status'],
})

const evaluationRequestsTotal = new client.Counter({
  name: 'evaluation_requests_total',
  help: 'Total evaluation requests',
  labelNames: ['status'],
})

const evaluationDuration = new client.Histogram({
  name: 'evaluation_duration_seconds',
  help: 'Evaluation generation latency',
  buckets: [0.5, 1, 2, 3, 5, 10],
  labelNames: ['status'],
})

// ============ EXTERNAL SERVICE METRICS ============

const groqApiLatency = new client.Histogram({
  name: 'groq_api_latency_seconds',
  help: 'Groq API call latency',
  buckets: [0.1, 0.5, 1, 2, 5, 10],
  labelNames: ['endpoint', 'status'],
})

const groqApiErrors = new client.Counter({
  name: 'groq_api_errors_total',
  help: 'Total Groq API errors',
  labelNames: ['error_code', 'error_type'],
})

const groqApiCallsTotal = new client.Counter({
  name: 'groq_api_calls_total',
  help: 'Total Groq API calls',
  labelNames: ['endpoint', 'status'],
})

// ============ VALIDATION/INPUT METRICS ============

const validationErrors = new client.Counter({
  name: 'validation_errors_total',
  help: 'Total validation errors',
  labelNames: ['field', 'error_type'],
})

const rateLimitHits = new client.Counter({
  name: 'rate_limit_hits_total',
  help: 'Total rate limit hits',
  labelNames: ['endpoint', 'ip_range'],
})

// ============ EXPORT UTILITIES ============

/**
 * Record HTTP request metrics
 */
function recordHttpRequest(method, route, statusCode, durationSeconds) {
  httpRequestDuration.labels(method, route, statusCode).observe(durationSeconds)
  httpRequestTotal.labels(method, route, statusCode).inc()

  if (statusCode >= 400) {
    const errorType = statusCode >= 500 ? 'server_error' : 'client_error'
    httpRequestErrors.labels(statusCode, errorType).inc()
  }
}

/**
 * Record interview request
 */
function recordInterviewRequest(status = 'success') {
  interviewRequestsTotal.labels(status).inc()
}

/**
 * Record interview latency
 */
function recordInterviewDuration(durationSeconds, status = 'success') {
  interviewDuration.labels(status).observe(durationSeconds)
}

/**
 * Record evaluation request
 */
function recordEvaluationRequest(status = 'success') {
  evaluationRequestsTotal.labels(status).inc()
}

/**
 * Record evaluation latency
 */
function recordEvaluationDuration(durationSeconds, status = 'success') {
  evaluationDuration.labels(status).observe(durationSeconds)
}

/**
 * Record Groq API call
 */
function recordGroqApiCall(endpoint, statusCode, durationSeconds) {
  const status = statusCode >= 400 ? 'error' : 'success'
  groqApiLatency.labels(endpoint, status).observe(durationSeconds)
  groqApiCallsTotal.labels(endpoint, status).inc()
}

/**
 * Record Groq API error
 */
function recordGroqApiError(errorCode, errorType = 'unknown') {
  groqApiErrors.labels(errorCode, errorType).inc()
}

/**
 * Record validation error
 */
function recordValidationError(field, errorType = 'invalid_format') {
  validationErrors.labels(field, errorType).inc()
}

/**
 * Record rate limit hit
 */
function recordRateLimitHit(endpoint, ipRange = 'unknown') {
  rateLimitHits.labels(endpoint, ipRange).inc()
}

/**
 * Get all metrics as Prometheus format string
 */
async function getMetrics() {
  return await client.register.metrics()
}

/**
 * Get content type for Prometheus metrics response
 */
function getMetricsContentType() {
  return client.register.contentType
}

module.exports = {
  // Metrics objects (for direct access if needed)
  httpRequestDuration,
  httpRequestTotal,
  httpRequestErrors,
  interviewRequestsTotal,
  interviewDuration,
  evaluationRequestsTotal,
  evaluationDuration,
  groqApiLatency,
  groqApiErrors,
  groqApiCallsTotal,
  validationErrors,
  rateLimitHits,

  // Recording functions
  recordHttpRequest,
  recordInterviewRequest,
  recordInterviewDuration,
  recordEvaluationRequest,
  recordEvaluationDuration,
  recordGroqApiCall,
  recordGroqApiError,
  recordValidationError,
  recordRateLimitHit,

  // Export functions
  getMetrics,
  getMetricsContentType,
}
