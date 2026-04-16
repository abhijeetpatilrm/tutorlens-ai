const Groq = require('groq-sdk')
const { logDebug, logError } = require('../utils/logger')
const { recordEvaluationRequest, recordEvaluationDuration, recordGroqApiCall, recordGroqApiError } = require('../utils/metrics')

const SYSTEM_INSTRUCTION = `You are a senior tutor interviewer and evaluation expert with years of experience hiring and assessing teaching professionals.
Evaluate the candidate with realism, rigor, and evidence.
Return ONLY valid JSON and no additional text.`

const EVALUATION_PROMPT = `You are evaluating a tutor candidate for shortlist decisioning based on a voice interview conversation.

The goal is NOT to be lenient. Provide an accurate, realistic, evidence-based shortlist assessment.

Analyze the candidate on these shortlist dimensions:
1. clarity
2. patience
3. warmth
4. teaching_ability

Important analysis rules:
- Analyze EACH user response individually before forming the final judgment.
- Be critical and realistic. Do not inflate scores.
- Focus on actual teaching behavior, not generic personality praise.
- Evidence must quote or closely paraphrase actual candidate responses.
- Signals must describe teaching behavior.
- For each dimension, include one or more evidence items tied to candidate language.
- Use a weighted hiring lens: clarity 30%, teaching ability 30%, patience 20%, warmth 20%.

Candidate responses only:
{{ONLY_USER_RESPONSES}}

Return STRICT JSON only with exactly these keys:
{
  "clarity": number,
  "patience": number,
  "warmth": number,
  "teaching_ability": number,
  "overall_score": number,
  "summary": string,
  "strengths": string[],
  "improvements": string[],
  "evidence": string[],
  "signals": string[],
  "decision": "strongly_recommend" | "recommend" | "consider" | "reject",
  "confidence": number
}

Scoring rules:
- 1 = Poor
- 2 = Weak
- 3 = Average
- 4 = Good
- 5 = Excellent

Decision logic:
- If overall_score is 4.5 or above and no trait is below 4, return "strongly_recommend"
- If overall_score is 3.8 or above and all critical traits are at least 3, return "recommend"
- If overall_score is 3.0 or above but evidence is mixed, return "consider"
- If overall_score is below 3.0 or any critical red flags appear, return "reject"

Confidence should reflect how consistent and evidence-backed the evaluation is, from 0 to 100.

No markdown.
No code fences.
No explanations outside JSON.
`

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

function extractOnlyUserResponses(conversation) {
  return conversation
    .filter((message) => message?.role === 'user' && typeof message.content === 'string' && message.content.trim().length > 0)
    .map((message) => escapeForPrompt(message.content.trim())) // Escape for injection safety
    .join('\n')
}

function parseJsonPayload(rawContent) {
  try {
    return JSON.parse(rawContent)
  } catch {
    const firstBrace = rawContent.indexOf('{')
    const lastBrace = rawContent.lastIndexOf('}')

    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      return null
    }

    const extracted = rawContent.slice(firstBrace, lastBrace + 1)

    try {
      return JSON.parse(extracted)
    } catch {
      return null
    }
  }
}

function sanitizeStringArray(value, fieldName) {
  if (!Array.isArray(value)) {
    throwValidationError(`${fieldName} must be an array of strings.`)
  }

  const normalized = value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)

  return normalized
}

function sanitizeSignalArray(value) {
  if (!Array.isArray(value)) {
    throwValidationError('signals must be an array of strings.')
  }

  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
}

function sanitizeRedFlagArray(value) {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
}

function normalizeScore(value, fieldName) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throwValidationError(`${fieldName} must be a number between 1 and 5.`)
  }

  const rounded = Math.round(value)

  if (rounded < 1 || rounded > 5) {
    throwValidationError(`${fieldName} must be between 1 and 5.`)
  }

  return rounded
}

function throwValidationError(message) {
  const error = new Error(message)
  error.statusCode = 502
  error.expose = true
  throw error
}

function validateEvaluationPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throwValidationError('Evaluation response is not a valid JSON object.')
  }

  const summary = typeof payload.summary === 'string' ? payload.summary.trim() : ''
  if (!summary) {
    throwValidationError('summary must be a non-empty string.')
  }

  const overallScore = (() => {
    if (typeof payload.overall_score !== 'number' || !Number.isFinite(payload.overall_score)) {
      throwValidationError('overall_score must be a number between 1 and 5.')
    }

    const rounded = Math.round(payload.overall_score * 10) / 10

    if (rounded < 1 || rounded > 5) {
      throwValidationError('overall_score must be between 1 and 5.')
    }

    return rounded
  })()

  return {
    clarity: normalizeScore(payload.clarity, 'clarity'),
    patience: normalizeScore(payload.patience, 'patience'),
    warmth: normalizeScore(payload.warmth, 'warmth'),
    teaching_ability: normalizeScore(payload.teaching_ability, 'teaching_ability'),
    overall_score: overallScore,
    summary,
    strengths: sanitizeStringArray(payload.strengths, 'strengths'),
    improvements: sanitizeStringArray(payload.improvements, 'improvements'),
    evidence: sanitizeStringArray(payload.evidence, 'evidence'),
    signals: sanitizeSignalArray(payload.signals),
    decision:
      payload.decision === 'strongly_recommend' ||
      payload.decision === 'recommend' ||
      payload.decision === 'consider' ||
      payload.decision === 'reject'
        ? payload.decision
        : (() => {
            throwValidationError('decision must be one of strongly_recommend, recommend, consider, reject.')
          })(),
    confidence: (() => {
      if (typeof payload.confidence !== 'number' || !Number.isFinite(payload.confidence)) {
        throwValidationError('confidence must be a number between 0 and 100.')
      }

      const rounded = Math.round(payload.confidence)

      if (rounded < 0 || rounded > 100) {
        throwValidationError('confidence must be between 0 and 100.')
      }

      return rounded
    })(),
  }
}

function mapGroqError(error) {
  if (typeof error?.status !== 'number') {
    return null
  }

  if (error.status === 400 || error.status === 404) {
    const configurationError = new Error('Groq model is unavailable for this API key or request.')
    configurationError.statusCode = 502
    configurationError.expose = true
    return configurationError
  }

  if (error.status === 401 || error.status === 403) {
    const authError = new Error('Groq authentication failed. Verify GROQ_API_KEY.')
    authError.statusCode = 502
    authError.expose = true
    return authError
  }

  if (error.status === 429) {
    const rateLimitError = new Error('Groq rate limit reached. Please retry shortly.')
    rateLimitError.statusCode = 429
    rateLimitError.expose = true
    return rateLimitError
  }

  if (error.status >= 500) {
    const upstreamError = new Error('Groq service is temporarily unavailable.')
    upstreamError.statusCode = 503
    upstreamError.expose = true
    return upstreamError
  }

  return null
}

function computeWeightedOverallScore({ clarity, patience, warmth, teaching_ability }) {
  const rawScore = clarity * 0.3 + teaching_ability * 0.3 + patience * 0.2 + warmth * 0.2
  return Math.round(rawScore * 10) / 10
}

function normalizeText(value) {
  return typeof value === 'string' ? value.toLowerCase() : ''
}

function collectTextBlob({ summary, evidence, signals, strengths, improvements, onlyUserResponses }) {
  return [summary, ...(evidence || []), ...(signals || []), ...(strengths || []), ...(improvements || []), onlyUserResponses]
    .map(normalizeText)
    .join(' \n ')
}

