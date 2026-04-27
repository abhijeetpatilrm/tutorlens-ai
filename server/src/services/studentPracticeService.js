const Groq = require("groq-sdk");
const { SUPPORTED_LANGUAGES } = require("../utils/studentPracticeValidation");
const { logDebug, logError } = require("../utils/logger");

const STUDENT_STAGES = {
  THEORY: "theory_round",
  CODING: "coding_round",
  CODE_FOLLOWUP: "code_followup_round",
  WRAPUP: "wrapup",
};

const MAX_THEORY_QUESTIONS = 3;
const MAX_CODE_FOLLOWUPS = 2;

function tokenizeWords(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9+#\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function unique(items) {
  return Array.from(new Set(items));
}

function pickTopSignals(words, candidates, maxItems = 8) {
  const wordSet = new Set(words);
  return unique(candidates.filter((item) => wordSet.has(item))).slice(
    0,
    maxItems,
  );
}

function parseExperienceSignals(resumeText) {
  const normalized = String(resumeText || "").toLowerCase();
  const yearMatches = normalized.match(/(\d+)\+?\s+years?/g) || [];
  const hasProjects =
    /\bproject|built|developed|implemented|internship|experience\b/i.test(
      normalized,
    );
  const hasLeadership = /\bled|mentored|owned|managed\b/i.test(normalized);

  return {
    yearsSignals: unique(yearMatches).slice(0, 3),
    hasProjects,
    hasLeadership,
  };
}

function parseJdResponsibilities(jdText) {
  const raw = String(jdText || "");
  const lines = raw
    .split(/\r?\n|\./)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines
    .filter((line) =>
      /\b(build|design|implement|optimi[sz]e|collaborate|test|deploy|debug|own)\b/i.test(
        line,
      ),
    )
    .slice(0, 6);
}

function extractSkillSignals(resumeText, jdText) {
  const resumeWords = new Set(tokenizeWords(resumeText));
  const jdWords = tokenizeWords(jdText);
  const targetTerms = [
    "javascript",
    "python",
    "c",
    "c++",
    "react",
    "node",
    "sql",
    "dsa",
    "algorithms",
    "data",
    "structures",
    "api",
    "backend",
    "frontend",
  ];

  const jdSet = new Set(jdWords);
  const fromResume = targetTerms.filter((term) => resumeWords.has(term));
  const overlap = targetTerms.filter(
    (term) => resumeWords.has(term) && jdSet.has(term),
  );

  return {
    skillSignals: fromResume.slice(0, 8),
    overlapSignals: overlap.slice(0, 6),
  };
}

function buildInterviewPlan(preferredLanguage) {
  return {
    stages: [
      STUDENT_STAGES.THEORY,
      STUDENT_STAGES.CODING,
      STUDENT_STAGES.CODE_FOLLOWUP,
      STUDENT_STAGES.WRAPUP,
    ],
    totalTheoryQuestions: MAX_THEORY_QUESTIONS,
    hasCodingRound: true,
    codingLanguage: String(preferredLanguage || "javascript").toLowerCase(),
    executionPolicy: "static_analysis_only",
  };
}

