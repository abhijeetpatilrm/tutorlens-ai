const { extractBearerToken, verifyAdminToken } = require('../utils/adminAuth')

function requireAdminAuth(req, res, next) {
  const token = extractBearerToken(req.get('authorization') || '')
  const admin = verifyAdminToken(token)

  if (!admin) {
    return res.status(401).json({
      error: 'Admin authentication required.',
    })
  }

  req.admin = admin
  return next()
}

module.exports = {
  requireAdminAuth,
}
