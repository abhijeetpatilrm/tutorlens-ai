import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import Button from '../components/Button'
import Card from '../components/Card'
import SectionContainer from '../components/SectionContainer'
import {
  ensureInterviewSession,
  formatDuration,
  resetInterviewSessionProgress,
  shortenSessionId,
} from '../utils/interviewSession'

function formatDateTime(value) {
  if (!value) {
    return new Date().toLocaleString()
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    return new Date().toLocaleString()
  }

  return date.toLocaleString()
}

function getInterviewStartTime(session, completedAt) {
  return session?.startTime || completedAt || null
}

function getInterviewEndTime(session, completedAt) {
  return session?.endTime || completedAt || null
}

/**
 * Calculate confidence score (0-100) based on evaluation consistency
 * Higher consistency = higher confidence
 */
function calculateConfidenceScore(evaluation) {
  if (!evaluation) return 0

  const scores = [evaluation.clarity, evaluation.patience, evaluation.warmth, evaluation.fluency].filter(Boolean)
  if (scores.length === 0) return 0

  // Calculate variance (consistency) of scores
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length
  const variance = scores.reduce((acc, score) => acc + Math.pow(score - mean, 2), 0) / scores.length
  const stdDev = Math.sqrt(variance)

  // Convert consistency to confidence (inverted stdDev)
  // Lower variance = higher consistency = higher confidence
  const consistency = Math.max(0, 100 - stdDev * 15)
  return Math.round(consistency)
}

/**
 * Determine recommendation based on average score
 * 4.0+: Recommended for next round
 * 3.0-3.9: Needs improvement
 * <3.0: Not recommended
 */
function getRecommendation(evaluation) {
  const scores = [evaluation.clarity, evaluation.patience, evaluation.warmth, evaluation.fluency].filter(Boolean)
  const average = scores.reduce((a, b) => a + b, 0) / scores.length

  if (average >= 4.0) {
    return {
      status: 'recommended',
      label: 'Recommended for Next Round',
      color: 'from-emerald-500/20 to-emerald-400/20 border-emerald-500/30',
      textColor: 'text-emerald-300',
      icon: '✓',
    }
  } else if (average >= 3.0) {
    return {
      status: 'improvement',
      label: 'Needs Improvement',
      color: 'from-yellow-500/20 to-yellow-400/20 border-yellow-500/30',
      textColor: 'text-yellow-300',
      icon: '○',
    }
  } else {
    return {
      status: 'notRecommended',
      label: 'Not Recommended',
      color: 'from-red-500/20 to-red-400/20 border-red-500/30',
      textColor: 'text-red-300',
      icon: '✕',
    }
  }
}

/**
 * Detect key behavioral signals from evaluation
 */
function detectBehavioralSignals(evaluation) {
  if (Array.isArray(evaluation.signals) && evaluation.signals.length > 0) {
    return evaluation.signals.map((signal) => ({
      signal,
      detail: 'Detected from candidate responses during the interview.',
      icon: '▣',
    }))
  }

  const signals = []

  if (evaluation.clarity >= 4) {
    signals.push({
      signal: 'Clear Communicator',
      detail: 'Expresses ideas with high clarity and structure',
      icon: '💡',
    })
  }

  if (evaluation.patience >= 4) {
    signals.push({
      signal: 'Patient & Empathetic',
      detail: 'Demonstrates strong patience with learners',
      icon: '🤝',
    })
  }

  if (evaluation.warmth >= 4) {
    signals.push({
      signal: 'Warm Presence',
      detail: 'Creates welcoming, supportive environment',
      icon: '☀️',
    })
  }

  if (evaluation.fluency >= 4) {
    signals.push({
      signal: 'Natural Speaker',
      detail: 'Speaks fluently without excessive hesitations',
      icon: '🎤',
    })
  }

  if (evaluation.clarity >= 4 && evaluation.patience >= 4) {
    signals.push({
      signal: 'Excellent Educator',
      detail: 'High clarity + patience combination detected',
      icon: '⭐',
    })
  }

  return signals.slice(0, 3) // Return top 3 signals
}

