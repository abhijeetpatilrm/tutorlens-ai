const SUPPORTED_LANGUAGES = ["javascript", "c", "c++", "python"];
const SUPPORTED_RESUME_SOURCES = ["pdf"];
const SUPPORTED_JD_SOURCES = ["pdf", "text"];
const MAX_EXTRACTED_TEXT_LENGTH = 30000;

const STUDENT_API_CONTRACTS = {
  intake: {
    method: "POST",
    path: "/api/student/intake",
    request: {
      contentType: "multipart/form-data",
      fields: {
        sessionId: "string (required)",
        candidateName: "string (optional)",
        targetRole: "string (required)",
        preferredLanguage: "javascript | c | c++ | python (required)",
        resumeFile: "file (required, PDF only)",
        jdFile: "file (optional, PDF or text/plain)",
        jdText: "string (optional if jdFile provided)",
      },
    },
    response: {
      sessionId: "string",
      privacy: {
        retention: "ephemeral_until_feedback_returned",
      },
      profile: {
        targetRole: "string",
        preferredLanguage: "string",
        skillSignals: "string[]",
        overlapSignals: "string[]",
      },
      interviewPlan: {
        totalTheoryQuestions: "number",
        hasCodingRound: "boolean",
      },
    },
  },
  interviewNext: {
    method: "POST",
    path: "/api/student/interview/next",
    request: {
      sessionId: "string (required)",
      conversation:
        "Array<{ role: ai|user, content: string }> (required, may be empty for first turn)",
    },
    response: {
      stage: "theory_round | coding_round | code_followup_round | wrapup",
      reply: "string",
      hints: "string[]",
    },
  },
  codeSubmit: {
    method: "POST",
    path: "/api/student/code/submit",
    request: {
      sessionId: "string (required)",
      language: "javascript | c | c++ | python (required)",
      promptTitle: "string (required)",
      code: "string (required)",
      candidateNotes: "string (optional)",
    },
    response: {
      summary: "string",
      analysis: {
        correctnessApproachEstimated: "string",
        structure: "string",
        readability: "string",
        complexityReasoning: "string",
        edgeCaseAwareness: "string",
      },
      followUpQuestions: "string[]",
      execution: {
        attempted: false,
        note: "Code execution is intentionally disabled. Static analysis only.",
      },
    },
  },
  evaluate: {
    method: "POST",
    path: "/api/student/evaluate",
    request: {
      sessionId: "string (required)",
      conversation: "Array<{ role: ai|user, content: string }> (required)",
    },
    response: {
      sessionId: "string",
      explainability: {
        dimensions: [
          {
            key: "string",
            label: "string",
            score: "number (1-5)",
            whyThisScore: "string",
            evidence: "string[]",
            evidenceType: "response | code | mixed",
          },
        ],
      },
      overallReadiness: {
        score: "number (1-5)",
        verdict: "ready_soon | needs_practice | foundational_work_needed",
        summary: "string",
      },
      improvementRoadmap: [
        {
          priority: "number",
          focusArea: "string",
          action: "string",
          why: "string",
          practiceTask: "string",
        },
      ],
      evidenceSnippets: {
        responseEvidence: "string[]",
        codeEvidence: "string[]",
      },
      privacy: {
        deletedAfterResponse: true,
      },
    },
  },
};

function hasNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validateSessionId(sessionId) {
  if (!hasNonEmptyString(sessionId)) {
    return "Invalid input. sessionId must be a non-empty string.";
  }
  return null;
}

function validatePreferredLanguage(language) {
  if (!hasNonEmptyString(language)) {
    return "Invalid input. preferredLanguage must be provided.";
  }

  if (!SUPPORTED_LANGUAGES.includes(language.toLowerCase())) {
    return `Invalid input. preferredLanguage must be one of: ${SUPPORTED_LANGUAGES.join(", ")}.`;
  }

  return null;
}

