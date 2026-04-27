const STUDENT_PRACTICE_SESSION_KEY = "tutorlens-ai.student-practice";

function createStudentPracticeSession() {
  return {
    sessionId: crypto.randomUUID(),
    intakeCompleted: false,
    targetRole: "",
    preferredLanguage: "javascript",
    updatedAt: new Date().toISOString(),
  };
}

function readStudentPracticeSession() {
  if (typeof window === "undefined") {
    return null;
  }

  const storedValue = window.sessionStorage.getItem(
    STUDENT_PRACTICE_SESSION_KEY,
  );
  if (!storedValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(storedValue);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }

    return {
      sessionId:
        typeof parsed.sessionId === "string" && parsed.sessionId.trim()
          ? parsed.sessionId
          : crypto.randomUUID(),
      intakeCompleted: Boolean(parsed.intakeCompleted),
      targetRole:
        typeof parsed.targetRole === "string" ? parsed.targetRole : "",
      preferredLanguage:
        typeof parsed.preferredLanguage === "string" &&
        parsed.preferredLanguage.trim()
          ? parsed.preferredLanguage
          : "javascript",
      updatedAt:
        typeof parsed.updatedAt === "string"
          ? parsed.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function writeStudentPracticeSession(session) {
  if (typeof window === "undefined") {
    return session;
  }

  window.sessionStorage.setItem(
    STUDENT_PRACTICE_SESSION_KEY,
    JSON.stringify(session),
  );
  return session;
}

function ensureStudentPracticeSession() {
  const existing = readStudentPracticeSession();
  if (existing) {
    return existing;
  }

  return writeStudentPracticeSession(createStudentPracticeSession());
}

function updateStudentPracticeSession(nextData) {
  const current = ensureStudentPracticeSession();
  return writeStudentPracticeSession({
    ...current,
    ...nextData,
    updatedAt: new Date().toISOString(),
  });
}

export { ensureStudentPracticeSession, updateStudentPracticeSession };
