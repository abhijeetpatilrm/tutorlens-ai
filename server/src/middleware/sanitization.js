const DOMPurify = require('isomorphic-dompurify')

/**
 * Sanitizes all string values in an object recursively
 * Removes potentially dangerous HTML/JavaScript
 * Preserves alphanumeric, common punctuation, and whitespace
 */
function sanitizeObject(obj) {
  if (obj === null || obj === undefined) return obj

  if (typeof obj === 'string') {
    // Remove HTML tags and scripts
    let sanitized = DOMPurify.sanitize(obj, { ALLOWED_TAGS: [] })
    // Additional: trim and normalize whitespace
    sanitized = sanitized.replace(/\s+/g, ' ').trim()
    return sanitized
  }

  if (Array.isArray(obj)) {
    return obj.map(item => sanitizeObject(item))
  }

  if (typeof obj === 'object') {
    const sanitized = {}
    for (const [key, value] of Object.entries(obj)) {
      sanitized[key] = sanitizeObject(value)
    }
    return sanitized
  }

  return obj
}

/**
 * Express middleware to sanitize request body
 * Removes XSS/injection attempts from user input
 */
function sanitizationMiddleware(req, _res, next) {
  try {
    if (req.body) {
      req.body = sanitizeObject(req.body)
    }
    next()
  } catch (error) {
    next(error)
  }
}

module.exports = {
  sanitizationMiddleware,
  sanitizeObject,
}
