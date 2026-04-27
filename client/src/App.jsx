import { useEffect, useState } from "react";
import {
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import LandingPage from "./pages/LandingPage";
import AdminDashboardPage from "./pages/AdminDashboardPage";
import AdminLoginPage from "./pages/AdminLoginPage";
import InterviewPage from "./pages/InterviewPage";
import ResultsPage from "./pages/ResultsPage";
import StudentIntakePage from "./pages/StudentIntakePage";
import StudentInterviewPage from "./pages/StudentInterviewPage";
import StudentResultsPage from "./pages/StudentResultsPage";
import { isAdminAuthenticated } from "./utils/adminAuth";
import { ensureInterviewSession } from "./utils/interviewSession";

const navLinkClass = ({ isActive }) =>
  `rounded-full px-4 py-2 text-sm font-medium transition ${
    isActive
      ? "bg-brand-primary/20 text-brand-text"
      : "text-brand-muted hover:bg-white/5 hover:text-brand-text"
  }`;

const dropdownLinkClass = ({ isActive }) =>
  `block rounded-xl px-3 py-2 text-sm font-medium transition ${
    isActive
      ? "bg-brand-primary/15 text-brand-text"
      : "text-brand-muted hover:bg-white/5 hover:text-brand-text"
  }`;

function App() {
  const location = useLocation();
  const [studentMenuOpen, setStudentMenuOpen] = useState(false);

  useEffect(() => {
    ensureInterviewSession();
  }, []);

  useEffect(() => {
    setStudentMenuOpen(false);
  }, [location.pathname]);

  const adminGuard = (element) => {
    if (!isAdminAuthenticated()) {
      return <Navigate to="/admin/login" replace state={{ from: location }} />;
    }

    return element;
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Background gradient orbs */}
      <div className="pointer-events-none absolute -left-28 top-16 h-72 w-72 rounded-full bg-brand-primary/20 blur-3xl animate-pulse" />
      <div
        className="pointer-events-none absolute -right-24 top-52 h-72 w-72 rounded-full bg-brand-accent/10 blur-3xl animate-pulse"
        style={{ animationDelay: "0.5s" }}
      />

      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-brand-bg/80 backdrop-blur-xl transition-all">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-4 md:px-8">
          <NavLink
            to="/"
            className="text-lg font-bold tracking-tight text-brand-text hover:text-brand-primary transition"
          >
            TutorLens AI
          </NavLink>
          <nav className="no-scrollbar flex max-w-[68vw] items-center gap-2 overflow-x-auto rounded-full border border-white/10 bg-white/5 p-1 md:max-w-none">
            <NavLink to="/" end className={navLinkClass}>
              Landing
            </NavLink>
            <NavLink to="/interview" className={navLinkClass}>
              Interview
            </NavLink>
            <div className="relative flex items-center gap-1 rounded-full">
              <NavLink
                to="/student/intake"
                className={({ isActive }) =>
                  `rounded-full px-4 py-2 text-sm font-medium transition ${
                    isActive || location.pathname.startsWith("/student/")
                      ? "bg-brand-primary/20 text-brand-text"
                      : "text-brand-muted hover:bg-white/5 hover:text-brand-text"
                  }`
                }
              >
                Student Practice
              </NavLink>

              <button
                type="button"
                onClick={() => setStudentMenuOpen((current) => !current)}
                className={`rounded-full px-2 py-2 text-sm font-medium transition ${
                  location.pathname.startsWith("/student/")
                    ? "bg-brand-primary/20 text-brand-text"
                    : "text-brand-muted hover:bg-white/5 hover:text-brand-text"
                }`}
                aria-label="Open Student Practice menu"
                aria-expanded={studentMenuOpen}
                aria-haspopup="menu"
              >
                <span className="text-[10px] opacity-70">▾</span>
              </button>

              {studentMenuOpen && (
                <div className="absolute left-0 top-[calc(100%+0.5rem)] z-50 w-56 rounded-2xl border border-white/10 bg-brand-bg/95 p-2 shadow-2xl shadow-black/40 backdrop-blur-xl">
                  <p className="px-3 pb-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-muted">
                    Student Flow
                  </p>
                  <NavLink
                    to="/student/intake"
                    className={dropdownLinkClass}
                    onClick={() => setStudentMenuOpen(false)}
                  >
                    Setup
                  </NavLink>
                  <NavLink
                    to="/student/interview"
                    className={dropdownLinkClass}
                    onClick={() => setStudentMenuOpen(false)}
                  >
                    Interview
                  </NavLink>
                  <NavLink
                    to="/student/results"
                    className={dropdownLinkClass}
                    onClick={() => setStudentMenuOpen(false)}
                  >
                    Feedback
                  </NavLink>
                </div>
              )}
            </div>
            <NavLink to="/results" className={navLinkClass}>
              Results
            </NavLink>
            <NavLink to="/admin" className={navLinkClass}>
              Admin
            </NavLink>
          </nav>
        </div>
      </header>

      {/* Main Content with Page Transitions */}
      <main className="relative z-10 animate-fadeIn">
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/student/intake" element={<StudentIntakePage />} />
          <Route path="/student/interview" element={<StudentInterviewPage />} />
          <Route path="/student/results" element={<StudentResultsPage />} />
          <Route path="/interview" element={<InterviewPage />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={adminGuard(<AdminDashboardPage />)} />
        </Routes>
      </main>

      <style>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        .animate-fadeIn {
          animation: fadeIn 0.3s ease-out;
        }
      `}</style>
    </div>
  );
}

export default App;