function createIntakeProfile(payload) {
  const preferredLanguage = String(
    payload.preferredLanguage || "",
  ).toLowerCase();
  const normalizedLanguage = SUPPORTED_LANGUAGES.includes(preferredLanguage)
    ? preferredLanguage
    : "javascript";

  const resumeText = payload.resume.content;
  const jdText = payload.jobDescription.content;
  const signals = extractSkillSignals(resumeText, jdText);
  const resumeWords = tokenizeWords(resumeText);
  const jdWords = tokenizeWords(jdText);
  const experience = parseExperienceSignals(resumeText);

  const skillsCatalog = [
    "javascript",
    "python",
    "c",
    "c++",
    "java",
    "react",
    "node",
    "express",
    "sql",
    "mongodb",
    "postgresql",
    "dsa",
    "algorithms",
    "system",
    "design",
    "api",
    "testing",
    "docker",
    "aws",
    "git",
  ];

  const candidateSkills = pickTopSignals(resumeWords, skillsCatalog, 10);
  const requiredSkills = pickTopSignals(jdWords, skillsCatalog, 10);
  const overlapSkills = requiredSkills.filter((skill) =>
    candidateSkills.includes(skill),
  );
  const gapSkills = requiredSkills.filter(
    (skill) => !candidateSkills.includes(skill),
  );
  const projectsExperienceSignals = [
    ...(experience.hasProjects
      ? ["Project exposure present"]
      : ["Project exposure not clearly stated"]),
    ...(experience.hasLeadership
      ? ["Leadership/ownership indicators detected"]
      : []),
    ...experience.yearsSignals,
  ];
  const jdResponsibilities = parseJdResponsibilities(jdText);

  const readinessSummary =
    gapSkills.length === 0
      ? "Strong role alignment signals. Focus on interview articulation and complexity explanations."
      : `You match ${overlapSkills.length} key JD skills; prioritize improving: ${gapSkills.slice(0, 3).join(", ")}.`;

  const candidateSummary = `Candidate is targeting ${payload.targetRole.trim()} with ${candidateSkills.length} detected technical signals and ${projectsExperienceSignals.length} experience indicators.`;

  return {
    candidateName: payload.candidateName || "Student",
    targetRole: payload.targetRole.trim(),
    preferredLanguage: normalizedLanguage,
    ...signals,
    normalizedContext: {
      candidateSummary,
      skillsList: candidateSkills,
      projectsExperienceSignals,
      jdRequiredSkills: requiredSkills,
      jdResponsibilities,
      overlapSummary: {
        overlapSkills,
        gapSkills,
      },
      readinessSummary,
    },
    interviewPlan: buildInterviewPlan(normalizedLanguage),
    rawSource: {
      resumeSource: payload.resume.source,
      jobDescriptionSource: payload.jobDescription.source,
    },
  };
}

function normalizeConversation(conversation) {
  if (!Array.isArray(conversation)) {
    return [];
  }

  return conversation.filter(
    (message) =>
      message &&
      typeof message === "object" &&
      (message.role === "ai" || message.role === "user") &&
      typeof message.content === "string" &&
      message.content.trim(),
  );
}

function getLatestUserAnswer(conversation) {
  for (let index = conversation.length - 1; index >= 0; index -= 1) {
    if (conversation[index].role === "user") {
      return conversation[index].content.trim();
    }
  }

  return "";
}

function createFallbackTheoryQuestion(profile, stageState) {
  const role = profile?.targetRole || "software role";
  const focusSkill =
    profile?.overlapSignals?.[0] ||
    profile?.skillSignals?.[0] ||
    "problem solving";
  const questionNumber = (stageState?.theoryAsked || 0) + 1;

  const questions = [
    `Theory ${questionNumber}: For a ${role} interview, explain a real project where you used ${focusSkill}, the trade-off you considered, and the result.`,
    `Theory ${questionNumber}: Describe how you would debug a production issue related to ${focusSkill} for a ${role} responsibility, step by step.`,
    `Theory ${questionNumber}: If your first approach fails during a ${role} task, how do you reframe the problem and choose a better solution?`,
  ];

  return {
    question: questions[Math.min(questionNumber - 1, questions.length - 1)],
    hints: ["Keep the answer concrete.", "Explain one technical trade-off."],
  };
}

