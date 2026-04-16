const express = require('express')
const { generateEvaluation } = require('../services/evaluationService')
const { validateConversation, validateSessionId } = require('../utils/conversationValidation')
const { evaluationLimiter } = require('../middleware/rateLimiter')
const { logInfo, logError } = require('../utils/logger')
const { createSession, getSession, addConversationMessage, saveEvaluation } = require('../utils/database')
const { sendEvaluationFallback } = require('../utils/fallbackWebhook')

const router = express.Router()

function shouldIncludeSummaryInWebhook() {
  return String(process.env.EVALUATION_WEBHOOK_INCLUDE_SUMMARY || 'false').toLowerCase() === 'true'
}

function buildWebhookEvaluationPayload(evaluation) {
  const includeSummary = shouldIncludeSummaryInWebhook()
  const payload = {
    recommendation: evaluation?.recommendation ?? evaluation?.decision ?? null,
    overallScore: evaluation?.overall_score ?? evaluation?.overallScore ?? null,
    clarityScore: evaluation?.clarity_score ?? evaluation?.clarity ?? null,
    patienceScore: evaluation?.patience_score ?? evaluation?.patience ?? null,
    warmthScore: evaluation?.warmth_score ?? evaluation?.warmth ?? null,
    teachingScore: evaluation?.teaching_score ?? evaluation?.teaching_ability ?? null,
    strengths: Array.isArray(evaluation?.strengths) ? evaluation.strengths : [],
    improvements: Array.isArray(evaluation?.areas_for_improvement)
      ? evaluation.areas_for_improvement
      : Array.isArray(evaluation?.improvements)
        ? evaluation.improvements
        : [],
  }

  if (includeSummary) {
    payload.summary = evaluation?.summary || ''
  }

  return payload
}

/**
 * POST /api/evaluate
 * Generate final evaluation for a tutor candidate
 * 
 * Flow:
 * 1. Validate inputs
 * 2. Ensure session exists
 * 3. Save any new messages to database
 * 4. Generate evaluation from Groq
 * 5. Parse and save evaluation to database
 * 6. Return evaluation
 */
router.post('/evaluate', evaluationLimiter, async (req, res, next) => {
  try {
    const { sessionId, conversation } = req.body

    const sessionValidationError = validateSessionId(sessionId)
    if (sessionValidationError) {
      logInfo('Invalid session ID in evaluation', { sessionId, error: sessionValidationError })
      return res.status(400).json({ error: sessionValidationError })
    }

    const validationError = validateConversation(conversation)
    if (validationError) {
      logInfo('Invalid conversation in evaluation', { sessionId, error: validationError })
      return res.status(400).json({ error: validationError })
    }

    logInfo('Evaluation request received', { sessionId, messageCount: conversation.length })

    const databaseEnabled = Boolean(req.app.locals.databaseEnabled)
    if (databaseEnabled) {
      // Ensure session exists in database
      let session = await getSession(sessionId)
      if (!session) {
        const clientIp = req.ip || req.connection.remoteAddress || 'unknown'
        session = await createSession(sessionId, clientIp)
        logInfo('New session created for evaluation', { sessionId, id: session.id })
      }

      // Save any new messages to database (in case evaluation is first request)
      const existingMessageCount = session.conversationMessages?.length || 0
      if (conversation.length > existingMessageCount) {
        for (let i = existingMessageCount; i < conversation.length; i++) {
          const msg = conversation[i]
          await addConversationMessage(sessionId, msg.role, msg.content)
        }
      }
    }

    const evaluation = await generateEvaluation({
      conversation,
      apiKey: req.app.locals.groqApiKey,
      model: req.app.locals.groqModel,
      sessionId, // pass for logging
    })

    let savedEvaluation = null
    if (databaseEnabled) {
      // Save evaluation to database
      savedEvaluation = await saveEvaluation(sessionId, evaluation)
    }

    await sendEvaluationFallback({
      event: 'evaluation.generated',
      timestamp: new Date().toISOString(),
      sessionId,
      databaseEnabled,
      conversationLength: conversation.length,
      evaluation: buildWebhookEvaluationPayload(evaluation),
    })

    logInfo('Evaluation generated successfully', {
      sessionId,
      recommendation: savedEvaluation?.recommendation || evaluation?.recommendation,
      persisted: databaseEnabled,
    })
    return res.status(200).json(evaluation)
  } catch (error) {
    logError('Evaluation generation failed', error, { sessionId: req?.body?.sessionId })
    return next(error)
  }
})

module.exports = router
