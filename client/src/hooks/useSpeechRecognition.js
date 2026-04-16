import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

function useSpeechRecognition() {
  const recognitionRef = useRef(null)
  const shouldRecordRef = useRef(false)
  const restartTimerRef = useRef(null)
  const manualStopRef = useRef(false)
  const retryCountRef = useRef(0)
  const restartDelayRef = useRef(250)
  const maxNetworkRetries = 5
  const [isRecording, setIsRecording] = useState(false)
  const [transcriptMessages, setTranscriptMessages] = useState([])
  const [interimTranscript, setInterimTranscript] = useState('')
  const [error, setError] = useState('')

  const isSecureContextReady = useMemo(() => {
    if (typeof window === 'undefined') {
      return false
    }

    if (window.isSecureContext) {
      return true
    }

    return window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  }, [])

  const SpeechRecognitionConstructor = useMemo(() => {
    if (typeof window === 'undefined') {
      return null
    }

    return window.SpeechRecognition || window.webkitSpeechRecognition || null
  }, [])

  const isSupported = Boolean(SpeechRecognitionConstructor) && isSecureContextReady

  const startRecording = useCallback(() => {
    if (!isSupported || !recognitionRef.current || isRecording) {
      return
    }

    shouldRecordRef.current = true
    manualStopRef.current = false
    retryCountRef.current = 0
    restartDelayRef.current = 250
    setIsRecording(true)
    setError('')

    try {
      recognitionRef.current.start()
    } catch (startError) {
      // Ignore duplicate starts while recognition is already active/restarting.
      if (startError?.name === 'InvalidStateError') {
        return
      }

      shouldRecordRef.current = false
      setError('Unable to start microphone. Please try again.')
    }
  }, [isRecording, isSupported])

  const stopRecording = useCallback(() => {
    if (!recognitionRef.current) {
      return
    }

    shouldRecordRef.current = false
    manualStopRef.current = true
    retryCountRef.current = 0
    restartDelayRef.current = 250
    setIsRecording(false)
    if (restartTimerRef.current) {
      window.clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }
    recognitionRef.current.stop()
  }, [])

  const clearTranscript = useCallback(() => {
    setTranscriptMessages([])
    setInterimTranscript('')
  }, [])

  useEffect(() => {
    if (!SpeechRecognitionConstructor) {
      setError('Speech recognition is not supported in this browser. Please use Chrome or Edge.')
      return undefined
    }

    if (!isSecureContextReady) {
      setError('Microphone access requires a secure context. Use https or localhost.')
      return undefined
    }

    const recognition = new SpeechRecognitionConstructor()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'
    recognition.maxAlternatives = 1

    recognition.onstart = () => {
      retryCountRef.current = 0
      restartDelayRef.current = 250
      setIsRecording(true)
      setError('')
    }

    recognition.onend = () => {
      setInterimTranscript('')

      if (shouldRecordRef.current && !manualStopRef.current) {
        if (restartTimerRef.current) {
          window.clearTimeout(restartTimerRef.current)
          restartTimerRef.current = null
        }

        restartTimerRef.current = window.setTimeout(() => {
          try {
            recognition.start()
          } catch {
            // If start fails during recovery, keep intended recording state and try again on next end.
          }
        }, restartDelayRef.current)
        return
      }

      setIsRecording(false)
    }

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        shouldRecordRef.current = false
        setIsRecording(false)
        setError('Microphone permission denied. Please allow microphone access in your browser.')
      } else if (event.error === 'no-speech') {
        // Ignore short silence errors in continuous mode.
        setError('')
      } else if (event.error === 'aborted') {
        // Manual stop or browser restart interruption.
        setError('')
      } else if (event.error === 'network') {
        retryCountRef.current += 1

        if (retryCountRef.current <= maxNetworkRetries && shouldRecordRef.current && !manualStopRef.current) {
          restartDelayRef.current = Math.min(1000 * 2 ** (retryCountRef.current - 1), 8000)
          setIsRecording(true)
          setError(`Speech service interrupted. Reconnecting... (${retryCountRef.current}/${maxNetworkRetries})`)
        } else {
          shouldRecordRef.current = false
          setIsRecording(false)
          setError('Speech service is unreachable. Check internet/browser privacy settings and try again.')
        }
      } else {
        // Keep generic errors visible, but only stop recording if browser cannot recover.
        shouldRecordRef.current = false
        setIsRecording(false)
        setError('Speech recognition error. Please try again.')
      }
    }

    recognition.onresult = (event) => {
      let finalChunk = ''
      let interimChunk = ''

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        const text = result[0].transcript.trim()

        if (!text) {
          continue
        }

        if (result.isFinal) {
          finalChunk += `${text} `
        } else {
          interimChunk += `${text} `
        }
      }

      const normalizedFinal = finalChunk.trim()
      const normalizedInterim = interimChunk.trim()

      if (normalizedFinal) {
        setTranscriptMessages((current) => [...current, normalizedFinal])
        retryCountRef.current = 0
        restartDelayRef.current = 250
        setError('')
      }

      setInterimTranscript(normalizedInterim)
    }

    recognitionRef.current = recognition

    return () => {
      shouldRecordRef.current = false
      manualStopRef.current = true
      retryCountRef.current = 0
      restartDelayRef.current = 250
      if (restartTimerRef.current) {
        window.clearTimeout(restartTimerRef.current)
        restartTimerRef.current = null
      }

      recognition.onstart = null
      recognition.onend = null
      recognition.onerror = null
      recognition.onresult = null

      recognition.stop()
      recognitionRef.current = null
    }
  }, [SpeechRecognitionConstructor, isSecureContextReady])

  return {
    clearTranscript,
    error,
    interimTranscript,
    isRecording,
    isSupported,
    startRecording,
    stopRecording,
    transcriptMessages,
  }
}

export default useSpeechRecognition