function detectKnockoutFlags({ summary, evidence, signals, strengths, improvements, onlyUserResponses }) {
  const blob = collectTextBlob({ summary, evidence, signals, strengths, improvements, onlyUserResponses })
  const redFlags = []

  const patterns = [
    { label: 'dismissive_or_rude', patterns: [/\bdismissive\b/i, /\brude\b/i, /\bhostile\b/i, /\bcondescending\b/i] },
    { label: 'impatient_or_unprofessional', patterns: [/\bimpatient\b/i, /\bshort[- ]tempered\b/i, /\bunprofessional\b/i, /\babrasive\b/i] },
    { label: 'weak_communication', patterns: [/\bvague\b/i, /\bunclear\b/i, /\bconfusing\b/i, /\brambl/i, /\boff[- ]topic\b/i] },
    { label: 'weak_teaching_skill', patterns: [/\bno structure\b/i, /\bno example\b/i, /\bdoes not explain\b/i, /\bcannot explain\b/i, /\bpoor pedagogy\b/i] },
    { label: 'student_centeredness_gap', patterns: [/\bignores student\b/i, /\bdoesn't listen\b/i, /\bdoes not listen\b/i, /\bno empathy\b/i] },
  ]

  for (const rule of patterns) {
    if (rule.patterns.some((pattern) => pattern.test(blob))) {
      redFlags.push(rule.label)
    }
  }

  const isKnockout = redFlags.length > 0

  return {
    red_flags: redFlags,
    knockout: isKnockout,
  }
}

function determineShortlistDecision(scores, knockout) {
  if (knockout.knockout) {
    return 'reject'
  }

  const overall = scores.overall_score
  const minTrait = Math.min(scores.clarity, scores.patience, scores.warmth, scores.teaching_ability)

  if (overall >= 4.5 && minTrait >= 4) {
    return 'strongly_recommend'
  }

  if (overall >= 3.8 && minTrait >= 3) {
    return 'recommend'
  }

  if (overall >= 3.0) {
    return 'consider'
  }

  return 'reject'
}

async function generateEvaluation({ conversation, apiKey, model, sessionId = 'unknown' }) {
  const client = new Groq({ apiKey })

  logDebug('Starting evaluation generation', { sessionId, messageCount: conversation.length })

  const mappedConversation = mapConversationToMessages(conversation)
  const onlyUserResponses = extractOnlyUserResponses(conversation)
  const evaluationPrompt = EVALUATION_PROMPT.replace(
    '{{ONLY_USER_RESPONSES}}',
    onlyUserResponses || 'No candidate responses were provided.'
  )

  const messages = [
    { role: 'system', content: SYSTEM_INSTRUCTION },
    ...mappedConversation,
    { role: 'user', content: evaluationPrompt },
  ]

  try {
    logDebug('Calling Groq API for evaluation', { sessionId, model })
    recordEvaluationRequest('started')
    
    const groqStart = Date.now()
    const completion = await client.chat.completions.create({
      model,
      messages,
      temperature: 0.1,
      max_tokens: 900,
    })
    const groqDuration = (Date.now() - groqStart) / 1000
    
    recordGroqApiCall('chat.completions', 200, groqDuration)
    recordEvaluationDuration(groqDuration, 'success')

    const rawContent = completion?.choices?.[0]?.message?.content?.trim()

    if (!rawContent) {
      recordEvaluationRequest('failed')
      throwValidationError('Groq returned an empty evaluation response.')
    }

    const parsed = parseJsonPayload(rawContent)

    if (!parsed) {
      recordEvaluationRequest('failed')
      throwValidationError('Evaluation response is not valid JSON.')
    }

    logDebug('Evaluation parsing successful', { sessionId, latency_ms: Math.round(groqDuration * 1000) })
    recordEvaluationRequest('success')
    const validated = validateEvaluationPayload(parsed)
    const overallScore = computeWeightedOverallScore(validated)
    const knockout = detectKnockoutFlags({
      summary: validated.summary,
      evidence: validated.evidence,
      signals: validated.signals,
      strengths: validated.strengths,
      improvements: validated.improvements,
      onlyUserResponses,
    })
    const decision = determineShortlistDecision({ ...validated, overall_score: overallScore }, knockout)

    return {
      ...validated,
      overall_score: overallScore,
      clarity_score: validated.clarity,
      patience_score: validated.patience,
      warmth_score: validated.warmth,
      teaching_score: validated.teaching_ability,
      fluency: validated.teaching_ability,
      recommendation: decision,
      decision,
      red_flags: knockout.red_flags,
      knockout: knockout.knockout,
      areas_for_improvement: validated.improvements,
    }
  } catch (error) {
    recordEvaluationRequest('error')
    logError('Evaluation generation failed', error, { sessionId })
    
    if (typeof error?.status === 'number') {
      recordGroqApiError(error.status, 'groq_api_error')
    }
    
    const mappedError = mapGroqError(error)
    if (mappedError) {
      throw mappedError
    }

    throw error
  }
}

module.exports = {
  generateEvaluation,
}
