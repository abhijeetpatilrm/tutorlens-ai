const express = require('express')
const { listShortlistEvaluations, getShortlistSummary } = require('../utils/database')
const { logInfo, logError } = require('../utils/logger')
const { requireAdminAuth } = require('../middleware/adminAuth')

const router = express.Router()

function requireDatabase(req, res) {
  if (!req.app.locals.databaseEnabled) {
    res.status(503).json({
      error: 'Admin dashboard requires DATABASE_ENABLED=true and a reachable DATABASE_URL.',
      databaseEnabled: false,
    })
    return false
  }

  return true
}

router.use(requireAdminAuth)

router.get('/evaluations', async (req, res, next) => {
  try {
    if (!requireDatabase(req, res)) {
      return
    }

    const { limit, decision, minScore, search, sortBy } = req.query

    const [items, summary] = await Promise.all([
      listShortlistEvaluations({ limit, decision, minScore, search, sortBy }),
      getShortlistSummary(),
    ])

    logInfo('Admin shortlist evaluations requested', {
      count: items.length,
      decision: decision || 'all',
      sortBy: sortBy || 'latest',
      admin: req.admin?.email,
    })

    return res.status(200).json({
      summary,
      items,
      filters: {
        limit: Number(limit) || 50,
        decision: decision || 'all',
        minScore: minScore || null,
        search: search || '',
        sortBy: sortBy || 'latest',
      },
    })
  } catch (error) {
    logError('Failed to load admin shortlist evaluations', error)
    return next(error)
  }
})

module.exports = router