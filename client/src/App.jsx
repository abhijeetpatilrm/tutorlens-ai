import { useEffect } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import LandingPage from './pages/LandingPage'
import AdminDashboardPage from './pages/AdminDashboardPage'
import AdminLoginPage from './pages/AdminLoginPage'
import InterviewPage from './pages/InterviewPage'
import ResultsPage from './pages/ResultsPage'
import { isAdminAuthenticated } from './utils/adminAuth'
import { ensureInterviewSession } from './utils/interviewSession'

const navLinkClass = ({ isActive }) =>
  `rounded-full px-4 py-2 text-sm font-medium transition ${
    isActive
      ? 'bg-brand-primary/20 text-brand-text'
      : 'text-brand-muted hover:bg-white/5 hover:text-brand-text'
  }`

function App() {
  const location = useLocation()

  useEffect(() => {
    ensureInterviewSession()
  }, [])

  const adminGuard = (element) => {
    if (!isAdminAuthenticated()) {
      return <Navigate to="/admin/login" replace state={{ from: location }} />
    }

    return element
  }

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Background gradient orbs */}
      <div className="pointer-events-none absolute -left-28 top-16 h-72 w-72 rounded-full bg-brand-primary/20 blur-3xl animate-pulse" />
      <div className="pointer-events-none absolute -right-24 top-52 h-72 w-72 rounded-full bg-brand-accent/10 blur-3xl animate-pulse" style={{ animationDelay: '0.5s' }} />

      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-white/10 bg-brand-bg/80 backdrop-blur-xl transition-all">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-4 md:px-8">
          <NavLink to="/" className="text-lg font-bold tracking-tight text-brand-text hover:text-brand-primary transition">
            TutorLens AI
          </NavLink>
          <nav className="no-scrollbar flex max-w-[68vw] items-center gap-2 overflow-x-auto rounded-full border border-white/10 bg-white/5 p-1 md:max-w-none">
            <NavLink to="/" end className={navLinkClass}>
              Landing
            </NavLink>
            <NavLink to="/interview" className={navLinkClass}>
              Interview
            </NavLink>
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
  )
}

export default App