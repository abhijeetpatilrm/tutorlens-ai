import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'
import SectionContainer from '../components/SectionContainer'
import TypingAnimation from '../components/TypingAnimation'
import useSpeechRecognition from '../hooks/useSpeechRecognition'
import {
  ensureInterviewSession,
  incrementInterviewResponses,
  markSessionEnded,
  markSessionStarted,
} from '../utils/interviewSession'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'
const INTERVIEW_API_URL = `${API_BASE_URL}/api/interview`
const EVALUATE_API_URL = `${API_BASE_URL}/api/evaluate`

async function readApiResponse(response) {
  const contentType = response.headers.get('content-type') || ''

  if (contentType.includes('application/json')) {
    return response.json()
  }

  const text = await response.text()

  try {
    return JSON.parse(text)
  } catch {
    return { error: text || `Unexpected non-JSON response (${response.status})` }
  }
}

function InterviewPage() {
  const navigate = useNavigate()
  const {
    clearTranscript,
    error,
    interimTranscript,
    isRecording,
    isSupported,
    startRecording,
    stopRecording,
    transcriptMessages,
  } = useSpeechRecognition()

  const [conversation, setConversation] = useState([])
  const [isAwaitingAI, setIsAwaitingAI] = useState(false)
  const [apiError, setApiError] = useState('')
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [evaluationError, setEvaluationError] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [typingMessage, setTypingMessage] = useState('')
  const [userAnswerFeedback, setUserAnswerFeedback] = useState('')
  const [micStatus, setMicStatus] = useState('idle')

  const fallbackQuestion = useMemo(
    () => 'How do you adapt your teaching style when a student is anxious and struggling to explain what they do not understand?',
    [],
  )

  const aiQuestionCount = useMemo(() => {
    return conversation.filter((msg) => msg.role === 'ai').length
  }, [conversation])

  const estimatedTotalQuestions = 4
  const progressPercentage = Math.min((aiQuestionCount / estimatedTotalQuestions) * 100, 100)

  const latestAiQuestion = useMemo(() => {
    for (let index = conversation.length - 1; index >= 0; index -= 1) {
      if (conversation[index].role === 'ai') {
        return conversation[index].content
      }
    }
    return fallbackQuestion
  }, [conversation, fallbackQuestion])

  const handleStartRecording = useCallback(() => {
    markSessionStarted()
    startRecording()
  }, [startRecording])

  useEffect(() => {
    markSessionStarted()
  }, [])

  const submitConversation = useCallback(async (nextConversation) => {
    const session = ensureInterviewSession()

    setIsAwaitingAI(true)
    setApiError('')
    setMicStatus('processing')

    try {
      const response = await fetch(INTERVIEW_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sessionId: session.sessionId, conversation: nextConversation }),
      })

      const payload = await readApiResponse(response)

      if (!response.ok) {
        throw new Error(payload?.error || 'Failed to get AI response.')
      }

      const aiReply = payload?.reply?.trim()

      if (!aiReply) {
        throw new Error('AI returned an empty reply.')
      }

      setIsTyping(true)
      setTypingMessage(aiReply)
      await new Promise((resolve) => setTimeout(resolve, 1200))

      setConversation((current) => [...current, { role: 'ai', content: aiReply }])
      setIsTyping(false)
      setTypingMessage('')
      setMicStatus('idle')
    } catch (error) {
      setMicStatus('error')
      if (error instanceof TypeError) {
        setApiError('Failed to fetch. Ensure backend is running and reachable at http://localhost:4000.')
      } else {
        setApiError(error.message || 'Could not connect to interview API.')
      }
    } finally {
      setIsAwaitingAI(false)
    }
  }, [])

  const handleStopRecording = useCallback(async () => {
    stopRecording()
    setMicStatus('processing')

    const transcript = [...transcriptMessages, interimTranscript].join(' ').replace(/\s+/g, ' ').trim()

    if (!transcript) {
      setMicStatus('error')
      setUserAnswerFeedback('We didn\'t catch any speech. Could you try again in a quieter environment?')
      setApiError('We didn\'t catch any speech. Could you try again in a quieter environment?')
      setTimeout(() => setUserAnswerFeedback(''), 5000)
      return
    }

    if (transcript.split(' ').length < 3) {
      setUserAnswerFeedback('That\'s a start! Could you elaborate a bit more on your response?')
      setTimeout(() => setUserAnswerFeedback(''), 4000)
    }

    incrementInterviewResponses()

    const userMessage = { role: 'user', content: transcript }

    setConversation((current) => [...current, userMessage])
    clearTranscript()
    setMicStatus('idle')

    const nextConversation = [...conversation, userMessage]
    await submitConversation(nextConversation)
  }, [clearTranscript, conversation, interimTranscript, stopRecording, submitConversation, transcriptMessages])

  const handleEndInterview = useCallback(async () => {
    if (conversation.length === 0) {
      setEvaluationError('No interview data to evaluate. Please complete at least one exchange.')
      return
    }

    const session = markSessionEnded()

    setIsEvaluating(true)
    setEvaluationError('')

    try {
      const response = await fetch(EVALUATE_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sessionId: session.sessionId, conversation }),
      })

      const payload = await readApiResponse(response)

      if (!response.ok) {
        throw new Error(payload?.error || 'Failed to evaluate interview.')
      }

      if (!payload.clarity || !payload.patience || !payload.warmth || (!payload.teaching_ability && !payload.fluency)) {
        throw new Error('Invalid evaluation response format.')
      }

      navigate('/results', {
        state: {
          evaluation: payload,
          conversation,
          completedAt: session.endTime || new Date().toISOString(),
          session,
        },
      })
    } catch (error) {
      if (error instanceof TypeError) {
        setEvaluationError('Failed to connect to evaluation service. Ensure backend is running at port 4000.')
      } else {
        setEvaluationError(error.message || 'Could not evaluate interview.')
      }
    } finally {
      setIsEvaluating(false)
    }
  }, [conversation, navigate])

  return (
    <SectionContainer className="pb-24 pt-8 md:pb-16 md:pt-14">
      <div className="mb-8">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">Interview Progress</p>
          <p className="text-xs font-semibold text-brand-accent">
            Question {aiQuestionCount + 1} of ~{estimatedTotalQuestions}
          </p>
        </div>
        <div className="h-1.5 rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-brand-primary to-brand-accent transition-all duration-700 ease-out"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </div>

      <div className="mb-6 flex flex-col gap-3 md:mb-8 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-brand-text md:text-4xl">Live Interview Workspace</h1>
          <p className="mt-2 text-sm text-brand-muted md:text-base">
            Speak clearly and thoughtfully. {aiQuestionCount === 0 ? 'Start recording when ready.' : 'Continue with your response.'}
          </p>
          <p className="mt-1 text-xs text-brand-muted/70">Demo session — no login required</p>
        </div>
        <span
          className={`inline-flex w-fit items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-wide transition-colors ${
            isRecording
              ? 'border-brand-accent/40 bg-brand-accent/15 text-brand-accent'
              : 'border-white/15 bg-white/5 text-brand-muted'
          }`}
        >
          {isRecording && (
            <span className="h-2 w-2 rounded-full bg-brand-accent" style={{ animation: 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite' }} />
          )}
          {!isRecording && <span className="h-2 w-2 rounded-full bg-brand-muted" />}
          <span>
            {isRecording ? 'Listening…' : micStatus === 'error' ? 'Mic Error' : micStatus === 'processing' ? 'Processing…' : 'Mic Ready'}
          </span>
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-primary">Current Question</p>
            <p className="mt-3 text-base leading-7 text-brand-text md:text-lg">{latestAiQuestion}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-brand-bg/55 p-4">
            <p className="text-sm text-brand-muted">
              {isRecording
                ? '🎤 Recording your response…'
                : isAwaitingAI
                  ? '⏳ AI is analyzing your response…'
                  : '👇 Record your response and I\'ll follow up with the next question.'}
            </p>
          </div>

          {!isSupported && (
            <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">
              Speech recognition is unavailable here. Use Chrome/Edge on localhost or https.
            </p>
          )}

          {(error || apiError) && (
            <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">
              {error || apiError}
            </p>
          )}

          {evaluationError && (
            <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">
              {evaluationError}
            </p>
          )}

          {userAnswerFeedback && (
            <p className="rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-200">
              {userAnswerFeedback}
            </p>
          )}

          <div className="safe-bottom sticky bottom-2 z-20 -mx-1 rounded-2xl border border-white/10 bg-brand-bg/80 p-2 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap lg:gap-3">
            <Button className="w-full lg:w-auto" onClick={handleStartRecording} disabled={!isSupported || isRecording || isAwaitingAI}>
              Start Recording
            </Button>
            <Button className="w-full lg:w-auto" variant="secondary" onClick={handleStopRecording} disabled={!isRecording || isAwaitingAI} loading={isAwaitingAI}>
              Stop Recording
            </Button>
            <Button className="w-full lg:w-auto" variant="secondary" onClick={clearTranscript} disabled={transcriptMessages.length === 0 && !interimTranscript}>
              Clear
            </Button>
            <Button
              onClick={handleEndInterview}
              disabled={conversation.length === 0 || isAwaitingAI || isEvaluating}
              className="w-full bg-brand-accent/20 text-brand-accent hover:bg-brand-accent/30 sm:col-span-2 lg:ml-auto lg:w-auto"
            >
              {isEvaluating ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/25 border-t-white" />
                  Analyzing responses...
                </>
              ) : (
                'End Interview'
              )}
            </Button>
            </div>
          </div>
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-primary">Conversation Stream</p>
            <span className="text-xs text-brand-muted">{conversation.length} messages</span>
          </div>

          <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-1 md:max-h-96 md:pr-2">
            {conversation.length === 0 && transcriptMessages.length === 0 && !interimTranscript && !isAwaitingAI && (
              <p className="rounded-xl border border-dashed border-white/15 bg-white/5 px-4 py-10 text-center text-sm text-brand-muted">
                Start recording to begin the interview…
              </p>
            )}

            {conversation.map((message, index) => (
              <div key={`${message.role}-${index}`} className={`flex ${message.role === 'ai' ? 'justify-start' : 'justify-end'}`}>
                <p
                  className={`max-w-[85%] rounded-lg border px-4 py-3 text-sm leading-6 ${
                    message.role === 'ai'
                      ? 'border-brand-primary/30 bg-brand-primary/10 text-brand-text'
                      : 'border-brand-accent/30 bg-brand-accent/10 text-brand-text'
                  }`}
                >
                  {message.content}
                </p>
              </div>
            ))}

            {isTyping && typingMessage && (
              <div className="flex justify-start">
                <p className="max-w-[85%] rounded-lg border border-brand-primary/30 bg-brand-primary/10 px-4 py-3 text-sm leading-6 text-brand-text">
                  <TypingAnimation text={typingMessage} speed={20} />
                </p>
              </div>
            )}

            {isAwaitingAI && !isTyping && (
              <div className="flex justify-start">
                <p className="rounded-lg border border-brand-primary/30 bg-brand-primary/10 px-4 py-3 text-sm text-brand-text">
                  <span className="inline-flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-brand-primary animate-pulse" />
                    AI is thinking…
                  </span>
                </p>
              </div>
            )}

            {transcriptMessages.length > 0 && (
              <div className="flex justify-end">
                <p className="max-w-[85%] rounded-lg border border-brand-accent/30 bg-brand-accent/10 px-4 py-3 text-sm leading-6 text-brand-text">
                  {[...transcriptMessages].join(' ')}
                </p>
              </div>
            )}

            {interimTranscript && (
              <div className="flex justify-end">
                <p className="max-w-[85%] animate-pulse rounded-lg border border-brand-accent/30 bg-brand-accent/10 px-4 py-3 text-sm leading-6 text-brand-text opacity-75">
                  {interimTranscript}
                </p>
              </div>
            )}
          </div>
        </Card>
      </div>
    </SectionContainer>
  )
}

export default InterviewPage
