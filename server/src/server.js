const { createApp } = require("./app");
const { readEnv } = require("./config/env");
const { initializeSentry } = require("./utils/sentry");
const { logInfo, logError } = require("./utils/logger");
const { initializeDatabase, disconnectDatabase } = require("./utils/database");

/**
 * Server initialization sequence (critical order):
 * 1. Sentry initialization (error tracking)
 * 2. Database initialization (data persistence)
 * 3. Create Express app (HTTP server)
 * 4. Start listening (accept requests)
 */

// 1. Initialize Sentry FIRST (must be before app creation)
initializeSentry();

const env = readEnv();

async function startServer() {
  let database = null;
  let databaseEnabled = env.databaseEnabled && Boolean(env.databaseUrl);

  if (env.databaseEnabled && !env.databaseUrl) {
    const message =
      "DATABASE_ENABLED is true but DATABASE_URL is not set. Starting without database.";
    if (env.databaseRequired) {
      throw new Error(message);
    }
    logInfo(message);
    databaseEnabled = false;
  }

  if (databaseEnabled) {
    try {
      database = await initializeDatabase();
    } catch (error) {
      databaseEnabled = false;
      logError(
        "Database initialization failed. Continuing without database persistence.",
        error,
        {
          stage: "startup",
        },
      );
      if (env.databaseRequired) {
        logError(
          "DATABASE_REQUIRED is true, but the server is continuing in degraded mode so the API remains available.",
        );
      }
    }
  }

  const app = createApp({
    groqApiKey: env.groqApiKey,
    groqModel: env.groqModel,
    database,
    databaseEnabled,
    studentPrivacy: env.studentPrivacy,
  });

  const server = app.listen(env.port, () => {
    logInfo("Server started successfully", {
      port: env.port,
      environment: process.env.NODE_ENV,
      groq_model: env.groqModel,
      database: databaseEnabled ? "connected" : "disabled",
    });
    console.log(`✅ Interview API listening on port ${env.port}`);
  });

  const shutdown = async (signal) => {
    logInfo(`${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      if (databaseEnabled) {
        await disconnectDatabase();
      }
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((error) => {
  logError("Failed to start server", error, { stage: "startup" });
  process.exit(1);
});
