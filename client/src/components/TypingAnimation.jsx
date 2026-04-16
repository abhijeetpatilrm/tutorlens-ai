import { useEffect, useState } from 'react'

/**
 * Displays AI message with typewriter effect
 * Shows only first character then progressively reveals text
 */
function TypingAnimation({ text, speed = 30 }) {
  const [displayedText, setDisplayedText] = useState('')
  const [isComplete, setIsComplete] = useState(false)

  useEffect(() => {
    setDisplayedText('')
    setIsComplete(false)

    if (!text) {
      setIsComplete(true)
      return
    }

    let index = 0
    const interval = setInterval(() => {
      if (index < text.length) {
        setDisplayedText(text.slice(0, index + 1))
        index += 1
      } else {
        setIsComplete(true)
        clearInterval(interval)
      }
    }, speed)

    return () => clearInterval(interval)
  }, [text, speed])

  return (
    <span>
      {displayedText}
      {!isComplete && <span className="inline-block ml-1 animate-pulse">▊</span>}
    </span>
  )
}

export default TypingAnimation
