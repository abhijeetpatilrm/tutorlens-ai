const cors = require("cors");
const express = require("express");
const helmet = require("helmet");
const authRoutes = require("./routes/authRoutes");
const evaluationRoutes = require("./routes/evaluationRoutes");
const adminRoutes = require("./routes/adminRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const studentPracticeRoutes = require("./routes/studentPracticeRoutes");
const { errorHandler } = require("./middleware/errorHandler");
const { notFound } = require("./middleware/notFound");
const { globalLimiter, apiLimiter } = require("./middleware/rateLimiter");
const { sanitizationMiddleware } = require("./middleware/sanitization");
const { requestLoggingMiddleware, logInfo } = require("./utils/logger");
const {
  sentryRequestHandler,
  sentryErrorHandler,
  sentryContextMiddleware,
} = require("./utils/sentry");
const {
  metricsMiddleware,
  rateLimitMetricsMiddleware,
} = require("./middleware/metricsMiddleware");
const {
  deepHealthCheck,
  simpleHealthCheck,
} = require("./middleware/healthCheck");
const { getMetrics, getMetricsContentType } = require("./utils/metrics");

function createApp({
  groqApiKey,
  groqModel,
  database,
  databaseEnabled = false,
  studentPrivacy = {},
}) {
  const app = express();

  app.locals.groqApiKey = groqApiKey;
  app.locals.groqModel = groqModel;
  app.locals.database = database;
  app.locals.databaseEnabled = databaseEnabled;
  app.locals.studentPrivacy = studentPrivacy;

  // ============ OBSERVABILITY MIDDLEWARE ============

  // 1. Sentry error tracking (must be early in middleware stack)
  app.use(sentryRequestHandler());

  // 2. Sentry context middleware (attach session/user info)
  app.use(sentryContextMiddleware);

  // 3. Metrics middleware (track all requests)
  app.use(metricsMiddleware);

  // 4. Rate limit metrics
  app.use(rateLimitMetricsMiddleware);

  // ============ SECURITY MIDDLEWARE ============

  // 1. Enhanced helmet security headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'", "https://api.groq.com"],
        },
      },
      hsts: {
        maxAge: 31536000, // 1 year
        includeSubDomains: true,
        preload: true,
      },
      frameguard: { action: "deny" },
      noSniff: true,
      xssFilter: true,
    }),
  );

  // 2. CORS hardening - restrict to specific origins
  const normalizeConfiguredOrigin = (origin) =>
    String(origin || "").trim().replace(/\/+$/, "");

  const matchesConfiguredOrigin = (requestOrigin, configuredOrigin) => {
    if (!configuredOrigin) {
      return false;
    }

    if (!configuredOrigin.includes("*")) {
      return configuredOrigin === requestOrigin;
    }

    // Allow controlled wildcard patterns such as https://tutorlens-*.vercel.app
    const escaped = configuredOrigin.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
    const wildcardRegex = new RegExp(`^${escaped.replace(/\*/g, "[^/]+")}$`);
    return wildcardRegex.test(requestOrigin);
  };

  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS?.split(",") || [
      "http://localhost:5173",
      "http://localhost:3000",
    ]
  )
    .map((origin) => normalizeConfiguredOrigin(origin))
    .filter(Boolean);

  const isLocalDevOrigin = (origin) => {
    try {
      const parsed = new URL(origin);
      return ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
    } catch {
      return false;
    }
  };

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }

        if (
          allowedOrigins.some((allowedOrigin) =>
            matchesConfiguredOrigin(origin, allowedOrigin),
          ) ||
          (process.env.NODE_ENV !== "production" && isLocalDevOrigin(origin))
        ) {
          return callback(null, true);
        }

        return callback(new Error(`CORS blocked for origin: ${origin}`));
      },
      credentials: true,
      optionsSuccessStatus: 200,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );

  // 3. HTTPS enforcement (in non-development environments)
  if (process.env.NODE_ENV === "production") {
    app.use((req, res, next) => {
      if (req.header("x-forwarded-proto") !== "https") {
        res.redirect(`https://${req.header("host")}${req.url}`);
      } else {
        next();
      }
    });
  }

  // 4. Request logging middleware
  app.use(requestLoggingMiddleware);

  // 5. Global rate limiting
  app.use(globalLimiter);

  // 6. Parse JSON with strict limit (prevent payload bombs)
  app.use(express.json({ limit: "10kb" }));

  // 7. Input sanitization (must come AFTER express.json)
  app.use(sanitizationMiddleware);
  // ============ OBSERVABILITY ENDPOINTS ============

  // Simple health check (for load balancers)
  app.get("/health", simpleHealthCheck);

  // Deep health check (verifies all dependencies)
  app.get("/health/deep", deepHealthCheck);

  // Prometheus metrics endpoint
  app.get("/metrics", async (_req, res) => {
    try {
      const metrics = await getMetrics();
      res.set("Content-Type", getMetricsContentType());
      res.end(metrics);
    } catch (error) {
      res.status(500).json({ error: "Failed to gather metrics" });
    }
  });

  // ============ API ROUTES ============
  // Apply stricter rate limiting to API endpoints
  app.use("/api/interview", apiLimiter);
  app.use("/api/evaluate", apiLimiter);
  app.use("/api/auth", apiLimiter);
  app.use("/api/admin", apiLimiter);
  app.use("/api/student", apiLimiter);

  app.use("/api/auth", authRoutes);
  app.use("/api", interviewRoutes);
  app.use("/api", evaluationRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/student", studentPracticeRoutes);

  // ============ ERROR HANDLING ============
  app.use(notFound);
  // Sentry error handler (must come after all other middleware)
  app.use(sentryErrorHandler());
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
