const winston = require('winston')

/**
 * Structured logging with Winston
 * Logs are formatted as JSON for easy parsing and filtering
 * Includes timestamp, severity level, message, and context
 */
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: 'tutorlens-server' },
  transports: [
    // Write all logs to console in development
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ timestamp, level, message, ...meta }) => {
          let metaStr = ''
          if (Object.keys(meta).length > 0) {
            metaStr = ' ' + JSON.stringify(meta)
          }
          return `[${timestamp}] ${level}: ${message}${metaStr}`
        })
      ),
    }),

    // Write errors to error.log
    new winston.transports.File({
      filename: 'error.log',
      level: 'error',
      format: winston.format.json(),
    }),

    // Write all logs to combined.log
    new winston.transports.File({
      filename: 'combined.log',
      format: winston.format.json(),
    }),
  ],
})

/**
 * Log info-level message with context (sessionId, endpoint, etc)
 */
function logInfo(message, context = {}) {
  logger.info(message, context)
}

/**
 * Log warning-level message
 */
function logWarn(message, context = {}) {
  logger.warn(message, context)
}

/**
 * Log error-level message with error object
 */
function logError(message, error, context = {}) {
  logger.error(message, { error: error?.message, stack: error?.stack, ...context })
}

/**
 * Log debug-level message (verbose)
 */
function logDebug(message, context = {}) {
  logger.debug(message, context)
}

/**
 * Middleware to log incoming requests
 */
function requestLoggingMiddleware(req, _res, next) {
  logInfo('Incoming request', {
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.get('user-agent'),
  })
  next()
}

module.exports = {
  logger,
  logInfo,
  logWarn,
  logError,
  logDebug,
  requestLoggingMiddleware,
}
