import { Link } from "react-router-dom";
import Button from "../components/Button";
import Card from "../components/Card";
import SectionContainer from "../components/SectionContainer";

const benefits = [
  {
    title: "Fast Evaluation",
    detail: "Screen tutor quality in minutes, not days.",
  },
  {
    title: "AI Signal Tracking",
    detail: "Capture clarity, warmth, and communication style.",
  },
  {
    title: "Hiring Confidence",
    detail: "Standardize interviews with data-backed insights.",
  },
];

const interviewTips = [
  {
    icon: "🎤",
    title: "Find a Quiet Space",
    detail: "Minimize background noise for best speech recognition.",
  },
  {
    icon: "🗣️",
    title: "Speak Clearly",
    detail: "Use your natural pace and articulate well.",
  },
  {
    icon: "⏱️",
    title: "Take Your Time",
    detail: "Elaborate on your responses thoughtfully.",
  },
];

const sampleEvaluation = {
  clarity: 4,
  patience: 5,
  warmth: 4,
  fluency: 4,
  summary:
    "The candidate communicates clearly, responds with calm structure, and shows a warm, learner-first teaching style. The overall interview suggests strong classroom presence with room to add more concrete examples.",
  strengths: [
    "Explains difficult ideas in simple, sequenced steps",
    "Maintains a patient and reassuring tone",
    "Shows natural fluency and conversational ease",
  ],
  improvements: [
    "Add more specific examples from prior tutoring sessions",
    "Use one or two measurable outcomes to strengthen credibility",
  ],
  evidence: [
    "I break the concept into smaller pieces and check understanding before moving on.",
    "If they seem nervous, I slow down and make the space feel comfortable.",
  ],
  signals: ["Clear Communicator", "Patient & Empathetic", "Warm Presence"],
  decision: "Recommended",
  confidence: 92,
};

const sampleConversation = [
  {
    role: "ai",
    content:
      "How do you adapt your teaching style when a student is anxious and struggling to explain what they do not understand?",
  },
  {
    role: "user",
    content:
      "I slow the pace, normalize confusion, and break the topic into smaller steps. I also ask short check-in questions so the student feels supported rather than pressured.",
  },
  {
    role: "ai",
    content:
      "Can you share how you would handle a student who keeps making the same mistake?",
  },
  {
    role: "user",
    content:
      "I would identify the pattern, show a different example, and have them explain the idea back to me. I want to understand whether the issue is confidence, vocabulary, or a gap in the fundamentals.",
  },
];

const sampleSession = {
  sessionId: "demo-sample-7f3b1a9c",
  startTime: "2026-04-16T09:15:00.000Z",
  endTime: "2026-04-16T09:18:42.000Z",
  totalResponses: 2,
};

const sampleResultsState = {
  evaluation: sampleEvaluation,
  conversation: sampleConversation,
  completedAt: sampleSession.endTime,
  session: sampleSession,
};

