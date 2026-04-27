import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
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
const STUDENT_INTAKE_API_URL = `${API_BASE_URL}/api/student/intake`;
const MAX_UPLOAD_SIZE_BYTES = 3 * 1024 * 1024;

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

function StudentIntakePage() {
  const navigate = useNavigate();
  const session = useMemo(() => ensureStudentPracticeSession(), []);
  const [candidateName, setCandidateName] = useState("");
  const [targetRole, setTargetRole] = useState(session.targetRole || "");
  const [preferredLanguage, setPreferredLanguage] = useState(
    session.preferredLanguage || "javascript",
  );
  const [resumeFile, setResumeFile] = useState(null);
  const [jdFile, setJdFile] = useState(null);
  const [jdText, setJdText] = useState("");
  const [formErrors, setFormErrors] = useState([]);
  const [apiError, setApiError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [intakeResult, setIntakeResult] = useState(null);

  const steps = [
    "1. Upload Resume (PDF)",
    "2. Add JD (PDF or text)",
    "3. Choose Coding Language",
    "4. Generate Personalized Intake",
  ];

  const validateFileSize = (file, label) => {
    if (!file) {
      return null;
    }

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      return `${label} is too large. Max size is 3MB.`;
    }

    return null;
  };

  const validateForm = () => {
    const nextErrors = [];

    if (!targetRole.trim()) {
      nextErrors.push("Target role is required.");
    }

    if (!resumeFile) {
      nextErrors.push("Resume PDF is required.");
    } else {
      if (resumeFile.type !== "application/pdf") {
        nextErrors.push("Resume must be a PDF file.");
      }

      const sizeError = validateFileSize(resumeFile, "Resume");
      if (sizeError) {
        nextErrors.push(sizeError);
      }
    }

    if (!jdFile && !jdText.trim()) {
      nextErrors.push("Provide JD as file (PDF/text) or paste JD text.");
    }

    if (jdFile) {
      if (!["application/pdf", "text/plain"].includes(jdFile.type)) {
        nextErrors.push("JD file must be PDF or plain text.");
      }

      const sizeError = validateFileSize(jdFile, "JD file");
      if (sizeError) {
        nextErrors.push(sizeError);
      }
    }

    if (!languageOptions.some((option) => option.value === preferredLanguage)) {
      nextErrors.push("Choose a valid coding language.");
    }

    return nextErrors;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationErrors = validateForm();
    setFormErrors(validationErrors);
    setApiError("");

    if (validationErrors.length > 0) {
      return;
    }

    const latestSession = ensureStudentPracticeSession();
    const formData = new FormData();
    formData.append("sessionId", latestSession.sessionId);
    formData.append("candidateName", candidateName.trim());
    formData.append("targetRole", targetRole.trim());
    formData.append("preferredLanguage", preferredLanguage);
    formData.append("resumeFile", resumeFile);

    if (jdFile) {
      formData.append("jdFile", jdFile);
    }

    if (jdText.trim()) {
      formData.append("jdText", jdText.trim());
    }

    setIsSubmitting(true);

    try {
      const response = await fetch(STUDENT_INTAKE_API_URL, {
        method: "POST",
        body: formData,
      });

      const payload = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(payload?.error || "Failed to complete student intake.");
      }

      updateStudentPracticeSession({
        intakeCompleted: true,
        targetRole: targetRole.trim(),
        preferredLanguage,
      });

      setIntakeResult(payload);
      setFormErrors([]);
    } catch (error) {
      if (error instanceof TypeError) {
        setApiError(
          "Could not reach backend. Ensure server is running on port 4000.",
        );
      } else {
        setApiError(error.message || "Failed to complete intake.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const normalizedContext = intakeResult?.profile?.normalizedContext;

  return (
    <SectionContainer className="pb-16 pt-10 md:pb-20 md:pt-14">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">
            Student Practice
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-brand-text md:text-4xl">
            Personalized Technical Interview Setup
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-brand-muted md:text-base">
            Upload your resume and target job description to generate a
            role-specific practice interview with theory and coding rounds.
          </p>
        </div>

        <StudentPracticeFlowNav />

        <Card className="border-white/15 bg-gradient-to-br from-white/10 to-white/5">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <div
                key={step}
                className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-brand-muted"
              >
                {step}
              </div>
            ))}
          </div>
        </Card>

        <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <Card>
            <form className="space-y-5" onSubmit={handleSubmit} noValidate>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2 text-sm text-brand-text">
                  <span className="font-medium">Candidate Name (optional)</span>
                  <input
                    type="text"
                    value={candidateName}
                    onChange={(event) => setCandidateName(event.target.value)}
                    placeholder="e.g. Aditi Sharma"
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-brand-text placeholder:text-brand-muted/70 focus:border-brand-primary/50 focus:outline-none"
                  />
                </label>

                <label className="space-y-2 text-sm text-brand-text">
                  <span className="font-medium">Target Role *</span>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(event) => setTargetRole(event.target.value)}
                    placeholder="e.g. Frontend Developer"
                    required
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-brand-text placeholder:text-brand-muted/70 focus:border-brand-primary/50 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2 text-sm text-brand-text">
                  <span className="font-medium">Resume PDF *</span>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(event) =>
                      setResumeFile(event.target.files?.[0] || null)
                    }
                    required
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-brand-muted file:mr-3 file:rounded-lg file:border-0 file:bg-brand-primary/20 file:px-3 file:py-1.5 file:font-medium file:text-brand-text"
                  />
                  <p className="text-xs text-brand-muted/80">
                    PDF only, max 3MB.
                  </p>
                </label>

                <label className="space-y-2 text-sm text-brand-text">
                  <span className="font-medium">
                    Job Description File (optional)
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,text/plain"
                    onChange={(event) =>
                      setJdFile(event.target.files?.[0] || null)
                    }
                    className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-brand-muted file:mr-3 file:rounded-lg file:border-0 file:bg-brand-primary/20 file:px-3 file:py-1.5 file:font-medium file:text-brand-text"
                  />
                  <p className="text-xs text-brand-muted/80">
                    PDF or TXT, max 3MB. You can also paste JD text below.
                  </p>
                </label>
              </div>

              <label className="space-y-2 text-sm text-brand-text">
                <span className="font-medium">
                  Paste JD Text (optional if file uploaded)
                </span>
                <textarea
                  rows={6}
                  value={jdText}
                  onChange={(event) => setJdText(event.target.value)}
                  placeholder="Paste job description text here if you do not upload a JD file."
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-brand-text placeholder:text-brand-muted/70 focus:border-brand-primary/50 focus:outline-none"
                />
              </label>

              <label className="space-y-2 text-sm text-brand-text">
                <span className="font-medium">Preferred Coding Language *</span>
                <select
                  value={preferredLanguage}
                  onChange={(event) => setPreferredLanguage(event.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-brand-text focus:border-brand-primary/50 focus:outline-none"
                >
                  {languageOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              {formErrors.length > 0 && (
                <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3">
                  <p className="text-sm font-medium text-red-200">
                    Please fix the following:
                  </p>
                  <ul className="mt-2 space-y-1 text-sm text-red-100">
                    {formErrors.map((error) => (
                      <li key={error}>• {error}</li>
                    ))}
                  </ul>
                </div>
              )}

              {apiError && (
                <p className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">
                  {apiError}
                </p>
              )}

              <Button
                type="submit"
                className="w-full sm:w-auto"
                loading={isSubmitting}
              >
                {isSubmitting
                  ? "Submitting Intake..."
                  : "Generate Student Interview Intake"}
              </Button>
            </form>
          </Card>

          <Card>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-primary">
              Intake Summary
            </p>
            {!intakeResult && (
              <p className="mt-4 rounded-xl border border-dashed border-white/15 bg-white/5 px-4 py-6 text-sm text-brand-muted">
                Submit your intake to see personalized context, readiness
                summary, and role-fit signals.
              </p>
            )}

            {intakeResult && (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-100">
                  Intake completed successfully for session{" "}
                  {intakeResult.sessionId?.slice(0, 8)}.
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-[0.14em] text-brand-muted">
                    Readiness Summary
                  </p>
                  <p className="mt-2 text-sm leading-6 text-brand-text">
                    {intakeResult.readinessSummary}
                  </p>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs uppercase tracking-[0.14em] text-brand-muted">
                    Candidate Summary
                  </p>
                  <p className="mt-2 text-sm leading-6 text-brand-text">
                    {normalizedContext?.candidateSummary || "N/A"}
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <p className="text-xs uppercase tracking-[0.14em] text-brand-muted">
                      Skills
                    </p>
                    <p className="mt-2 text-sm text-brand-text">
                      {normalizedContext?.skillsList?.join(", ") || "N/A"}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                    <p className="text-xs uppercase tracking-[0.14em] text-brand-muted">
                      JD Required Skills
                    </p>
                    <p className="mt-2 text-sm text-brand-text">
                      {normalizedContext?.jdRequiredSkills?.join(", ") || "N/A"}
                    </p>
                  </div>
                </div>

                <p className="text-xs text-brand-muted/80">
                  Data policy: this intake is ephemeral and will be deleted
                  after final feedback is returned.
                </p>

                <Button
                  className="w-full"
                  onClick={() => navigate("/student/interview")}
                >
                  Continue to Student Interview
                </Button>
              </div>
            )}
          </Card>
        </div>
      </div>
    </SectionContainer>
  );
}

export default StudentIntakePage;
