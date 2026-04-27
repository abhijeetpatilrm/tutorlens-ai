import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import Button from "../components/Button";
import Card from "../components/Card";
import StudentPracticeFlowNav from "../components/StudentPracticeFlowNav";
import SectionContainer from "../components/SectionContainer";
import {
  ensureStudentPracticeSession,
  updateStudentPracticeSession,
} from "../utils/studentPracticeSession";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000";
const STUDENT_INTERVIEW_NEXT_API_URL = `${API_BASE_URL}/api/student/interview/next`;
const STUDENT_CODE_SUBMIT_API_URL = `${API_BASE_URL}/api/student/code/submit`;
const STUDENT_EVALUATE_API_URL = `${API_BASE_URL}/api/student/evaluate`;

const languageOptions = [
  { label: "JavaScript", value: "javascript" },
  { label: "C", value: "c" },
  { label: "C++", value: "c++" },
  { label: "Python", value: "python" },
];

async function readApiResponse(response) {
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return response.json();
  }

  const text = await response.text();

  try {
    return JSON.parse(text);
  } catch {
    return {
      error: text || `Unexpected non-JSON response (${response.status})`,
    };
  }
}

function StudentInterviewPage() {
  const navigate = useNavigate();
  const session = useMemo(() => ensureStudentPracticeSession(), []);
  const [conversation, setConversation] = useState([]);
  const [currentStage, setCurrentStage] = useState("theory_round");
  const [currentHints, setCurrentHints] = useState([]);
  const [questionPack, setQuestionPack] = useState(null);
  const [answerText, setAnswerText] = useState("");
  const [codeText, setCodeText] = useState("");
  const [codeLanguage, setCodeLanguage] = useState(
    session.preferredLanguage || "javascript",
  );
  const [candidateNotes, setCandidateNotes] = useState("");
  const [analysisResult, setAnalysisResult] = useState(null);
  const [isLoadingQuestion, setIsLoadingQuestion] = useState(false);
  const [isSubmittingCode, setIsSubmittingCode] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [workspaceError, setWorkspaceError] = useState("");

  useEffect(() => {
    if (!session.intakeCompleted) {
      return;
    }

    const bootInterview = async () => {
      if (conversation.length > 0) {
        return;
      }

      setIsLoadingQuestion(true);
      setWorkspaceError("");

      try {
        const response = await fetch(STUDENT_INTERVIEW_NEXT_API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sessionId: session.sessionId,
            conversation: [],
          }),
        });

        const payload = await readApiResponse(response);

        if (!response.ok) {
          throw new Error(
            payload?.error || "Failed to start student interview.",
          );
        }

        setCurrentStage(payload.stage || "theory_round");
        setCurrentHints(Array.isArray(payload.hints) ? payload.hints : []);
        setQuestionPack(payload.questionPack || null);
        setConversation([
          {
            role: "ai",
            content: payload.reply || "Welcome to your student interview.",
          },
        ]);
      } catch (error) {
        if (error instanceof TypeError) {
          setWorkspaceError(
            "Could not reach backend. Ensure server is running on port 4000.",
          );
        } else {
          setWorkspaceError(error.message || "Could not start interview.");
        }
      } finally {
        setIsLoadingQuestion(false);
      }
    };

    bootInterview();
  }, [conversation.length, session.intakeCompleted, session.sessionId]);

  if (!session.intakeCompleted) {
    return <Navigate to="/student/intake" replace />;
  }

  const fetchNextTurn = async (nextConversation) => {
    setIsLoadingQuestion(true);
    setWorkspaceError("");

    try {
      const response = await fetch(STUDENT_INTERVIEW_NEXT_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sessionId: session.sessionId,
          conversation: nextConversation,
        }),
      });

      const payload = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(payload?.error || "Failed to get next interview turn.");
      }

      const aiMessage = {
        role: "ai",
        content: payload.reply || "Thanks. Let us continue.",
      };
      setConversation((current) => [...current, aiMessage]);
      setCurrentStage(payload.stage || "theory_round");
      setCurrentHints(Array.isArray(payload.hints) ? payload.hints : []);
      setQuestionPack(payload.questionPack || null);
    } catch (error) {
      if (error instanceof TypeError) {
        setWorkspaceError(
          "Network issue while fetching next turn. Please retry.",
        );
      } else {
        setWorkspaceError(error.message || "Could not continue interview.");
      }
    } finally {
      setIsLoadingQuestion(false);
    }
  };

  const handleSubmitAnswer = async () => {
    const trimmed = answerText.trim();
    if (!trimmed || isLoadingQuestion) {
      return;
    }

    const userMessage = { role: "user", content: trimmed };
    const nextConversation = [...conversation, userMessage];

    setConversation(nextConversation);
    setAnswerText("");

    await fetchNextTurn(nextConversation);
  };

  const handleSubmitCode = async () => {
    const trimmedCode = codeText.trim();
    if (!trimmedCode) {
      setWorkspaceError("Please write your code before submitting.");
      return;
    }

    if (!questionPack?.title) {
      setWorkspaceError(
        "Coding prompt is unavailable. Refresh interview turn first.",
      );
      return;
    }

    setIsSubmittingCode(true);
    setWorkspaceError("");

    try {
      const response = await fetch(STUDENT_CODE_SUBMIT_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sessionId: session.sessionId,
          language: codeLanguage,
          promptTitle: questionPack.title,
          code: trimmedCode,
          candidateNotes: candidateNotes.trim(),
        }),
      });

      const payload = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(payload?.error || "Failed to analyze submitted code.");
      }

      setAnalysisResult(payload);

      const codeMessage = {
        role: "user",
        content: `Submitted ${codeLanguage} solution for: ${questionPack.title}`,
      };
      const nextConversation = [...conversation, codeMessage];
      setConversation(nextConversation);

      await fetchNextTurn(nextConversation);
    } catch (error) {
      if (error instanceof TypeError) {
        setWorkspaceError("Network issue while analyzing code. Please retry.");
      } else {
        setWorkspaceError(
          error.message || "Could not analyze code submission.",
        );
      }
    } finally {
      setIsSubmittingCode(false);
    }
  };

  const handleEndInterview = async () => {
    if (conversation.length < 2) {
      setWorkspaceError(
        "Complete at least one answer before generating feedback.",
      );
      return;
    }

    setIsEvaluating(true);
    setWorkspaceError("");

    try {
      const response = await fetch(STUDENT_EVALUATE_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sessionId: session.sessionId,
          conversation,
        }),
      });

      const payload = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(
          payload?.error || "Failed to generate student feedback.",
        );
      }

      updateStudentPracticeSession({
        intakeCompleted: false,
        sessionId: crypto.randomUUID(),
      });

      navigate("/student/results", {
        state: {
          evaluation: payload,
          conversation,
          completedAt: new Date().toISOString(),
        },
      });
    } catch (error) {
      if (error instanceof TypeError) {
        setWorkspaceError(
          "Network issue while generating feedback. Please retry.",
        );
      } else {
        setWorkspaceError(
          error.message || "Could not generate final student feedback.",
        );
      }
    } finally {
      setIsEvaluating(false);
    }
  };

  return (
    <SectionContainer className="pb-16 pt-10 md:pb-20 md:pt-14">
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-accent">
              Student Practice Workspace
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-brand-text md:text-4xl">
              Theory + Coding Interview
            </h1>
            <p className="mt-2 text-sm text-brand-muted">
              Stage: {currentStage.replace("_", " ")}
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:flex-row md:w-auto">
            <Button
              variant="secondary"
              onClick={() => navigate("/student/intake")}
              className="w-full md:w-auto"
            >
              Back to Intake
            </Button>
            <Button
              onClick={handleEndInterview}
              loading={isEvaluating}
              disabled={isEvaluating || isLoadingQuestion}
              className="w-full md:w-auto"
            >
              {isEvaluating
                ? "Generating Feedback..."
                : "End Interview & Get Feedback"}
            </Button>
          </div>
        </div>

        <StudentPracticeFlowNav />

        {workspaceError && (
          <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">
            {workspaceError}
          </p>
        )}

        <div className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-primary">
                Conversation
              </p>
              <span className="text-xs text-brand-muted">
                {conversation.length} messages
              </span>
            </div>

            <div className="max-h-[48vh] space-y-3 overflow-y-auto pr-1 md:max-h-[56vh]">
              {conversation.length === 0 && (
                <p className="rounded-xl border border-dashed border-white/15 bg-white/5 px-4 py-8 text-center text-sm text-brand-muted">
                  {isLoadingQuestion
                    ? "Starting your interview..."
                    : "Interview messages will appear here."}
                </p>
              )}

              {conversation.map((message, index) => (
                <div
                  key={`${message.role}-${index}`}
                  className={`rounded-xl border px-4 py-3 text-sm leading-6 ${
                    message.role === "ai"
                      ? "border-brand-primary/30 bg-brand-primary/10 text-brand-text"
                      : "border-white/10 bg-white/5 text-brand-text"
                  }`}
                >
                  <p className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">
                    {message.role === "ai" ? "AI Interviewer" : "You"}
                  </p>
                  <p>{message.content}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              <textarea
                rows={4}
                value={answerText}
                onChange={(event) => setAnswerText(event.target.value)}
                placeholder="Write your answer to the current question..."
                className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm text-brand-text placeholder:text-brand-muted/70 focus:border-brand-primary/50 focus:outline-none"
              />

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-xs text-brand-muted">
                  {currentHints.length > 0
                    ? `Hint: ${currentHints.join(" | ")}`
                    : "Answer one question at a time with concrete reasoning."}
                </div>
                <Button
                  onClick={handleSubmitAnswer}
                  disabled={isLoadingQuestion || !answerText.trim()}
                  className="w-full sm:w-auto"
                >
                  {isLoadingQuestion ? "Thinking..." : "Submit Answer"}
                </Button>
              </div>
            </div>
          </Card>

          <Card>
            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-primary">
                Coding Workspace
              </p>
              <span className="text-xs text-brand-muted">
                No execution mode
              </span>
            </div>

            {!questionPack && (
              <p className="rounded-xl border border-dashed border-white/15 bg-white/5 px-4 py-8 text-center text-sm text-brand-muted">
                Coding editor will unlock automatically when interview reaches
                coding round.
              </p>
            )}

            {questionPack && (
              <div className="space-y-4">
                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <h3 className="text-lg font-semibold text-brand-text">
                    {questionPack.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-brand-muted">
                    {questionPack.problemStatement}
                  </p>

                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">
                        Constraints
                      </p>
                      <ul className="mt-1 space-y-1 text-xs text-brand-text">
                        {(questionPack.constraints || []).map((item) => (
                          <li key={item}>• {item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">
                        Evaluation Expectations
                      </p>
                      <ul className="mt-1 space-y-1 text-xs text-brand-text">
                        {(questionPack.evaluationExpectations || []).map(
                          (item) => (
                            <li key={item}>• {item}</li>
                          ),
                        )}
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-[0.35fr_0.65fr]">
                  <label className="space-y-2 text-sm text-brand-text">
                    <span className="font-medium">Language</span>
                    <select
                      value={codeLanguage}
                      onChange={(event) => setCodeLanguage(event.target.value)}
                      className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-brand-text focus:border-brand-primary/50 focus:outline-none"
                    >
                      {languageOptions.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-2 text-sm text-brand-text">
                    <span className="font-medium">
                      Notes for interviewer (optional)
                    </span>
                    <input
                      type="text"
                      value={candidateNotes}
                      onChange={(event) =>
                        setCandidateNotes(event.target.value)
                      }
                      placeholder="e.g. Chose O(n) due to constraints"
                      className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-brand-text placeholder:text-brand-muted/70 focus:border-brand-primary/50 focus:outline-none"
                    />
                  </label>
                </div>

                <textarea
                  rows={14}
                  value={codeText}
                  onChange={(event) => setCodeText(event.target.value)}
                  placeholder="Write your code here. This editor is analysis-only and will not run code."
                  className="w-full rounded-xl border border-white/15 bg-[#0f172a]/75 px-3 py-3 font-mono text-sm text-slate-100 placeholder:text-slate-400 focus:border-brand-primary/50 focus:outline-none"
                />

                <Button
                  onClick={handleSubmitCode}
                  loading={isSubmittingCode}
                  disabled={isSubmittingCode || !codeText.trim()}
                >
                  {isSubmittingCode
                    ? "Analyzing Code..."
                    : "Submit Code for Analysis"}
                </Button>
              </div>
            )}

            {analysisResult && (
              <div className="mt-5 space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
                <p className="text-sm font-semibold text-emerald-100">
                  Code Analysis Summary
                </p>
                <p className="text-sm text-emerald-50">
                  {analysisResult.summary}
                </p>
                <ul className="space-y-1 text-xs text-emerald-100/95">
                  <li>
                    • {analysisResult.analysis?.correctnessApproachEstimated}
                  </li>
                  <li>• {analysisResult.analysis?.complexityReasoning}</li>
                  <li>• {analysisResult.analysis?.edgeCaseAwareness}</li>
                  <li>• {analysisResult.analysis?.readability}</li>
                  <li>• {analysisResult.analysis?.structure}</li>
                </ul>
                <p className="text-xs text-emerald-100/80">
                  AI follow-up will continue in the conversation panel based on
                  this submission.
                </p>
              </div>
            )}
          </Card>
        </div>
      </div>
    </SectionContainer>
  );
}

export default StudentInterviewPage;