function buildDecision(evaluation) {
  if (evaluation.decision === 'Recommended' || evaluation.decision === 'Needs Improvement') {
    if (evaluation.decision === 'Recommended') {
      return {
        status: 'recommended',
        label: 'Recommended for Next Round',
        color: 'from-emerald-500/20 to-emerald-400/20 border-emerald-500/30',
        textColor: 'text-emerald-300',
        icon: '✓',
      }
    }

    return {
      status: 'notRecommended',
      label: 'Needs Improvement',
      color: 'from-yellow-500/20 to-yellow-400/20 border-yellow-500/30',
      textColor: 'text-yellow-300',
      icon: '○',
    }
  }

  return getRecommendation(evaluation)
}

function ResultsPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false)

  const evaluation = location.state?.evaluation
  const conversation = location.state?.conversation
  const completedAt = location.state?.completedAt
  const session = location.state?.session || ensureInterviewSession()

  const recommendation = useMemo(() => (evaluation ? buildDecision(evaluation) : null), [evaluation])
  const confidenceScore = useMemo(() => {
    if (!evaluation) return 0
    if (typeof evaluation.confidence === 'number') {
      return evaluation.confidence
    }
    return calculateConfidenceScore(evaluation)
  }, [evaluation])
  const behavioralSignals = useMemo(() => (evaluation ? detectBehavioralSignals(evaluation) : []), [evaluation])
  const candidateResponseCount = useMemo(
    () => conversation?.filter((message) => message.role === 'user').length || 0,
    [conversation],
  )
  const sessionResponseCount = session?.totalResponses || candidateResponseCount
  const interviewStartTime = getInterviewStartTime(session, completedAt)
  const interviewEndTime = getInterviewEndTime(session, completedAt)
  const sessionDuration = formatDuration(interviewStartTime, interviewEndTime)

  useEffect(() => {
    if (!evaluation) {
      // Redirect to interview if no evaluation data
      const timer = setTimeout(() => navigate('/interview'), 2000)
      return () => clearTimeout(timer)
    }
  }, [evaluation, navigate])

  if (!evaluation) {
    return (
      <SectionContainer className="pb-12 pt-10 md:pb-20 md:pt-14">
        <Card className="text-center">
          <p className="text-brand-muted">No evaluation data found. Redirecting to interview page...</p>
        </Card>
      </SectionContainer>
    )
  }

  // Convert 1-5 scale to percentage
  const scores = [
    { label: 'Clarity', value: evaluation.clarity || 0, percentage: (evaluation.clarity || 0) * 20 },
    { label: 'Patience', value: evaluation.patience || 0, percentage: (evaluation.patience || 0) * 20 },
    { label: 'Warmth', value: evaluation.warmth || 0, percentage: (evaluation.warmth || 0) * 20 },
    { label: 'Fluency', value: evaluation.fluency || 0, percentage: (evaluation.fluency || 0) * 20 },
  ]

  const handleStartNewInterview = () => {
    resetInterviewSessionProgress()
    navigate('/interview', { replace: true })
  }

  const handleDownloadPdf = useCallback(async () => {
    if (!evaluation) {
      return
    }

    setIsDownloadingPdf(true)

    try {
      const doc = new jsPDF({ unit: 'pt', format: 'a4' })
      const pageWidth = doc.internal.pageSize.getWidth()
      const pageHeight = doc.internal.pageSize.getHeight()
      const margin = 48
      const contentWidth = pageWidth - margin * 2
      const primary = [99, 102, 241]
      const accent = [34, 197, 94]
      const slate = [15, 23, 42]
      let cursorY = 52

      const ensureSpace = (requiredHeight = 80) => {
        if (cursorY + requiredHeight > pageHeight - 56) {
          doc.addPage()
          cursorY = 52
        }
      }

      const addSectionTitle = (title, subtitle) => {
        ensureSpace(60)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(13)
        doc.setTextColor(...slate)
        doc.text(title, margin, cursorY)
        cursorY += 16
        if (subtitle) {
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(9)
          doc.setTextColor(100, 116, 139)
          const lines = doc.splitTextToSize(subtitle, contentWidth)
          doc.text(lines, margin, cursorY)
          cursorY += lines.length * 11 + 4
        }
      }

      const addTextBlock = (label, value, options = {}) => {
        ensureSpace(60)
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(9)
        doc.setTextColor(71, 85, 105)
        doc.text(label, margin, cursorY)
        cursorY += 12

        doc.setFont('helvetica', options.fontStyle || 'normal')
        doc.setFontSize(options.fontSize || 10)
        doc.setTextColor(...(options.color || slate))
        const lines = doc.splitTextToSize(value, contentWidth)
        doc.text(lines, margin, cursorY)
        cursorY += lines.length * 12 + 8
      }

      doc.setFillColor(...slate)
      doc.rect(0, 0, pageWidth, 86, 'F')
      doc.setTextColor(255, 255, 255)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(20)
      doc.text('TutorLens AI', margin, 38)
      doc.setFontSize(11)
      doc.setFont('helvetica', 'normal')
      doc.text('Tutor Candidate Interview Evaluation Report', margin, 58)

      doc.setFillColor(...primary)
      doc.roundedRect(pageWidth - margin - 156, 22, 156, 42, 10, 10, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(10)
      doc.text('Decision', pageWidth - margin - 142, 38)
      doc.setFontSize(12)
      doc.text(recommendation?.label || 'Evaluation Complete', pageWidth - margin - 142, 54)

      cursorY = 118
      doc.setTextColor(15, 23, 42)
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(16)
      doc.text('Executive Summary', margin, cursorY)
      cursorY += 18
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(10)
      doc.setTextColor(51, 65, 85)
      const summaryLines = doc.splitTextToSize(evaluation.summary || 'No summary available.', contentWidth)
      doc.text(summaryLines, margin, cursorY)
      cursorY += summaryLines.length * 12 + 18

      addSectionTitle('Session Overview', 'Demo session metadata with no login or database persistence.')
      autoTable(doc, {
        startY: cursorY,
        head: [['Field', 'Value']],
        body: [
          ['Session ID', shortenSessionId(session?.sessionId)],
          ['Started At', formatDateTime(interviewStartTime)],
          ['Completed At', formatDateTime(interviewEndTime)],
          ['Duration', sessionDuration],
          ['Responses', String(sessionResponseCount)],
        ],
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 9,
          cellPadding: 8,
          textColor: [51, 65, 85],
          lineColor: [226, 232, 240],
          lineWidth: 0.5,
        },
        headStyles: {
          fillColor: primary,
          textColor: 255,
          fontStyle: 'bold',
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        columnStyles: {
          0: { cellWidth: 120 },
          1: { cellWidth: 'auto' },
        },
        didDrawPage: (data) => {
          cursorY = data.cursor.y + 18
        },
      })

      doc.setFillColor(248, 250, 252)
      doc.roundedRect(margin, cursorY, contentWidth, 74, 10, 10, 'F')
      doc.setDrawColor(226, 232, 240)
      doc.roundedRect(margin, cursorY, contentWidth, 74, 10, 10, 'S')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(9)
      doc.setTextColor(71, 85, 105)
      doc.text('Confidence', margin + 16, cursorY + 18)
      doc.setFontSize(18)
      doc.setTextColor(...primary)
      doc.text(`${confidenceScore}%`, margin + 16, cursorY + 40)
      doc.setFontSize(9)
      doc.setTextColor(100, 116, 139)
      doc.setFont('helvetica', 'normal')
      doc.text(`Completed ${formatDateTime(interviewEndTime)} • ${sessionResponseCount} candidate responses analyzed`, margin + 96, cursorY + 40)
      cursorY += 96

      addSectionTitle('Score Breakdown', 'Scores are based on candidate responses only and reflect real interview performance.')
      autoTable(doc, {
        startY: cursorY,
        head: [['Dimension', 'Score', 'Interpretation']],
        body: [
          ['Clarity', `${evaluation.clarity}/5`, evaluation.clarity >= 4 ? 'Strong' : evaluation.clarity >= 3 ? 'Adequate' : 'Needs work'],
          ['Patience', `${evaluation.patience}/5`, evaluation.patience >= 4 ? 'Strong' : evaluation.patience >= 3 ? 'Adequate' : 'Needs work'],
          ['Warmth', `${evaluation.warmth}/5`, evaluation.warmth >= 4 ? 'Strong' : evaluation.warmth >= 3 ? 'Adequate' : 'Needs work'],
          ['Fluency', `${evaluation.fluency}/5`, evaluation.fluency >= 4 ? 'Strong' : evaluation.fluency >= 3 ? 'Adequate' : 'Needs work'],
        ],
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 9,
          cellPadding: 8,
          textColor: [51, 65, 85],
          lineColor: [226, 232, 240],
          lineWidth: 0.5,
        },
        headStyles: {
          fillColor: primary,
          textColor: 255,
          fontStyle: 'bold',
        },
        alternateRowStyles: {
          fillColor: [248, 250, 252],
        },
        didDrawPage: (data) => {
          cursorY = data.cursor.y + 18
        },
      })

      addSectionTitle('Decision & Behavioral Signals', 'Hiring decision, confidence level, and observed teaching behavior signals.')
      addTextBlock('Final Decision', recommendation?.label || evaluation.decision || 'Evaluation Complete', {
        fontStyle: 'bold',
        color: recommendation?.status === 'recommended' ? [16, 185, 129] : [217, 119, 6],
        fontSize: 12,
      })
      addTextBlock('Behavioral Signals', (evaluation.signals && evaluation.signals.length > 0 ? evaluation.signals : behavioralSignals.map((signal) => signal.signal)).join('; ') || 'No specific signals recorded.')

      addSectionTitle('Strengths', 'Concrete behaviors that support the hiring decision.')
      const strengthsLines = evaluation.strengths?.length ? evaluation.strengths : ['No strengths recorded.']
      strengthsLines.forEach((item, index) => {
        ensureSpace(44)
        doc.setFillColor(236, 253, 245)
        doc.roundedRect(margin, cursorY - 10, contentWidth, 30, 8, 8, 'F')
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(10)
        doc.setTextColor(15, 118, 110)
        const lines = doc.splitTextToSize(`${index + 1}. ${item}`, contentWidth - 20)
        doc.text(lines, margin + 10, cursorY + 8)
        cursorY += 34
      })

      addSectionTitle('Improvement Areas', 'Actionable coaching points to strengthen the candidate.')
      const improvementsLines = evaluation.improvements?.length ? evaluation.improvements : ['No improvements recorded.']
      improvementsLines.forEach((item, index) => {
        ensureSpace(44)
        doc.setFillColor(255, 251, 235)
        doc.roundedRect(margin, cursorY - 10, contentWidth, 30, 8, 8, 'F')
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(10)
        doc.setTextColor(180, 83, 9)
        const lines = doc.splitTextToSize(`${index + 1}. ${item}`, contentWidth - 20)
        doc.text(lines, margin + 10, cursorY + 8)
        cursorY += 34
      })

      addSectionTitle('Evidence', 'Short excerpts from the interview that support the evaluation.')
      const evidenceLines = evaluation.evidence?.length ? evaluation.evidence : ['No evidence recorded.']
      evidenceLines.forEach((item) => {
        ensureSpace(52)
        doc.setFillColor(249, 250, 251)
        doc.roundedRect(margin, cursorY - 8, contentWidth, 34, 8, 8, 'F')
        doc.setFont('helvetica', 'italic')
        doc.setFontSize(9.5)
        doc.setTextColor(71, 85, 105)
        const lines = doc.splitTextToSize(`“${item}”`, contentWidth - 20)
        doc.text(lines, margin + 10, cursorY + 8)
        cursorY += 38
      })

      const addFooter = () => {
        const pages = doc.getNumberOfPages()
        for (let pageIndex = 1; pageIndex <= pages; pageIndex += 1) {
          doc.setPage(pageIndex)
          doc.setDrawColor(226, 232, 240)
          doc.line(48, pageHeight - 42, pageWidth - 48, pageHeight - 42)
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(8)
          doc.setTextColor(100, 116, 139)
          doc.text('TutorLens AI Interview Evaluation', 48, pageHeight - 24)
          doc.text(`Page ${pageIndex} of ${pages}`, pageWidth - 120, pageHeight - 24)
        }
      }

      addFooter()

      const filename = `TutorLens_Evaluation_${new Date().toISOString().slice(0, 10)}.pdf`
      doc.save(filename)
    } finally {
      setIsDownloadingPdf(false)
    }
  }, [behavioralSignals, candidateResponseCount, completedAt, confidenceScore, evaluation, recommendation, session, sessionDuration, sessionResponseCount])

  return (
    <SectionContainer className="pb-24 pt-8 md:pb-20 md:pt-14">
      <div className="mb-8 md:mb-12">
        <h1 className="text-3xl font-bold tracking-tight text-brand-text md:text-4xl">Evaluation Dashboard</h1>
        <p className="mt-2 text-sm text-brand-muted md:text-base">
          AI-scored communication profile based on your tutor screening interview.
        </p>
        <p className="mt-1 text-xs text-brand-muted/70">Demo session — no login required</p>
        {completedAt && (
          <p className="mt-1 text-xs text-brand-muted/60">
            Completed {new Date(completedAt).toLocaleDateString()} at {new Date(completedAt).toLocaleTimeString()}
          </p>
        )}
        <div className="mt-4 grid gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-brand-muted sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="uppercase tracking-[0.16em] text-brand-muted/60">Session ID</p>
            <p className="mt-1 font-semibold text-brand-text">{shortenSessionId(session?.sessionId)}</p>
          </div>
          <div>
            <p className="uppercase tracking-[0.16em] text-brand-muted/60">Started At</p>
            <p className="mt-1 font-semibold text-brand-text">{formatDateTime(interviewStartTime)}</p>
          </div>
          <div>
            <p className="uppercase tracking-[0.16em] text-brand-muted/60">Completed At</p>
            <p className="mt-1 font-semibold text-brand-text">{formatDateTime(interviewEndTime)}</p>
          </div>
          <div>
            <p className="uppercase tracking-[0.16em] text-brand-muted/60">Duration</p>
            <p className="mt-1 font-semibold text-brand-text">{sessionDuration}</p>
          </div>
          <div>
            <p className="uppercase tracking-[0.16em] text-brand-muted/60">Responses</p>
            <p className="mt-1 font-semibold text-brand-text">{sessionResponseCount}</p>
          </div>
        </div>
      </div>

      {/* Decision Banner */}
      {recommendation && (
        <Card
          className={`mb-8 border-l-4 border-l-transparent bg-gradient-to-r ${recommendation.color} backdrop-blur-sm transition-all duration-500 hover:shadow-lg`}
        >
          <div className="flex items-start gap-4">
            <div className={`text-3xl ${recommendation.textColor}`}>{recommendation.icon}</div>
            <div className="flex-1">
              <h2 className={`text-lg font-bold ${recommendation.textColor}`}>{recommendation.label}</h2>
              <p className="mt-1 text-sm leading-6 text-brand-text">
                {recommendation.status === 'recommended'
                  ? 'This candidate demonstrates strong teaching fundamentals and communication skills. Proceed to the next evaluation round.'
                  : recommendation.status === 'improvement'
                    ? 'This candidate shows promise but has areas for development. Consider targeted coaching or re-screening.'
                    : 'This candidate may not align with the current role requirements. Review before proceeding.'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted">Confidence</p>
              <div className="mt-2 flex items-baseline gap-1">
                <span className="text-2xl font-bold text-brand-accent">{confidenceScore}</span>
                <span className="text-xs text-brand-muted">%</span>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* Performance Scores */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <h2 className="text-lg font-semibold text-brand-text md:text-xl">Performance Scores</h2>
          <p className="mt-1 text-xs text-brand-muted">Scale: 1-5 (low to high confidence)</p>
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {scores.map((score) => (
              <div key={score.label} className="rounded-xl border border-white/10 bg-white/5 p-4 transition-all hover:border-brand-primary/30 hover:bg-white/8">
                <div className="mb-3 flex items-center justify-between text-sm">
                  <span className="font-medium text-brand-text">{score.label}</span>
                  <span className="rounded-full bg-brand-accent/20 px-2 py-1 text-xs font-bold text-brand-accent">
                    {score.value}/5
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-primary to-brand-accent shadow-sm transition-all duration-700 ease-out"
                    style={{ width: `${score.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-brand-text md:text-xl">AI Summary</h2>
          <p className="mt-4 text-sm leading-7 text-brand-muted">
            {evaluation.summary || 'No summary available.'}
          </p>
        </Card>
      </div>

      {/* Behavioral Signals */}
      {behavioralSignals.length > 0 && (
        <Card className="mt-5">
          <h2 className="text-lg font-semibold text-brand-text md:text-xl">Key Behavioral Signals Detected</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {behavioralSignals.map((signal, idx) => (
              <div key={idx} className="rounded-lg border border-brand-accent/25 bg-brand-accent/10 p-4 transition-all hover:border-brand-accent/50 hover:bg-brand-accent/15">
                <div className="text-2xl">{signal.icon}</div>
                <p className="mt-2 font-semibold text-brand-text">{signal.signal}</p>
                <p className="mt-1 text-xs leading-5 text-brand-muted">{signal.detail}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Strengths & Improvements */}
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold text-brand-text md:text-xl">Strengths</h2>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-brand-muted">
            {evaluation.strengths && evaluation.strengths.length > 0 ? (
              evaluation.strengths.map((point, idx) => (
                <li key={idx} className="rounded-lg border border-brand-accent/25 bg-brand-accent/10 px-3 py-2 transition-all hover:border-brand-accent/50 hover:bg-brand-accent/15">
                  + {point}
                </li>
              ))
            ) : (
              <li className="text-brand-muted/50">No strengths recorded.</li>
            )}
          </ul>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-brand-text md:text-xl">Improvement Areas</h2>
          <ul className="mt-4 space-y-3 text-sm leading-6 text-brand-muted">
            {evaluation.improvements && evaluation.improvements.length > 0 ? (
              evaluation.improvements.map((point, idx) => (
                <li key={idx} className="rounded-lg border border-brand-primary/25 bg-brand-primary/10 px-3 py-2 transition-all hover:border-brand-primary/50 hover:bg-brand-primary/15">
                  → {point}
                </li>
              ))
            ) : (
              <li className="text-brand-muted/50">No improvements recorded.</li>
            )}
          </ul>
        </Card>
      </div>

      {/* Evidence Quotes */}
      {evaluation.evidence && evaluation.evidence.length > 0 && (
        <Card className="mt-5">
          <h2 className="text-lg font-semibold text-brand-text md:text-xl">Evidence from Interview</h2>
          <p className="mt-1 text-xs text-brand-muted">Direct quotes from candidate responses</p>
          <div className="mt-4 space-y-3">
            {evaluation.evidence.map((quote, idx) => (
              <div key={idx} className="rounded-lg border border-white/15 bg-white/5 px-4 py-3 transition-all hover:border-brand-primary/30 hover:bg-white/8">
                <p className="text-sm italic leading-6 text-brand-text">
                  "{quote}"
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Action Buttons */}
      <div className="safe-bottom sticky bottom-2 z-20 mt-8 rounded-2xl border border-white/10 bg-brand-bg/80 p-2 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:flex md:flex-wrap md:gap-3">
          <Button onClick={handleStartNewInterview} className="w-full bg-brand-accent/20 text-brand-accent hover:bg-brand-accent/30 md:w-auto">
            Start New Interview
          </Button>
          <Button className="w-full md:w-auto" variant="secondary" onClick={handleDownloadPdf} loading={isDownloadingPdf}>
            Download PDF Report
          </Button>
        </div>
      </div>
    </SectionContainer>
  )
}

export default ResultsPage
