/**
 * Database Service
 * Handles all Prisma ORM operations, connection management, and migrations
 * 
 * Responsibilities:
 * - Initialize Prisma client with connection pooling
 * - Session management (create, retrieve, update)
 * - Conversation persistence
 * - Evaluation storage
 * - Audit logging
 * - Health checks
 */

const { logDebug, logError, logInfo } = require('./logger')

// Global Prisma instance (singleton)
let prismaInstance = null

/**
 * Get or initialize Prisma client
 * Uses connection pooling to manage database connections efficiently
 */
function getPrismaClient() {
  if (prismaInstance) {
    return prismaInstance
  }

  let PrismaClient
  try {
    ;({ PrismaClient } = require('@prisma/client'))
  } catch (error) {
    throw new Error(
      'Prisma client is not generated. Run: npx prisma generate (and ensure prisma/schema.prisma is valid).'
    )
  }

  prismaInstance = new PrismaClient({
    // Log only errors in production
    log:
      process.env.NODE_ENV === 'production'
        ? [
            {
              emit: 'event',
              level: 'error',
            },
          ]
        : [
            {
              emit: 'stdout',
              level: 'query',
            },
            {
              emit: 'stdout',
              level: 'error',
            },
          ],
  })

  return prismaInstance
}

/**
 * Initialize database connection
 * Called during server startup
 */
async function initializeDatabase() {
  try {
    const prisma = getPrismaClient()
    
    // Test connection
    await prisma.$queryRaw`SELECT 1`
    logInfo('✅ Database connected successfully')
    
    return prisma
  } catch (error) {
    logError('❌ Database connection failed', error, { stage: 'initialization' })
    throw error
  }
}

/**
 * Create a new session
 * @param {string} sessionId - Unique session identifier
 * @param {string} ipAddress - Client IP address
 * @param {object} metadata - Additional session metadata
 */
async function createSession(sessionId, ipAddress = 'unknown', metadata = {}) {
  const prisma = getPrismaClient()
  
  try {
    const session = await prisma.session.create({
      data: {
        sessionId,
        ipAddress,
        metadata: {
          ...metadata,
          createdFrom: 'api',
        },
      },
    })
    
    logDebug('Session created', { sessionId, id: session.id })
    await recordAuditLog(sessionId, 'session_created', { sessionId, ipAddress })
    
    return session
  } catch (error) {
    if (error.code === 'P2002') {
      logDebug('Session already exists', { sessionId })
      return getSession(sessionId)
    }
    throw error
  }
}

/**
 * Get session by sessionId
 * @param {string} sessionId - Session identifier
 */
async function getSession(sessionId) {
  const prisma = getPrismaClient()
  
  return prisma.session.findUnique({
    where: { sessionId },
    include: {
      conversationMessages: {
        orderBy: { sequence: 'asc' },
      },
      evaluation: true,
    },
  })
}

/**
 * Add a message to the conversation
 * @param {string} sessionId - Session identifier
 * @param {string} role - 'user' or 'ai'
 * @param {string} content - Message content
 * @param {number} latencyMs - Optional latency in milliseconds
 * @param {number} tokenCount - Optional token count for cost estimation
 */
async function addConversationMessage(sessionId, role, content, latencyMs = null, tokenCount = null) {
  const prisma = getPrismaClient()
  
  try {
    // Get current message count to determine sequence
    const messageCount = await prisma.conversationMessage.count({
      where: { sessionId },
    })
    
    const message = await prisma.conversationMessage.create({
      data: {
        sessionId,
        role,
        content,
        latencyMs,
        tokenCount,
        sequence: messageCount + 1,
      },
    })
    
    logDebug('Conversation message saved', { sessionId, sequence: message.sequence, role })
    
    return message
  } catch (error) {
    logError('Failed to save conversation message', error, { sessionId, role })
    throw error
  }
}

/**
 * Get conversation history for a session
 * @param {string} sessionId - Session identifier
 */
async function getConversationHistory(sessionId) {
  const prisma = getPrismaClient()
  
  const messages = await prisma.conversationMessage.findMany({
    where: { sessionId },
    orderBy: { sequence: 'asc' },
    select: {
      role: true,
      content: true,
      createdAt: true,
      latencyMs: true,
    },
  })
  
  return messages.map(msg => ({
    role: msg.role === 'ai' ? 'ai' : 'user',
    content: msg.content,
  }))
}

