# TutorLens AI

TutorLens AI is a full-stack tutor interview and shortlisting platform that converts a live voice interview into structured evaluation data, a decision recommendation, and a recruiter-friendly results view.

The product is intentionally designed to ship in a practical, production-safe way:

- the interview flow works without requiring a database
- the admin dashboard is protected with JWT auth
- shortlist persistence is available when PostgreSQL is enabled
- a secure webhook fallback can capture completed evaluations when the database is temporarily unavailable

## What the system does

1. Presents a live interview workspace for candidates.
2. Captures spoken answers in the browser using built-in speech recognition.
3. Sends each conversation turn to the backend for AI follow-up questions.
4. Generates a structured final evaluation using Groq.
5. Renders a results dashboard with scores, signals, evidence, confidence, and recommendation.
6. Optionally persists evaluations to PostgreSQL and mirrors them to a webhook for backup storage.
7. Provides an admin shortlist dashboard with JWT protection.

## Architecture

- Frontend: React + Vite
- Backend: Node.js + Express
- AI provider: Groq
- Persistence: Prisma + PostgreSQL (optional at runtime)
- Auth: JWT for admin access
- Observability: request logging, rate limiting, health checks, metrics, and Sentry hooks
- Local reload: `nodemon` on both client and server

## Repository Structure

```text
.
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── utils/
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── server/
│   ├── src/
│   │   ├── app.js
│   │   ├── server.js
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   └── utils/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── seed.js
│   ├── package.json
│   └── .env.example
├── docker-compose.yml
├── README.md
└── project docs and progress notes
```

## Core Working Flow

### 1. Candidate interview

- The candidate opens the interview workspace.
- Speech recognition captures a response in the browser.
- The client sends the conversation state to `POST /api/interview`.
- The backend returns the next AI question.

### 2. Final evaluation

- When the interview ends, the client sends the full conversation to `POST /api/evaluate`.
- The backend asks Groq to score the candidate on clarity, patience, warmth, and teaching ability.
- The result is normalized into a shortlist decision and a structured evaluation payload.
- The client renders the results page and can export a PDF report.

### 3. Persistence and backup

- If PostgreSQL is enabled, the evaluation is stored through Prisma.
- If the database is temporarily unavailable, the app can stay online in DB-optional mode.
- In that mode, the completed evaluation can still be forwarded to a secure webhook for backup storage.

### 4. Admin review

- The admin dashboard is protected by JWT login.
- When database persistence is enabled, it can display shortlist results and summary metrics.

## Setup

### Prerequisites

- Node.js 20+ recommended
- npm
- Groq API key
- Optional: PostgreSQL database

### Install dependencies

Install the client and server packages separately:

```bash
cd server
npm install

cd ../client
npm install
```

### Environment variables

The server reads configuration from `server/.env`.

Required values for normal runtime:

- `GROQ_API_KEY`
- `JWT_SECRET`
- `ADMIN_EMAIL`

Recommended settings for the current deployment mode:

- `DATABASE_ENABLED=false` for DB-optional deployment
- `DATABASE_REQUIRED=false` so startup never blocks on PostgreSQL
- `EVALUATION_WEBHOOK_URL` for backup storage of completed evaluations
- `EVALUATION_WEBHOOK_TOKEN` and `EVALUATION_WEBHOOK_SECRET` for webhook security

If you later enable PostgreSQL, set `DATABASE_ENABLED=true` and point `DATABASE_URL` to a reachable database.

### Run locally

Start the backend:

```bash
cd server
npm run dev
```

Start the frontend:

```bash
cd client
npm run dev
```

Backend default port: `4000`

Frontend default port: `5173`

## Local Database Options

Database support is included, but it is optional by design.

### Option A: No database for launch

- Fastest path to deploy
- Interview and evaluation flow stay live
- Completed evaluations can be backed up through the webhook fallback
- Admin shortlist persistence is limited while DB is off

### Option B: PostgreSQL later

- Enable Prisma + PostgreSQL when your database endpoint is stable
- Local development can use Docker Compose or any managed Postgres provider
- The codebase already supports optional DB startup and graceful degradation

## Security and Operational Controls

The project includes several production-minded controls:

- JWT-protected admin login
- CORS allowlisting for known local and production origins
- Helmet security headers
- Rate limiting on API and auth routes
- Input sanitization and prompt-escaping on interview content
- JSON-only error handling for API routes
- Secure webhook signing with bearer token + HMAC signature
- Optional HTTPS enforcement for webhook delivery

## Tradeoffs Considered

