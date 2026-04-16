const express = require('express')
const { authenticateAdmin, createAdminToken, extractBearerToken, verifyAdminToken } = require('../utils/adminAuth')
const { logInfo, logError } = require('../utils/logger')

const router = express.Router()

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {}
    const admin = await authenticateAdmin(email, password)

    if (!admin) {
      return res.status(401).json({ error: 'Invalid admin credentials.' })
    }

    const token = createAdminToken(admin)
    const expiresIn = process.env.JWT_EXPIRES_IN || '12h'

    logInfo('Admin login successful', { email: admin.email })

    return res.status(200).json({
      token,
      admin: {
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
      expiresIn,
    })
  } catch (error) {
    logError('Admin login failed', error)
    return res.status(500).json({ error: 'Unable to authenticate admin right now.' })
  }
})

router.get('/me', (req, res) => {
  const token = extractBearerToken(req.get('authorization') || '')
  const admin = verifyAdminToken(token)

  if (!admin) {
    return res.status(401).json({ error: 'Invalid or expired admin session.' })
  }

  return res.status(200).json({ admin })
})

module.exports = router