/**
 * Save evaluation results
 * @param {string} sessionId - Session identifier
 * @param {object} evaluationData - Evaluation scores and feedback
 */
async function saveEvaluation(sessionId, evaluationData) {
  const prisma = getPrismaClient()

  const clarityScore = evaluationData.clarity_score ?? evaluationData.clarity ?? 0
  const patienceScore = evaluationData.patience_score ?? evaluationData.patience ?? 0
  const warmthScore = evaluationData.warmth_score ?? evaluationData.warmth ?? 0
  const teachingScore = evaluationData.teaching_score ?? evaluationData.teaching_ability ?? 0
  const overallScore =
    evaluationData.overall_score ??
    evaluationData.overallScore ??
    ((clarityScore + patienceScore + warmthScore + teachingScore) / 4)
  const recommendation =
    evaluationData.recommendation ?? evaluationData.decision ?? 'consider'
  const strengths = evaluationData.strengths || []
  const improvements = evaluationData.areas_for_improvement || evaluationData.improvements || []
  const summary = evaluationData.summary || ''
  
  try {
    const evaluation = await prisma.evaluation.create({
      data: {
        sessionId,
        clarityScore,
        patienceScore,
        warmthScore,
        teachingScore,
        overallScore,
        recommendation,
        strengths,
        improvements,
        summary,
        evaluatorModel: process.env.GROQ_MODEL || 'unknown',
      },
    })
    
    logDebug('Evaluation saved', { sessionId, overallScore: evaluation.overallScore })
    await recordAuditLog(sessionId, 'evaluation_generated', { recommendation: evaluation.recommendation })
    
    // Update session completed timestamp
    await prisma.session.update({
      where: { sessionId },
      data: { completedAt: new Date() },
    })
    
    return evaluation
  } catch (error) {
    logError('Failed to save evaluation', error, { sessionId })
    throw error
  }
}

/**
 * Get evaluation for a session
 * @param {string} sessionId - Session identifier
 */
async function getEvaluation(sessionId) {
  const prisma = getPrismaClient()
  
  return prisma.evaluation.findUnique({
    where: { sessionId },
  })
}

/**
 * Record audit log entry
 * @param {string} sessionId - Session identifier
 * @param {string} eventType - Type of event
 * @param {object} eventData - Event-specific data
 */
async function recordAuditLog(sessionId, eventType, eventData = {}) {
  const prisma = getPrismaClient()
  
  try {
    await prisma.auditLog.create({
      data: {
        sessionId,
        eventType,
        eventData,
      },
    })
  } catch (error) {
    // Don't throw on audit log failures
    logDebug('Audit log creation skipped', { sessionId, eventType, error: error.message })
  }
}

/**
 * Health check: verify database connectivity
 */
async function healthCheck() {
  const prisma = getPrismaClient()
  const startTime = Date.now()
  
  try {
    await prisma.$queryRaw`SELECT 1`
    const latencyMs = Date.now() - startTime
    
    // Record health check
    await prisma.healthCheckLog.create({
      data: {
        status: 'success',
        databaseLatencyMs: latencyMs,
      },
    })
    
    return {
      status: 'ok',
      latency_ms: latencyMs,
      timestamp: new Date().toISOString(),
    }
  } catch (error) {
    const latencyMs = Date.now() - startTime
    
    await prisma.healthCheckLog.create({
      data: {
        status: 'failure',
        databaseLatencyMs: latencyMs,
        errorMessage: error.message,
      },
    })
    
    return {
      status: 'down',
      error: error.message,
      latency_ms: latencyMs,
      timestamp: new Date().toISOString(),
    }
  }
}

/**
 * Disconnect Prisma client
 * Called during server shutdown
 */
async function disconnectDatabase() {
  if (prismaInstance) {
    await prismaInstance.$disconnect()
    logInfo('Database disconnected')
  }
}

/**
 * Get system metrics for monitoring
 * Returns aggregated usage data for the past hour
 */
