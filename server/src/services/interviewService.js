const Groq = require('groq-sdk')
const { logDebug, logError } = require('../utils/logger')
const { recordInterviewRequest, recordInterviewDuration, recordGroqApiCall, recordGroqApiError } = require('../utils/metrics')

const SYSTEM_INSTRUCTION = `You are TutorLens AI, an expert tutor interviewer.
Your role is to run a natural interview with a tutor candidate.
Evaluate through conversation only (do not provide scores yet) these traits: clarity, patience, warmth, teaching ability.
Rules:
- Keep responses concise, human, and conversational.
- Ask one focused question at a time.
- If the user's last answer is vague or generic, ask a probing follow-up question before moving on.
- If the user's last answer is specific and strong, move to the next relevant area.
- Do not generate evaluation summaries or scores.
- Stay in interviewer role.`

/**
 * HTML escape function to prevent prompt injection
 * Removes/encodes dangerous characters while preserving readability
 */
function escapeForPrompt(text) {
  if (!text || typeof text !== 'string') return ''
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;')
}

function mapConversationToMessages(conversation) {
  return conversation
    .filter((message) => typeof message.content === 'string' && message.content.trim().length > 0)
    .map((message) => ({
      role: message.role === 'ai' ? 'assistant' : 'user',
      content: escapeForPrompt(message.content.trim()), // Escape for injection safety
    }))
}

async function generateInterviewReply({ conversation, apiKey, model, sessionId = 'unknown' }) {
  const client = new Groq({ apiKey })

  logDebug('Starting interview reply generation', { sessionId, messageCount: conversation.length })

  const mappedConversation = mapConversationToMessages(conversation)

  const messages = [
    { role: 'system', content: SYSTEM_INSTRUCTION },
    ...mappedConversation,
    {
      role: 'user',
      content:
        'Continue the tutor interview naturally. Ask the single best next question or concise follow-up based on the latest candidate response.',
    },
  ]

  try {
    logDebug('Calling Groq API for interview', { sessionId, model })
    recordInterviewRequest('started')
    
    const groqStart = Date.now()
    const completion = await client.chat.completions.create({
      model,
      messages,
      temperature: 0.6,
      max_tokens: 220,
    })
    const groqDuration = (Date.now() - groqStart) / 1000
    
    recordGroqApiCall('chat.completions', 200, groqDuration)
    recordInterviewDuration(groqDuration, 'success')

    const reply = completion?.choices?.[0]?.message?.content?.trim()

    if (!reply) {
      const emptyResponseError = new Error('Groq returned an empty response.')
      emptyResponseError.statusCode = 502
      emptyResponseError.expose = true
      recordInterviewRequest('failed')
      throw emptyResponseError
    }

    logDebug('Interview reply generated successfully', { sessionId, latency_ms: Math.round(groqDuration * 1000) })
    recordInterviewRequest('success')
    return reply
  } catch (error) {
    recordInterviewRequest('error')
    logError('Interview generation failed', error, { sessionId })

    if (typeof error?.status === 'number') {
      recordGroqApiError(error.status, 'groq_api_error')
      
      if (error.status === 400 || error.status === 404) {
        const configurationError = new Error('Groq model is unavailable for this API key or request.')
        configurationError.statusCode = 502
        configurationError.expose = true
        throw configurationError
      }

      if (error.status === 401 || error.status === 403) {
        const authError = new Error('Groq authentication failed. Verify GROQ_API_KEY.')
        authError.statusCode = 502
        authError.expose = true
        throw authError
      }

      if (error.status === 429) {
        const rateLimitError = new Error('Groq rate limit reached. Please retry shortly.')
        rateLimitError.statusCode = 429
        rateLimitError.expose = true
        throw rateLimitError
      }

      if (error.status >= 500) {
        const upstreamError = new Error('Groq service is temporarily unavailable.')
        upstreamError.statusCode = 503
        upstreamError.expose = true
        throw upstreamError
      }
    }

    throw error
  }
}

module.exports = {
  generateInterviewReply,
}
