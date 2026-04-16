const rateLimit = require('express-rate-limit')

// Global rate limiter: 100 requests per 15 minutes per IP
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true, // `RateLimit-*` headers to `response`
  legacyHeaders: false, // disable `X-RateLimit-*` headers
  skip: (req) => req.ip === '::1' || req.ip === '127.0.0.1', // skip localhost
})

// Strict rate limiter for API endpoints: 30 requests per 5 minutes per IP
const apiLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 30,
  message: 'Too many API requests, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.ip === '::1' || req.ip === '127.0.0.1',
})

// Very strict limiter for evaluation endpoint: 15 requests per 5 minutes per IP
// (evaluations are CPU-intensive and cost money)
const evaluationLimiter = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 15,
  message: 'Too many evaluation requests. Please wait before trying again.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.ip === '::1' || req.ip === '127.0.0.1',
})

module.exports = {
  globalLimiter,
  apiLimiter,
  evaluationLimiter,
}
