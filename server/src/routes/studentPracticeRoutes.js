const express = require("express");
const multer = require("multer");
const {
  STUDENT_API_CONTRACTS,
  validateIntakePayload,
  validateInterviewNextPayload,
  validateCodeSubmissionPayload,
  validateEvaluationPayload,
} = require("../utils/studentPracticeValidation");
const {
  createIntakeProfile,
  generateStudentInterviewTurn,
  analyzeCodeSubmission,
  buildFinalStudentEvaluation,
} = require("../services/studentPracticeService");
const {
  buildIntakePayloadFromUpload,
} = require("../utils/studentIntakeParser");
const {
  upsertStudentSession,
  getStudentSession,
  deleteStudentSession,
  getStudentPrivacyConfig,
} = require("../utils/studentPracticeSessionStore");
const { logInfo, logError } = require("../utils/logger");

const router = express.Router();

const intakeUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 3 * 1024 * 1024,
    files: 2,
    fields: 8,
    fieldSize: 200 * 1024,
  },
});

function validationError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  error.expose = true;
  return error;
}

function notFoundError(message) {
  const error = new Error(message);
  error.statusCode = 404;
  error.expose = true;
  return error;
}

function maskSessionId(sessionId) {
  return String(sessionId || "").slice(0, 8) || "unknown";
}

function attachCleanupAfterResponse(res, sessionId) {
  const config = getStudentPrivacyConfig();
  if (!config.deleteAfterFeedback) {
    return;
  }

  let cleaned = false;
  const runCleanup = () => {
    if (cleaned) {
      return;
    }
    cleaned = true;
    deleteStudentSession(sessionId);
  };

  res.once("finish", () => {
    if (res.statusCode >= 200 && res.statusCode < 400) {
      runCleanup();
    }
  });

  // Defensive cleanup on unexpected connection close after feedback write attempt.
  res.once("close", runCleanup);
}

router.get("/contracts", (_req, res) => {
  const config = getStudentPrivacyConfig();
  return res.status(200).json({
    mode: "student_practice",
    version: "phase-7",
    privacyLifecycle: {
      deleteAfterFeedback: config.deleteAfterFeedback,
      deleteOnEvaluateError: config.deleteOnEvaluateError,
      abandonedSessionTtlMs: config.abandonedSessionTtlMs,
    },
    contracts: STUDENT_API_CONTRACTS,
  });
});

router.post(
  "/intake",
  (req, res, next) => {
    intakeUpload.fields([
      { name: "resumeFile", maxCount: 1 },
      { name: "jdFile", maxCount: 1 },
    ])(req, res, (error) => {
      if (!error) {
        return next();
      }

      if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
          return next(
            validationError(
              "File too large. Max allowed file size is 3MB per file.",
            ),
          );
        }

        return next(validationError(`Upload error: ${error.message}`));
      }

      return next(error);
    });
  },
  async (req, res, next) => {
    try {
      const payload = await buildIntakePayloadFromUpload({
        body: req.body,
        files: req.files,
      });

      const validationErrorMessage = validateIntakePayload(payload);
      if (validationErrorMessage) {
        throw validationError(validationErrorMessage);
      }

      const profile = createIntakeProfile(payload);
      upsertStudentSession(payload.sessionId, {
        profile,
        conversation: [],
        codeSubmission: null,
        stageState: {
          theoryAsked: 0,
          codingAsked: false,
          codeFollowupsAsked: 0,
        },
      });

      logInfo("Student intake accepted", {
        sessionId: maskSessionId(payload.sessionId),
      });

      return res.status(200).json({
        sessionId: payload.sessionId,
        profile: {
          candidateName: profile.candidateName,
          targetRole: profile.targetRole,
          preferredLanguage: profile.preferredLanguage,
          skillSignals: profile.skillSignals,
          overlapSignals: profile.overlapSignals,
          normalizedContext: profile.normalizedContext,
        },
        interviewPlan: profile.interviewPlan,
        readinessSummary: profile.normalizedContext.readinessSummary,
        privacy: {
          retention: "ephemeral_until_feedback_returned",
          dataPolicy: "no_permanent_retention_after_feedback",
        },
      });
    } catch (error) {
      logError("Student intake failed", error, {
        sessionId: maskSessionId(req?.body?.sessionId),
      });
      return next(error);
    }
  },
);