async function getSystemMetrics() {
  const prisma = getPrismaClient()
  
  try {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000)
    
    // Get active sessions
    const activeSessions = await prisma.session.count({
      where: {
        completedAt: null,
        createdAt: { gte: oneHourAgo },
      },
    })
    
    // Get recent evaluations
    const recentEvaluations = await prisma.evaluation.findMany({
      where: {
        evaluatedAt: { gte: oneHourAgo },
      },
      select: {
        overallScore: true,
      },
    })
    
    // Get average interview duration
    const messages = await prisma.conversationMessage.findMany({
      where: {
        createdAt: { gte: oneHourAgo },
      },
      select: {
        latencyMs: true,
      },
    })
    
    const avgLatency = messages.length > 0
      ? messages.reduce((sum, m) => sum + (m.latencyMs || 0), 0) / messages.length
      : 0
    
    return {
      active_sessions: activeSessions,
      recent_evaluations_count: recentEvaluations.length,
      average_api_latency_ms: Math.round(avgLatency),
      timestamp: new Date().toISOString(),
    }
  } catch (error) {
    logError('Failed to get system metrics', error)
    return {
      status: 'error',
      error: error.message,
    }
  }
}

/**
 * List shortlist evaluations for admin dashboard
 * Supports lightweight filtering and sorting for recruiter review.
 */
async function listShortlistEvaluations({
  limit = 50,
  decision,
  minScore,
  search,
  sortBy = 'latest',
} = {}) {
  const prisma = getPrismaClient()
  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200)
  const normalizedSearch = typeof search === 'string' ? search.trim() : ''
  const normalizedDecision = typeof decision === 'string' ? decision.trim() : ''
  const normalizedMinScore = Number.isFinite(Number(minScore)) ? Number(minScore) : null

  const where = {}

  if (normalizedDecision) {
    where.recommendation = normalizedDecision
  }

  if (normalizedMinScore !== null) {
    where.overallScore = { gte: normalizedMinScore }
  }

  if (normalizedSearch) {
    where.OR = [
      { sessionId: { contains: normalizedSearch, mode: 'insensitive' } },
      { summary: { contains: normalizedSearch, mode: 'insensitive' } },
      { recommendation: { contains: normalizedSearch, mode: 'insensitive' } },
    ]
  }

  const orderBy =
    sortBy === 'score'
      ? [{ overallScore: 'desc' }, { evaluatedAt: 'desc' }]
      : [{ evaluatedAt: 'desc' }, { overallScore: 'desc' }]

  const evaluations = await prisma.evaluation.findMany({
    where,
    orderBy,
    take: safeLimit,
    include: {
      session: {
        select: {
          sessionId: true,
          createdAt: true,
          completedAt: true,
          ipAddress: true,
        },
      },
    },
  })

  return evaluations.map((evaluation) => ({
    id: evaluation.id,
    sessionId: evaluation.sessionId,
    evaluatedAt: evaluation.evaluatedAt,
    recommendation: evaluation.recommendation,
    overallScore: evaluation.overallScore,
    clarityScore: evaluation.clarityScore,
    patienceScore: evaluation.patienceScore,
    warmthScore: evaluation.warmthScore,
    teachingScore: evaluation.teachingScore,
    strengths: evaluation.strengths || [],
    improvements: evaluation.improvements || [],
    summary: evaluation.summary,
    evaluatorModel: evaluation.evaluatorModel,
    session: evaluation.session,
  }))
}

/**
 * Build admin summary numbers for shortlist dashboard.
 */
async function getShortlistSummary() {
  const prisma = getPrismaClient()

  const [total, recommended, consider, reject, stronglyRecommend, averageScore] = await Promise.all([
    prisma.evaluation.count(),
    prisma.evaluation.count({ where: { recommendation: 'recommend' } }),
    prisma.evaluation.count({ where: { recommendation: 'consider' } }),
    prisma.evaluation.count({ where: { recommendation: 'reject' } }),
    prisma.evaluation.count({ where: { recommendation: 'strongly_recommend' } }),
    prisma.evaluation.aggregate({
      _avg: { overallScore: true },
    }),
  ])

  return {
    total,
    recommended,
    consider,
    reject,
    stronglyRecommend,
    averageScore: averageScore._avg.overallScore ? Number(averageScore._avg.overallScore.toFixed(2)) : 0,
  }
}

module.exports = {
  getPrismaClient,
  initializeDatabase,
  createSession,
  getSession,
  addConversationMessage,
  getConversationHistory,
  saveEvaluation,
  getEvaluation,
  recordAuditLog,
  healthCheck,
  disconnectDatabase,
  getSystemMetrics,
  listShortlistEvaluations,
  getShortlistSummary,
}