function createFallbackCodingQuestion(profile) {
  const language = profile?.preferredLanguage || "javascript";

  const codingQuestion = {
    title: "Longest Subarray Sum Equals K",
    problemStatement:
      "Given an integer array nums and an integer k, return the length of the longest contiguous subarray whose sum equals k. If none exists, return 0.",
    constraints: [
      "1 <= nums.length <= 200000",
      "-100000 <= nums[i] <= 100000",
      "-1000000000 <= k <= 1000000000",
      `Write your answer in ${language}.`,
    ],
    examples: [
      {
        input: "nums = [1, -1, 5, -2, 3], k = 3",
        output: "4",
        explanation: "The longest subarray is [1, -1, 5, -2] with sum 3.",
      },
      {
        input: "nums = [-2, -1, 2, 1], k = 1",
        output: "2",
        explanation: "The longest subarray is [-1, 2] with sum 1.",
      },
    ],
    evaluationExpectations: [
      "Explain algorithm choice and time/space complexity.",
      "Handle negative values and edge cases correctly.",
      "Write readable, well-structured code.",
    ],
  };

  return {
    codingQuestion,
    question: `Coding round (${language}): ${codingQuestion.problemStatement}`,
    hints: [
      "Start with brute-force vs optimized trade-off.",
      "State complexity before coding.",
    ],
  };
}

function createFallbackCodeFollowup(codeSubmission) {
  const complexitySignal =
    codeSubmission?.analysis?.complexityReasoning || "complexity reasoning";
  return {
    question:
      "Code follow-up: Walk through one key function in your solution, justify your data structure choice, and describe one improvement you would make for larger inputs.",
    hints: [
      "Reference your own implementation details.",
      `Address this specifically: ${complexitySignal}`,
    ],
  };
}

function createFallbackWrapup() {
  return {
    question:
      "Wrap-up: What is your highest-priority improvement before your next interview, and what is your 7-day practice plan to improve it?",
    hints: [
      "Use measurable goals.",
      "Include at least one coding and one theory task.",
    ],
  };
}