This codebase intentionally favors shipping reliability over premature complexity.

- JavaScript over TypeScript for speed of delivery and less migration overhead during active feature work.
- PostgreSQL is included, but not hard-required at startup, because infrastructure availability was blocking launch.
- A webhook fallback is used as a practical backup path so completed evaluations are not lost.
- The admin dashboard is protected and functional, but its live shortlist data depends on DB availability.
- Client voice capture uses browser speech recognition to avoid external streaming dependencies.

## Deployment Notes

For a fast deployment:

1. Keep `DATABASE_ENABLED=false` and `DATABASE_REQUIRED=false`.
2. Provide a secure `EVALUATION_WEBHOOK_URL` if you want backup retention.
3. Deploy the backend and frontend separately.
4. Verify the interview flow end-to-end before turning on PostgreSQL.

If you want database-backed shortlist storage later, you can enable PostgreSQL without redesigning the app.

## API Overview

- `GET /health` - lightweight health check
- `GET /health/deep` - dependency-aware health check
- `POST /api/interview` - returns the next AI interview response
- `POST /api/evaluate` - generates the final shortlist evaluation
- `POST /api/auth/login` - admin login
- `GET /api/admin/evaluations` - protected shortlist data endpoint

### Student Practice Mode (Phase 1 Contracts)

Student Practice APIs are parallel to recruiter routes and do not modify recruiter behavior.

- `GET /api/student/contracts` - returns request/response contracts for student endpoints
- `POST /api/student/intake` - multipart upload intake (`resumeFile` PDF required, `jdFile` PDF/text optional, `jdText` optional)
- `POST /api/student/interview/next` - returns next interview prompt (theory/coding/follow-up/wrap-up stage)
- `POST /api/student/code/submit` - static code analysis for JavaScript, C, C++, Python (no execution)
- `POST /api/student/evaluate` - returns explainable final feedback and deletes session practice data

Student privacy policy for this flow:

- Session data is ephemeral in memory.
- After final feedback generation, student practice session data is deleted.
- No runtime code execution or sandbox is used.
- Upload limits are bounded (`3MB` per file, max `2` files) to prevent unbounded memory usage.

Phase 3 orchestration details:

- Deterministic interview state machine stages: `theory_round` -> `coding_round` -> `code_followup_round` -> `wrapup`.
- Theory and code follow-up prompts are generated with structured JSON constraints (single focused question).
- Coding round returns a `questionPack` that includes problem statement, constraints, examples, and evaluation expectations.
- No code execution is attempted; code handling remains static-analysis only.

Phase 5 workspace details:

- Student interview workspace supports theory chat and coding answer entry.
- Coding editor supports language switch: JavaScript, C, C++, Python.
- Code is submitted as text to `/api/student/code/submit` for static analysis only.
- Backend returns correctness-approach estimate, complexity reasoning, edge-case awareness, readability, and structure signals.
- Follow-up questions are generated from submitted code decisions; no compile/run/execute behavior is used.

Phase 6 feedback details:

- Final student report includes five explainability dimensions: role alignment, technical fundamentals, problem-solving approach, code quality, and communication clarity.
- Each dimension includes numeric score, a "why this score" explanation, and evidence snippets.
- Report includes overall readiness summary and a prioritized improvement roadmap with concrete practice tasks.
- Evidence is returned as concise response snippets and safe code excerpts for trust and transparency.
- Student results rendering is separate from recruiter results flow to avoid regressions.

Phase 7 privacy lifecycle details:

- Student practice data lifecycle is ephemeral by design: intake artifacts, normalized context, interview turns, code submissions, and intermediate session data live only in memory.
- On successful `/api/student/evaluate`, cleanup is triggered immediately after response delivery.
- Defensive cleanup runs on evaluate failure/retry paths when configured, and abandoned sessions are auto-removed via TTL cleanup.
- Minimal operational logging is used for student flows (masked session identifiers; no raw resume/JD content logging).

Student privacy flags (safe defaults):

- `STUDENT_PRIVACY_DELETE_AFTER_FEEDBACK=true`
- `STUDENT_PRIVACY_DELETE_ON_EVALUATE_ERROR=true`
- `STUDENT_PRIVACY_ABANDONED_SESSION_TTL_MS=2700000`

## Current State

- Candidate interview flow is live.
- Admin dashboard is implemented and JWT-protected.
- Database support is present but optional for deployment.
- Secure webhook fallback is available for completed evaluations.
- The project is ready for phased hardening rather than a full stop-the-world rebuild.
