const dotenv = require('dotenv')

dotenv.config({ path: '.env.development' })
dotenv.config({ override: true })

function toBoolean(value, defaultValue = false) {
  if (value === undefined || value === null || value === '') return defaultValue
  return String(value).toLowerCase() === 'true'
}

function readEnv() {
  const { GROQ_API_KEY, GROQ_MODEL, PORT, DATABASE_URL, DATABASE_ENABLED, DATABASE_REQUIRED } = process.env

  if (!GROQ_API_KEY) {
    throw new Error('Missing GROQ_API_KEY environment variable.')
  }

  return {
    groqApiKey: GROQ_API_KEY,
    groqModel: GROQ_MODEL || 'llama-3.1-8b-instant',
    port: PORT ? Number(PORT) : 4000,
    databaseUrl: DATABASE_URL,
    databaseEnabled: toBoolean(DATABASE_ENABLED, false),
    databaseRequired: toBoolean(DATABASE_REQUIRED, false),
  }
}

module.exports = { readEnv }
