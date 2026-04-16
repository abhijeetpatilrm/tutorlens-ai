function isValidMessage(message) {
  if (!message || typeof message !== 'object') {
    return false
  }

  const validRole = message.role === 'ai' || message.role === 'user'
  const validContent = typeof message.content === 'string' && message.content.trim().length > 0

  return validRole && validContent
}

function validateConversation(conversation) {
  if (!Array.isArray(conversation) || conversation.length === 0) {
    return 'Invalid input. conversation must be a non-empty array of messages.'
  }

  if (!conversation.every(isValidMessage)) {
    return 'Invalid conversation format. Each message needs role (ai|user) and non-empty content.'
  }

  return null
}

function validateSessionId(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId.trim()) {
    return 'Invalid input. sessionId must be a non-empty string.'
  }

  return null
}

module.exports = {
  isValidMessage,
  validateConversation,
  validateSessionId,
}
