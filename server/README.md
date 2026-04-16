# TutorLens AI Interview API

## Setup

1. Install dependencies:
   npm install
2. Create env file:
  Copy .env.example to .env and set GROQ_API_KEY
3. Choose database mode (Docker is optional):
  - No database (default): keep DATABASE_ENABLED=false
  - With database: set DATABASE_ENABLED=true and provide DATABASE_URL
  - Optional Docker path: run database with docker-compose from project root
4. Start server:
   npm run dev

Server defaults to port 4000.

## Endpoints

### GET /health
Returns API health status.

### POST /api/interview
Body:
{
  "conversation": [
    { "role": "ai", "content": "Hi, can you introduce yourself as a tutor?" },
    { "role": "user", "content": "I have taught math for 5 years." }
  ]
}

Response:
{
  "reply": "AI next message"
}

### POST /api/evaluate
Body:
{
  "conversation": [
    { "role": "ai", "content": "How do you explain difficult concepts?" },
    { "role": "user", "content": "I break concepts into simple steps and check understanding often." }
  ]
}

Response (strict JSON):
{
  "clarity": 4,
  "patience": 5,
  "warmth": 4,
  "fluency": 4,
  "summary": "Clear and structured responses with supportive tone.",
  "strengths": ["Explains in steps", "Checks learner understanding"],
  "improvements": ["Add more concrete examples"],
  "evidence": ["I break concepts into simple steps", "check understanding often"]
}

## Provider

This API uses Groq chat completions with default model `llama-3.1-8b-instant`.
You can override model with `GROQ_MODEL` in `.env`.
