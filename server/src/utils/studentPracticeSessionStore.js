const { logDebug } = require("./logger");

const studentSessionStore = new Map();

function toBoolean(value, defaultValue) {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
  }
  return String(value).toLowerCase() === "true";
}

function toPositiveInteger(value, defaultValue) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return defaultValue;
  }
  return Math.floor(parsed);
}

function readPrivacyConfig() {
  return {
    deleteAfterFeedback: toBoolean(
      process.env.STUDENT_PRIVACY_DELETE_AFTER_FEEDBACK,
      true,
    ),
    deleteOnEvaluateError: toBoolean(
      process.env.STUDENT_PRIVACY_DELETE_ON_EVALUATE_ERROR,
      true,
    ),
    abandonedSessionTtlMs: toPositiveInteger(
      process.env.STUDENT_PRIVACY_ABANDONED_SESSION_TTL_MS,
      45 * 60 * 1000,
    ),
  };
}

function scrubSessionPayload(session) {
  if (!session || typeof session !== "object") {
    return null;
  }

  // Best-effort scrub to reduce sensitive content lifetime before deletion.
  return {
    ...session,
    profile: null,
    conversation: [],
    codeSubmission: null,
    stageState: null,
  };
}

function cleanupAbandonedSessions() {
  const privacyConfig = readPrivacyConfig();
  const now = Date.now();
  for (const [sessionId, session] of studentSessionStore.entries()) {
    const updatedAt = new Date(
      session?.updatedAt || session?.createdAt || 0,
    ).getTime();
    if (!Number.isFinite(updatedAt)) {
      studentSessionStore.delete(sessionId);
      continue;
    }

    if (now - updatedAt >= privacyConfig.abandonedSessionTtlMs) {
      const scrubbed = scrubSessionPayload(session);
      if (scrubbed) {
        studentSessionStore.set(sessionId, scrubbed);
      }
      studentSessionStore.delete(sessionId);
      logDebug("Student session removed by privacy TTL cleanup", {
        sessionId: String(sessionId).slice(0, 8),
      });
    }
  }
}

setInterval(cleanupAbandonedSessions, 5 * 60 * 1000).unref();

function upsertStudentSession(sessionId, data = {}) {
  const existing = studentSessionStore.get(sessionId) || {
    sessionId,
    createdAt: new Date().toISOString(),
  };

  const merged = {
    ...existing,
    ...data,
    updatedAt: new Date().toISOString(),
  };

  studentSessionStore.set(sessionId, merged);
  return merged;
}

function getStudentSession(sessionId) {
  return studentSessionStore.get(sessionId) || null;
}

function deleteStudentSession(sessionId) {
  const existing = studentSessionStore.get(sessionId);
  if (existing) {
    const scrubbed = scrubSessionPayload(existing);
    studentSessionStore.set(sessionId, scrubbed);
  }

  const deleted = studentSessionStore.delete(sessionId);
  logDebug("Student practice session deleted from ephemeral store", {
    sessionId: String(sessionId || "").slice(0, 8),
    deleted,
  });
  return deleted;
}

function getStudentPrivacyConfig() {
  return readPrivacyConfig();
}

module.exports = {
  upsertStudentSession,
  getStudentSession,
  deleteStudentSession,
  getStudentPrivacyConfig,
};