function validateRoleConversation(conversation, { allowEmpty = false } = {}) {
  if (!Array.isArray(conversation)) {
    return "Invalid input. conversation must be an array of messages.";
  }

  if (!allowEmpty && conversation.length === 0) {
    return "Invalid input. conversation must be a non-empty array of messages.";
  }

  const invalidMessage = conversation.find(
    (message) =>
      !message ||
      typeof message !== "object" ||
      (message.role !== "ai" && message.role !== "user") ||
      !hasNonEmptyString(message.content),
  );

  if (invalidMessage) {
    return "Invalid conversation format. Each message must include role (ai|user) and non-empty content.";
  }

  return null;
}

function validateIntakePayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Invalid input. request body must be a JSON object.";
  }

  const sessionIdError = validateSessionId(payload.sessionId);
  if (sessionIdError) {
    return sessionIdError;
  }

  if (!hasNonEmptyString(payload.targetRole)) {
    return "Invalid input. targetRole must be a non-empty string.";
  }

  const languageError = validatePreferredLanguage(payload.preferredLanguage);
  if (languageError) {
    return languageError;
  }

  const resume = payload.resume;
  if (!resume || typeof resume !== "object" || Array.isArray(resume)) {
    return "Invalid input. resume must be an object with source and content.";
  }

  if (
    !SUPPORTED_RESUME_SOURCES.includes(
      String(resume.source || "").toLowerCase(),
    )
  ) {
    return "Invalid input. resume.source must be pdf.";
  }

  if (!hasNonEmptyString(resume.content)) {
    return "Invalid input. resume.content must be a non-empty string.";
  }

  if (resume.content.length > MAX_EXTRACTED_TEXT_LENGTH) {
    return `Invalid input. resume.content exceeds ${MAX_EXTRACTED_TEXT_LENGTH} characters.`;
  }

  const jobDescription = payload.jobDescription;
  if (
    !jobDescription ||
    typeof jobDescription !== "object" ||
    Array.isArray(jobDescription)
  ) {
    return "Invalid input. jobDescription must be an object with source and content.";
  }

  if (
    !SUPPORTED_JD_SOURCES.includes(
      String(jobDescription.source || "").toLowerCase(),
    )
  ) {
    return "Invalid input. jobDescription.source must be either pdf or text.";
  }

  if (!hasNonEmptyString(jobDescription.content)) {
    return "Invalid input. jobDescription.content must be a non-empty string.";
  }

  if (jobDescription.content.length > MAX_EXTRACTED_TEXT_LENGTH) {
    return `Invalid input. jobDescription.content exceeds ${MAX_EXTRACTED_TEXT_LENGTH} characters.`;
  }

  return null;
}

function validateInterviewNextPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Invalid input. request body must be a JSON object.";
  }

  const sessionIdError = validateSessionId(payload.sessionId);
  if (sessionIdError) {
    return sessionIdError;
  }

  // First interview turn is bootstrapped with an empty conversation.
  return validateRoleConversation(payload.conversation, { allowEmpty: true });
}

function validateCodeSubmissionPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Invalid input. request body must be a JSON object.";
  }

  const sessionIdError = validateSessionId(payload.sessionId);
  if (sessionIdError) {
    return sessionIdError;
  }

  const languageError = validatePreferredLanguage(payload.language);
  if (languageError) {
    return languageError.replace("preferredLanguage", "language");
  }

  if (!hasNonEmptyString(payload.promptTitle)) {
    return "Invalid input. promptTitle must be a non-empty string.";
  }

  if (!hasNonEmptyString(payload.code)) {
    return "Invalid input. code must be a non-empty string.";
  }

  return null;
}

function validateEvaluationPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return "Invalid input. request body must be a JSON object.";
  }

  const sessionIdError = validateSessionId(payload.sessionId);
  if (sessionIdError) {
    return sessionIdError;
  }

  return validateRoleConversation(payload.conversation);
}

module.exports = {
  SUPPORTED_LANGUAGES,
  MAX_EXTRACTED_TEXT_LENGTH,
  STUDENT_API_CONTRACTS,
  validateIntakePayload,
  validateInterviewNextPayload,
  validateCodeSubmissionPayload,
  validateEvaluationPayload,
};