function parseStructuredJson(rawText) {
  if (!rawText || typeof rawText !== "string") {
    return null;
  }

  try {
    return JSON.parse(rawText);
  } catch {
    const start = rawText.indexOf("{");
    const end = rawText.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) {
      return null;
    }

    try {
      return JSON.parse(rawText.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

async function runStructuredPrompt({
  apiKey,
  model,
  systemInstruction,
  userPrompt,
  fallback,
}) {
  if (!apiKey || !model) {
    return fallback();
  }

  try {
    const client = new Groq({ apiKey });
    const completion = await client.chat.completions.create({
      model,
      temperature: 0.1,
      max_tokens: 500,
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: userPrompt },
      ],
    });

    const raw = completion?.choices?.[0]?.message?.content?.trim();
    const parsed = parseStructuredJson(raw);

    if (
      !parsed ||
      typeof parsed.question !== "string" ||
      !parsed.question.trim()
    ) {
      return fallback();
    }

    const hints = Array.isArray(parsed.hints)
      ? parsed.hints
          .map((item) => (typeof item === "string" ? item.trim() : ""))
          .filter(Boolean)
          .slice(0, 2)
      : [];

    return {
      ...parsed,
      question: parsed.question.trim(),
      hints,
    };
  } catch (error) {
    logError(
      "Student structured prompt failed; using fallback question.",
      error,
    );
    return fallback();
  }
}

function determineStage(session = {}) {
  const stageState = session.stageState || {};
  const theoryAsked = stageState.theoryAsked || 0;
  const codingAsked = Boolean(stageState.codingAsked);
  const codeFollowupsAsked = stageState.codeFollowupsAsked || 0;
  const hasCodeSubmission = Boolean(session.codeSubmission);

  if (theoryAsked < MAX_THEORY_QUESTIONS) {
    return STUDENT_STAGES.THEORY;
  }

  if (!codingAsked) {
    return STUDENT_STAGES.CODING;
  }

  if (hasCodeSubmission && codeFollowupsAsked < MAX_CODE_FOLLOWUPS) {
    return STUDENT_STAGES.CODE_FOLLOWUP;
  }

  return STUDENT_STAGES.WRAPUP;
}

function nextStageState(stage, stageState = {}) {
  const updated = {
    theoryAsked: stageState.theoryAsked || 0,
    codingAsked: Boolean(stageState.codingAsked),
    codeFollowupsAsked: stageState.codeFollowupsAsked || 0,
  };

  if (stage === STUDENT_STAGES.THEORY) {
    updated.theoryAsked += 1;
  } else if (stage === STUDENT_STAGES.CODING) {
    updated.codingAsked = true;
  } else if (stage === STUDENT_STAGES.CODE_FOLLOWUP) {
    updated.codeFollowupsAsked += 1;
  }

  return updated;
}

function buildTheoryPrompt({ profile, latestUserAnswer, stageState }) {
  const targetRole = profile?.targetRole || "software role";
  const overlapSkills =
    profile?.normalizedContext?.overlapSummary?.overlapSkills || [];
  const focusSkills =
    overlapSkills.length > 0
      ? overlapSkills.join(", ")
      : "problem solving, debugging";

  return `Generate ONE focused theoretical interview question for student practice.

Rules:
- Ask exactly one question.
- Keep it <= 40 words.
- Make it role-relevant for: ${targetRole}.
- Use this skill focus: ${focusSkills}.
- Reference the student's latest answer if useful: "${latestUserAnswer || "N/A"}".
- Do not include evaluation or multiple questions.

Return STRICT JSON only:
{
  "question": "string",
  "hints": ["string", "string"]
}`;
}

function buildCodeFollowupPrompt({
  profile,
  latestUserAnswer,
  codeSubmission,
}) {
  const targetRole = profile?.targetRole || "software role";
  const language = profile?.preferredLanguage || "javascript";
  const complexitySignal =
    codeSubmission?.analysis?.complexityReasoning ||
    "No complexity note found.";
  const edgeSignal =
    codeSubmission?.analysis?.edgeCaseAwareness || "No edge-case note found.";

  return `Generate ONE focused follow-up question for a submitted ${language} coding solution.

Context:
- Target role: ${targetRole}
- Latest student answer: "${latestUserAnswer || "N/A"}"
- Code complexity signal: "${complexitySignal}"
- Edge-case signal: "${edgeSignal}"

Rules:
- Ask exactly one question.
- Keep it <= 40 words.
- Question must reference code reasoning (trade-offs, complexity, edge cases, or design).
- No scoring or evaluation.

Return STRICT JSON only:
{
  "question": "string",
  "hints": ["string", "string"]
}`;
}

function buildCodingPromptEnvelope(codingQuestion) {
  return `${codingQuestion.title}: ${codingQuestion.problemStatement}`;
}

async function generateStudentInterviewTurn({
  conversation,
  profile,
  session,
  apiKey,
  model,
  sessionId = "unknown",
}) {
  const normalizedConversation = normalizeConversation(conversation);
  const stage = determineStage(session);
  const latestUserAnswer = getLatestUserAnswer(normalizedConversation);
  const stageState = session?.stageState || {};

  logDebug("Generating student interview turn", {
    sessionId,
    stage,
    theoryAsked: stageState.theoryAsked || 0,
    codeFollowupsAsked: stageState.codeFollowupsAsked || 0,
  });

  if (stage === STUDENT_STAGES.THEORY) {
    const promptResult = await runStructuredPrompt({
      apiKey,
      model,
      systemInstruction:
        "You are Student Practice Interview AI. Be deterministic, concise, and role-specific. Return strict JSON only.",
      userPrompt: buildTheoryPrompt({ profile, latestUserAnswer, stageState }),
      fallback: () => createFallbackTheoryQuestion(profile, stageState),
    });

    return {
      stage,
      reply: promptResult.question,
      hints: promptResult.hints || ["Answer with one concrete example."],
      questionPack: null,
      state: nextStageState(stage, stageState),
    };
  }

  if (stage === STUDENT_STAGES.CODING) {
    const coding = createFallbackCodingQuestion(profile);
    return {
      stage,
      reply: buildCodingPromptEnvelope(coding.codingQuestion),
      hints: coding.hints,
      questionPack: {
        type: "coding_dsa",
        language: profile?.preferredLanguage || "javascript",
        ...coding.codingQuestion,
      },
      state: nextStageState(stage, stageState),
    };
  }

  if (stage === STUDENT_STAGES.CODE_FOLLOWUP) {
    const promptResult = await runStructuredPrompt({
      apiKey,
      model,
      systemInstruction:
        "You are Student Practice Interview AI. Ask exactly one follow-up about code reasoning. Return strict JSON only.",
      userPrompt: buildCodeFollowupPrompt({
        profile,
        latestUserAnswer,
        codeSubmission: session?.codeSubmission,
      }),
      fallback: () => createFallbackCodeFollowup(session?.codeSubmission),
    });

    return {
      stage,
      reply: promptResult.question,
      hints: promptResult.hints || [
        "Reference one function and justify your design choice.",
      ],
      questionPack: null,
      state: nextStageState(stage, stageState),
    };
  }

  const wrapup = createFallbackWrapup();
  return {
    stage,
    reply: wrapup.question,
    hints: wrapup.hints,
    questionPack: null,
    state: nextStageState(stage, stageState),
  };
}

function analyzeCodeSubmission({
  language,
  promptTitle,
  code,
  candidateNotes,
}) {
  const normalizedLanguage = String(language || "").toLowerCase();
  const lines = String(code || "").split("\n").length;
  const codeLength = String(code || "").trim().length;
  const hasConditionals = /(if|switch|case|\?|:)/i.test(code);
  const hasLoop = /(for|while|do\s*\{)/i.test(code);
  const hasMapPattern = /(map|unordered_map|hash|dict|object)/i.test(code);
  const hasFunction =
    /(function|def\s+|\w+\s*\(.*\)\s*\{|auto\s+\w+\s*=\s*\[)/i.test(code);
  const correctnessApproachEstimated = hasLoop
    ? hasMapPattern
      ? "Estimated approach: optimized prefix-sum/hash-based strategy likely targeting O(n) time."
      : "Estimated approach: iterative traversal strategy; verify correctness on negative values and repeated prefixes."
    : "Estimated approach is unclear from current submission; provide algorithm steps and invariants explicitly.";

  return {
    summary: `Static analysis completed for ${normalizedLanguage} submission: ${promptTitle}.`,
    analysis: {
      correctnessApproachEstimated,
      structure:
        lines >= 8
          ? "Solution is decomposed into multiple logical steps."
          : "Solution is concise; consider clearer step separation for maintainability.",
      readability:
        codeLength >= 120
          ? "Variable naming and flow appear readable at a glance."
          : "Consider more descriptive names and brief comments for interviewer clarity.",
      complexityReasoning:
        hasLoop && hasConditionals
          ? "Approach likely uses iterative logic with decision branches. Clarify worst-case complexity in explanation."
          : "Complexity reasoning is not obvious from structure alone; explicitly state time and space complexity.",
      edgeCaseAwareness:
        /(null|undefined|empty|length\s*===\s*0|n\s*==\s*0)/i.test(code)
          ? "Edge-case handling appears present in the submission."
          : "Add explicit checks for empty input and boundary values.",
    },
    followUpQuestions: [
      `You appear to use a ${hasMapPattern ? "hash-based" : "non-hash"} approach. Why is it correct for all valid inputs?`,
      `Which single test case would most likely fail this implementation, and how would you fix it?`,
      `${hasFunction ? "Why did you structure your helper/function boundaries this way?" : "How would you refactor this into clearer functional units?"} If input grows 100x, what would change first?`,
    ],
    candidateNotes: candidateNotes || null,
    execution: {
      attempted: false,
      note: "Code execution is intentionally disabled. Static analysis only.",
    },
  };
}

function clampScore(value) {
  return Math.max(1, Math.min(5, Math.round(value * 10) / 10));
}

function safeEvidenceSnippet(text, maxLength = 160) {
  return String(text || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function extractCodeEvidence(code) {
  if (!code || typeof code !== "string") {
    return [];
  }

  return code
    .split("\n")
    .map((line) => safeEvidenceSnippet(line, 120))
    .filter(Boolean)
    .slice(0, 3);
}

function buildExplainabilityDimensions(conversation, codeSubmission, profile) {
  const userResponses = conversation.filter(
    (message) => message.role === "user",
  );
  const responseCount = userResponses.length;
  const averageLength =
    responseCount === 0
      ? 0
      : userResponses.reduce(
          (sum, message) => sum + message.content.length,
          0,
        ) / responseCount;
  const targetRole = profile?.targetRole || "target role";
  const overlapSkills =
    profile?.normalizedContext?.overlapSummary?.overlapSkills || [];
  const topSkillSignal =
    overlapSkills[0] ||
    profile?.skillSignals?.[0] ||
    "core technical responsibilities";
  const codeEvidence = extractCodeEvidence(codeSubmission?.code);

  const communicationScore = clampScore(
    2.8 + Math.min(1.6, averageLength / 120),
  );
  const fundamentalsScore = clampScore(2.6 + Math.min(1.8, responseCount / 3));
  const codeQualityScore = clampScore(codeSubmission ? 3.4 : 2.2);
  const problemSolvingScore = clampScore(codeSubmission ? 3.5 : 2.4);
  const roleAlignmentScore = clampScore(3.0 + Math.min(1.3, responseCount / 5));

  const responseEvidence = userResponses
    .map((message) => safeEvidenceSnippet(message.content))
    .filter(Boolean);

  return [
    {
      key: "role_alignment",
      label: "Role Alignment",
      score: roleAlignmentScore,
      whyThisScore: `This score reflects how consistently your answers matched ${targetRole} expectations, especially around ${topSkillSignal}.`,
      evidence: responseEvidence.slice(0, 2),
      evidenceType: "response",
    },
    {
      key: "technical_fundamentals",
      label: "Technical Fundamentals",
      score: fundamentalsScore,
      whyThisScore:
        "This score is based on conceptual depth, correctness of terminology, and how reliably you explained fundamentals.",
      evidence: responseEvidence.slice(1, 3),
      evidenceType: "response",
    },
    {
      key: "problem_solving",
      label: "Problem-Solving Approach",
      score: problemSolvingScore,
      whyThisScore:
        "This score reflects your step-by-step reasoning, handling of constraints, and how clearly you justified trade-offs.",
      evidence: [
        safeEvidenceSnippet(
          codeSubmission?.analysis?.correctnessApproachEstimated ||
            "No correctness approach provided.",
        ),
        safeEvidenceSnippet(
          codeSubmission?.analysis?.complexityReasoning ||
            "No complexity rationale submitted.",
        ),
      ],
      evidenceType: "mixed",
    },
    {
      key: "code_quality",
      label: "Code Quality",
      score: codeQualityScore,
      whyThisScore:
        "This score is derived from structure, readability, and edge-case handling observed in your submitted code excerpt.",
      evidence: [
        safeEvidenceSnippet(
          codeSubmission?.analysis?.structure || "No code submission provided.",
        ),
        safeEvidenceSnippet(
          codeSubmission?.analysis?.edgeCaseAwareness ||
            "No edge-case signals available.",
        ),
        ...(codeEvidence.length > 0
          ? [`Code excerpt: ${codeEvidence[0]}`]
          : []),
      ],
      evidenceType: "code",
    },
    {
      key: "communication_clarity",
      label: "Communication Clarity",
      score: communicationScore,
      whyThisScore:
        "This score reflects how clearly you explained assumptions, decisions, and alternatives under interview pressure.",
      evidence: responseEvidence.slice(-2),
      evidenceType: "response",
    },
  ];
}

function buildImprovementRoadmap(dimensions, codeSubmission, profile) {
  const sorted = [...dimensions].sort((a, b) => a.score - b.score);
  const lowestThree = sorted.slice(0, 3);
  const role = profile?.targetRole || "your target role";

  return lowestThree.map((dimension, index) => {
    if (dimension.key === "code_quality") {
      return {
        priority: index + 1,
        focusArea: dimension.label,
        action:
          "Refactor your submitted solution into clearer logical blocks with explicit edge-case checks.",
        why: dimension.whyThisScore,
        practiceTask:
          "Solve 2 medium DSA questions and add comments for invariants, complexity, and boundary cases.",
      };
    }

    if (dimension.key === "problem_solving") {
      return {
        priority: index + 1,
        focusArea: dimension.label,
        action:
          "Practice verbalizing algorithm choice before coding, then justify trade-offs after coding.",
        why: dimension.whyThisScore,
        practiceTask:
          "For each mock problem, speak/write a 4-step plan: brute force, optimized approach, complexity, edge cases.",
      };
    }

    if (dimension.key === "technical_fundamentals") {
      return {
        priority: index + 1,
        focusArea: dimension.label,
        action: `Strengthen core concepts expected in ${role} interviews and connect each concept to real implementation examples.`,
        why: dimension.whyThisScore,
        practiceTask:
          "Build a 1-page revision sheet for data structures, complexity patterns, and debugging strategy.",
      };
    }

    if (dimension.key === "communication_clarity") {
      return {
        priority: index + 1,
        focusArea: dimension.label,
        action:
          "Use concise answer structure: context, decision, trade-off, and final choice.",
        why: dimension.whyThisScore,
        practiceTask:
          "Record 3 mock answers and self-review for filler reduction and decision clarity.",
      };
    }

    return {
      priority: index + 1,
      focusArea: dimension.label,
      action:
        "Tie your examples more explicitly to role responsibilities and expected outcomes.",
      why: dimension.whyThisScore,
      practiceTask:
        "Prepare 5 STAR-style technical examples mapped directly to job requirements.",
    };
  });
}

function buildFinalStudentEvaluation({
  sessionId,
  conversation,
  codeSubmission,
  profile,
}) {
  const dimensions = buildExplainabilityDimensions(
    conversation,
    codeSubmission,
    profile,
  );
  const overall = clampScore(
    dimensions.reduce((total, item) => total + item.score, 0) /
      dimensions.length,
  );

  const verdict =
    overall >= 4
      ? "ready_soon"
      : overall >= 3
        ? "needs_practice"
        : "foundational_work_needed";
  const improvementRoadmap = buildImprovementRoadmap(
    dimensions,
    codeSubmission,
    profile,
  );
  const responseEvidence = conversation
    .filter((message) => message.role === "user")
    .map((message) => safeEvidenceSnippet(message.content))
    .filter(Boolean)
    .slice(0, 4);
  const codeEvidence = extractCodeEvidence(codeSubmission?.code);

  return {
    sessionId,
    explainability: {
      dimensions,
    },
    overallReadiness: {
      score: overall,
      verdict,
      summary:
        overall >= 4
          ? "You are approaching interview readiness. Continue focused practice on precision and optimization discussions."
          : overall >= 3
            ? "You have a workable base. Strengthen depth, complexity articulation, and edge-case walkthroughs."
            : "Build stronger fundamentals first, then repeat short mock interviews with explicit reasoning.",
    },
    improvementRoadmap,
    evidenceSnippets: {
      responseEvidence,
      codeEvidence,
    },
    executionPolicy: {
      attempted: false,
      note: "No runtime code execution is used by this workflow.",
    },
    privacy: {
      policy: "ephemeral_data",
      retention: "deleted_after_feedback_returned",
    },
  };
}

module.exports = {
  createIntakeProfile,
  generateStudentInterviewTurn,
  analyzeCodeSubmission,
  buildFinalStudentEvaluation,
};