function LandingPage() {
  return (
    <SectionContainer className="pb-16 pt-14 md:pb-24 md:pt-24">
      <div className="mx-auto max-w-4xl text-center">
        <p className="mb-4 inline-flex items-center rounded-full border border-brand-accent/35 bg-brand-accent/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-brand-accent">
          Production-Grade AI Interview Platform
        </p>
        <h1 className="text-balance text-4xl font-extrabold tracking-tight text-brand-text md:text-6xl">
          AI-Powered Tutor Screening
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-brand-muted md:text-lg">
          TutorLens AI runs structured screening interviews and analyzes
          communication quality in real time, helping your team choose tutors
          with confidence and data-backed rigor.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link to="/interview">
            <Button className="w-full sm:w-auto">Start Interview</Button>
          </Link>
          <Link to="/student/intake">
            <Button variant="secondary" className="w-full sm:w-auto">
              Student Practice
            </Button>
          </Link>
          <Link to="/results" state={sampleResultsState}>
            <Button variant="secondary" className="w-full sm:w-auto">
              View Sample Results
            </Button>
          </Link>
        </div>

        <div className="mt-8 grid gap-3 text-left md:grid-cols-2">
          <Card className="border-brand-primary/30 bg-brand-primary/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-primary">
              Mode A
            </p>
            <h3 className="mt-2 text-lg font-semibold text-brand-text">
              Recruiter Screening
            </h3>
            <p className="mt-2 text-sm text-brand-muted">
              Run structured tutor screening interviews and review standardized
              evaluation reports.
            </p>
            <Link
              to="/interview"
              className="mt-4 inline-block text-sm font-semibold text-brand-primary hover:text-brand-accent"
            >
              Continue Recruiter Flow →
            </Link>
          </Card>

          <Card className="border-brand-accent/30 bg-brand-accent/10 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-accent">
              Mode B
            </p>
            <h3 className="mt-2 text-lg font-semibold text-brand-text">
              Student Practice
            </h3>
            <p className="mt-2 text-sm text-brand-muted">
              Upload resume and JD to generate a personalized technical
              interview setup before your practice rounds.
            </p>
            <Link
              to="/student/intake"
              className="mt-4 inline-block text-sm font-semibold text-brand-accent hover:text-brand-primary"
            >
              Open Student Intake →
            </Link>
          </Card>
        </div>
      </div>

      {/* Benefits Section */}
      <div className="mt-14 grid gap-4 md:mt-16 md:grid-cols-3">
        {benefits.map((item, index) => (
          <Card
            key={item.title}
            className="glow-ring relative overflow-hidden transition-all duration-300"
          >
            <div
              className="absolute -right-10 -top-10 h-24 w-24 rounded-full bg-brand-primary/10 blur-2xl"
              style={{ animationDelay: `${index * 0.25}s` }}
            />
            <h2 className="text-xl font-semibold text-brand-text">
              {item.title}
            </h2>
            <p className="mt-3 text-sm leading-6 text-brand-muted">
              {item.detail}
            </p>
          </Card>
        ))}
      </div>

      {/* Interview Tips Section */}
      <div className="mt-16 border-t border-white/10 pt-12 md:mt-20">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-brand-text md:text-3xl">
            Interview Tips for Best Results
          </h2>
          <p className="mt-3 text-sm text-brand-muted">
            Follow these simple guidelines to help our AI assessor capture your
            best performance.
          </p>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {interviewTips.map((tip) => (
            <Card key={tip.title} className="text-center">
              <div className="text-4xl">{tip.icon}</div>
              <h3 className="mt-3 font-semibold text-brand-text">
                {tip.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-brand-muted">
                {tip.detail}
              </p>
            </Card>
          ))}
        </div>
      </div>

      {/* How It Works */}
      <div className="mt-16 border-t border-white/10 pt-12 md:mt-20">
        <div className="mx-auto max-w-3xl">
          <h2 className="text-center text-2xl font-bold tracking-tight text-brand-text md:text-3xl">
            How It Works
          </h2>

          <div className="mt-10 space-y-6">
            {[
              {
                number: "1",
                title: "Answer Questions",
                detail:
                  "Respond to structured interview questions designed to assess teaching ability.",
              },
              {
                number: "2",
                title: "AI Evaluates",
                detail:
                  "Our AI evaluates clarity, patience, warmth, and fluency in real time.",
              },
              {
                number: "3",
                title: "Get Insights",
                detail:
                  "Receive a detailed report with scores, behavioral signals, and actionable feedback.",
              },
            ].map((step) => (
              <div key={step.number} className="flex gap-4 md:gap-6">
                <div className="flex-shrink-0">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-brand-primary to-brand-accent text-sm font-bold text-white">
                    {step.number}
                  </div>
                </div>
                <div className="flex-1 pt-1">
                  <h3 className="font-semibold text-brand-text">
                    {step.title}
                  </h3>
                  <p className="mt-1 text-sm leading-6 text-brand-muted">
                    {step.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Sample Results Preview */}
      <div className="mt-16 border-t border-white/10 pt-12 md:mt-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-muted">
            Sample Results
          </p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-brand-text md:text-3xl">
            See What the Finished Report Looks Like
          </h2>
          <p className="mt-3 text-sm leading-6 text-brand-muted">
            This preview reflects the exact experience a recruiter sees after an
            interview is completed: decision, confidence, signals, and evidence
            in a clean report.
          </p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="overflow-hidden border-white/15 bg-gradient-to-br from-white/8 to-white/4">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">
                  Evaluation Snapshot
                </p>
                <h3 className="mt-1 text-xl font-semibold text-brand-text">
                  Recommended for Next Round
                </h3>
                <p className="mt-1 text-sm text-brand-muted">
                  Demo session • no login required
                </p>
              </div>
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-right">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/80">
                  Confidence
                </p>
                <p className="text-2xl font-bold text-emerald-300">92%</p>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              {[
                { label: "Clarity", value: "4/5", width: "80%" },
                { label: "Patience", value: "5/5", width: "100%" },
                { label: "Warmth", value: "4/5", width: "80%" },
                { label: "Fluency", value: "4/5", width: "80%" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-white/10 bg-white/5 p-4"
                >
                  <div className="mb-3 flex items-center justify-between text-sm">
                    <span className="font-medium text-brand-text">
                      {item.label}
                    </span>
                    <span className="text-brand-muted">{item.value}</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-primary to-brand-accent"
                      style={{ width: item.width }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-200/80">
                  Top Signals
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {sampleEvaluation.signals.map((signal) => (
                    <span
                      key={signal}
                      className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs text-emerald-100"
                    >
                      {signal}
                    </span>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-muted">
                  Executive Summary
                </p>
                <p className="mt-3 text-sm leading-6 text-brand-text">
                  {sampleEvaluation.summary}
                </p>
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">
                Session Metadata
              </p>
              <div className="mt-4 grid gap-3 text-sm text-brand-text">
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                  <span className="text-brand-muted">Session ID</span>
                  <span className="font-semibold">demo-sam</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                  <span className="text-brand-muted">Duration</span>
                  <span className="font-semibold">3 min 42 sec</span>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3">
                  <span className="text-brand-muted">Responses</span>
                  <span className="font-semibold">2</span>
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">
                What’s Included
              </p>
              <ul className="mt-3 space-y-2 text-sm leading-6 text-brand-muted">
                <li className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                  Decision-ready summary for recruiters
                </li>
                <li className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                  Evidence-backed strengths and improvement areas
                </li>
                <li className="rounded-lg border border-white/10 bg-white/5 px-3 py-2">
                  Professional PDF export with session metadata
                </li>
              </ul>
            </div>

            <div className="flex flex-col gap-3 pt-2">
              <Link to="/results" state={sampleResultsState}>
                <Button className="w-full">Open Sample Report</Button>
              </Link>
              <p className="text-xs text-brand-muted/70">
                Preview opens the same report layout used after a real
                interview.
              </p>
            </div>
          </Card>
        </div>
      </div>

      {/* CTA Section */}
      <div className="mt-16 rounded-2xl border border-brand-primary/25 bg-gradient-to-r from-brand-primary/15 to-brand-accent/10 px-6 py-12 text-center md:py-16">
        <h2 className="text-2xl font-bold text-brand-text">
          Ready to Get Started?
        </h2>
        <p className="mt-3 text-brand-muted">
          Begin your screening interview now and get instant AI-powered
          evaluation.
        </p>
        <div className="mt-6">
          <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to="/interview">
              <Button className="w-full sm:w-auto">
                Start Recruiter Interview
              </Button>
            </Link>
            <Link to="/student/intake">
              <Button variant="secondary" className="w-full sm:w-auto">
                Start Student Practice Intake
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </SectionContainer>
  );
}

export default LandingPage;
