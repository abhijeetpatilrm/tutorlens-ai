import { useMemo } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import Button from "../components/Button";
import Card from "../components/Card";
import StudentPracticeFlowNav from "../components/StudentPracticeFlowNav";
import SectionContainer from "../components/SectionContainer";

function formatScore(score) {
  const normalized = Number.isFinite(score) ? score : 0;
  return `${normalized.toFixed(1)}/5`;
}

function scoreBadgeClass(score) {
  if (score >= 4) {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-200";
  }

  if (score >= 3) {
    return "border-yellow-500/30 bg-yellow-500/10 text-yellow-200";
  }

  return "border-red-500/30 bg-red-500/10 text-red-200";
}

function StudentResultsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const evaluation = location.state?.evaluation;
  const completedAt = location.state?.completedAt;

  const dimensions = useMemo(
    () =>
      Array.isArray(evaluation?.explainability?.dimensions)
        ? evaluation.explainability.dimensions
        : [],
    [evaluation],
  );

  if (!evaluation) {
    return <Navigate to="/student/intake" replace />;
  }

  return (
    <SectionContainer className="pb-16 pt-10 md:pb-20 md:pt-14">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">
              Student Feedback Report
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-brand-text md:text-4xl">
              Explainable Technical Interview Feedback
            </h1>
            <p className="mt-2 text-sm text-brand-muted">
              Completed at{" "}
              {completedAt
                ? new Date(completedAt).toLocaleString()
                : new Date().toLocaleString()}
            </p>
          </div>
          <Button
            onClick={() => navigate("/student/intake")}
            className="w-full md:w-auto"
          >
            Start New Student Practice
          </Button>
        </div>

        <StudentPracticeFlowNav />

        <div className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
          <Card className="space-y-4 border-white/15 bg-gradient-to-br from-white/10 to-white/5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">
                  Overall Readiness
                </p>
                <h2 className="mt-1 text-2xl font-bold text-brand-text">
                  {evaluation?.overallReadiness?.verdict?.replace(/_/g, " ") ||
                    "N/A"}
                </h2>
              </div>
              <span
                className={`rounded-xl border px-4 py-2 text-lg font-bold ${scoreBadgeClass(evaluation?.overallReadiness?.score || 0)}`}
              >
                {formatScore(evaluation?.overallReadiness?.score || 0)}
              </span>
            </div>

            <p className="rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm leading-6 text-brand-text">
              {evaluation?.overallReadiness?.summary}
            </p>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">
                Dimension Scores with Why This Score
              </p>
              <div className="mt-3 space-y-3">
                {dimensions.map((dimension) => (
                  <div
                    key={dimension.key}
                    className="rounded-xl border border-white/10 bg-white/5 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-brand-text">
                          {dimension.label}
                        </p>
                        <p className="mt-1 text-xs uppercase tracking-[0.12em] text-brand-muted">
                          Why this score
                        </p>
                      </div>
                      <span
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${scoreBadgeClass(dimension.score)}`}
                      >
                        {formatScore(dimension.score)}
                      </span>
                    </div>

                    <p className="mt-2 text-sm leading-6 text-brand-text">
                      {dimension.whyThisScore}
                    </p>

                    <div className="mt-3">
                      <p className="text-xs uppercase tracking-[0.12em] text-brand-muted">
                        Evidence snippets
                      </p>
                      <ul className="mt-1 space-y-1 text-xs text-brand-text">
                        {(dimension.evidence || []).slice(0, 3).map((item) => (
                          <li key={`${dimension.key}-${item.slice(0, 40)}`}>
                            • {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">
                Prioritized Improvement Roadmap
              </p>
              <div className="mt-3 space-y-3">
                {(evaluation?.improvementRoadmap || []).map((item) => (
                  <div
                    key={`roadmap-${item.priority}`}
                    className="rounded-xl border border-white/10 bg-white/5 p-4"
                  >
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-accent">
                      Priority {item.priority}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-brand-text">
                      {item.focusArea}
                    </p>
                    <p className="mt-2 text-xs text-brand-muted">Action</p>
                    <p className="text-sm text-brand-text">{item.action}</p>
                    <p className="mt-2 text-xs text-brand-muted">Why</p>
                    <p className="text-sm text-brand-text">{item.why}</p>
                    <p className="mt-2 text-xs text-brand-muted">
                      Practice task
                    </p>
                    <p className="text-sm text-brand-text">
                      {item.practiceTask}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-muted">
                Raw Evidence Snapshot
              </p>
              <div className="mt-2 rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs uppercase tracking-[0.12em] text-brand-muted">
                  Responses
                </p>
                <ul className="mt-1 space-y-1 text-xs text-brand-text">
                  {(evaluation?.evidenceSnippets?.responseEvidence || []).map(
                    (item) => (
                      <li key={`resp-${item.slice(0, 30)}`}>• {item}</li>
                    ),
                  )}
                </ul>

                <p className="mt-3 text-xs uppercase tracking-[0.12em] text-brand-muted">
                  Code excerpts
                </p>
                <ul className="mt-1 space-y-1 text-xs text-brand-text">
                  {(evaluation?.evidenceSnippets?.codeEvidence || []).map(
                    (item) => (
                      <li key={`code-${item.slice(0, 30)}`}>• {item}</li>
                    ),
                  )}
                </ul>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </SectionContainer>
  );
}

export default StudentResultsPage;