router.post("/interview/next", async (req, res, next) => {
  try {
    const validationErrorMessage = validateInterviewNextPayload(req.body);
    if (validationErrorMessage) {
      throw validationError(validationErrorMessage);
    }

    const payload = req.body;
    const existing = getStudentSession(payload.sessionId);
    if (!existing) {
      throw notFoundError(
        "Student session not found. Submit /api/student/intake first.",
      );
    }

    const nextTurn = await generateStudentInterviewTurn({
      conversation: payload.conversation,
      profile: existing.profile,
      session: existing,
      apiKey: req.app.locals.groqApiKey,
      model: req.app.locals.groqModel,
      sessionId: payload.sessionId,
    });

    upsertStudentSession(payload.sessionId, {
      ...existing,
      conversation: payload.conversation,
      stage: nextTurn.stage,
      stageState: nextTurn.state,
    });

    return res.status(200).json({
      sessionId: payload.sessionId,
      stage: nextTurn.stage,
      reply: nextTurn.reply,
      hints: nextTurn.hints,
      questionPack: nextTurn.questionPack,
    });
  } catch (error) {
    logError("Student interview next-step failed", error, {
      sessionId: maskSessionId(req?.body?.sessionId),
    });
    return next(error);
  }
});

router.post("/code/submit", async (req, res, next) => {
  try {
    const validationErrorMessage = validateCodeSubmissionPayload(req.body);
    if (validationErrorMessage) {
      throw validationError(validationErrorMessage);
    }

    const payload = req.body;
    const existing = getStudentSession(payload.sessionId);
    if (!existing) {
      throw notFoundError(
        "Student session not found. Submit /api/student/intake first.",
      );
    }

    const codeAnalysis = analyzeCodeSubmission(payload);

    upsertStudentSession(payload.sessionId, {
      ...existing,
      codeSubmission: {
        language: payload.language,
        promptTitle: payload.promptTitle,
        code: payload.code,
        candidateNotes: payload.candidateNotes || null,
        analysis: codeAnalysis.analysis,
      },
      stage: "code_followup_round",
    });

    return res.status(200).json({
      sessionId: payload.sessionId,
      ...codeAnalysis,
    });
  } catch (error) {
    logError("Student code submission analysis failed", error, {
      sessionId: maskSessionId(req?.body?.sessionId),
    });
    return next(error);
  }
});

router.post("/evaluate", async (req, res, next) => {
  try {
    const validationErrorMessage = validateEvaluationPayload(req.body);
    if (validationErrorMessage) {
      throw validationError(validationErrorMessage);
    }

    const payload = req.body;
    const existing = getStudentSession(payload.sessionId);
    if (!existing) {
      throw notFoundError(
        "Student session not found. Submit /api/student/intake first.",
      );
    }

    const evaluation = buildFinalStudentEvaluation({
      sessionId: payload.sessionId,
      conversation: payload.conversation,
      codeSubmission: existing.codeSubmission,
      profile: existing.profile,
    });

    attachCleanupAfterResponse(res, payload.sessionId);

    return res.status(200).json({
      ...evaluation,
      privacy: {
        ...evaluation.privacy,
        deletedAfterResponse: getStudentPrivacyConfig().deleteAfterFeedback,
      },
    });
  } catch (error) {
    const sessionId = req?.body?.sessionId;
    const config = getStudentPrivacyConfig();
    if (sessionId && config.deleteOnEvaluateError) {
      deleteStudentSession(sessionId);
    }
    logError("Student evaluation failed", error, {
      sessionId: maskSessionId(sessionId),
      cleanupApplied: Boolean(sessionId && config.deleteOnEvaluateError),
    });
    return next(error);
  }
});

module.exports = router;
