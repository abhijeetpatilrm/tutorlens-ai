const express = require('express')
const { generateInterviewReply } = require('../services/interviewService')
const { validateConversation, validateSessionId } = require('../utils/conversationValidation')
const { logInfo, logError } = require('../utils/logger')
const { createSession, getSession, addConversationMessage } = require('../utils/database')

const router = express.Router()

/**
 * POST /api/interview
 * Generate next interview question/response
 * 
 * Flow:
 * 1. Validate inputs
 * 2. Ensure session exists in database
 * 3. Save user message to database
 * 4. Generate AI response
 * 5. Save AI response to database
 * 6. Return response
 */
router.post('/interview', async (req, res, next) => {
  try {
    const { sessionId, conversation } = req.body

    const sessionValidationError = validateSessionId(sessionId)
    if (sessionValidationError) {
      logInfo('Invalid session ID', { sessionId, error: sessionValidationError })
      return res.status(400).json({ error: sessionValidationError })
    }

    const validationError = validateConversation(conversation)
    if (validationError) {
      logInfo('Invalid conversation format', { sessionId, error: validationError })
      return res.status(400).json({
        error: validationError,
      })
    }

    logInfo('Interview request received', { sessionId, messageCount: conversation.length })

    const databaseEnabled = Boolean(req.app.locals.databaseEnabled)
    if (databaseEnabled) {
      // Ensure session exists in database
      let session = await getSession(sessionId)
      if (!session) {
        const clientIp = req.ip || req.connection.remoteAddress || 'unknown'
        session = await createSession(sessionId, clientIp)
        logInfo('New session created in database', { sessionId, id: session.id })
      }

      // Save any new messages from this request to database
      // (client may resend the entire conversation, so we only save new ones)
      const existingMessageCount = session.conversationMessages?.length || 0
      if (conversation.length > existingMessageCount) {
        for (let i = existingMessageCount; i < conversation.length; i++) {
          const msg = conversation[i]
          await addConversationMessage(sessionId, msg.role, msg.content)
        }
      }
    }

    const reply = await generateInterviewReply({
      conversation,
      apiKey: req.app.locals.groqApiKey,
      model: req.app.locals.groqModel,
      sessionId, // pass for logging
    })

    // Save AI response to database
    if (databaseEnabled) {
      await addConversationMessage(sessionId, 'ai', reply)
    }

    logInfo('Interview reply generated successfully', { sessionId })
    return res.status(200).json({ reply })
  } catch (error) {
    logError('Interview generation failed', error, { sessionId: req?.body?.sessionId })
    return next(error)
  }
})

module.exports = router
