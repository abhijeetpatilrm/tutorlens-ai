import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'
import SectionContainer from '../components/SectionContainer'
import { saveAdminSession } from '../utils/adminAuth'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

function AdminLoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const fromPath = location.state?.from?.pathname || '/admin'

  const handleSubmit = async (event) => {
    event.preventDefault()
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      })

      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload?.error || 'Unable to log in.')
      }

      saveAdminSession(payload)
      navigate(fromPath, { replace: true })
    } catch (loginError) {
      setError(loginError.message || 'Login failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <SectionContainer className="pb-12 pt-12 md:pb-20 md:pt-20">
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="flex flex-col justify-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-muted">Admin Access</p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight text-brand-text md:text-5xl">Secure shortlist review</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-brand-muted md:text-base">
            Sign in to review candidate evaluations, export shortlists, and manage recruiter decisions with protected access.
          </p>
          <div className="mt-6 grid gap-3 text-sm text-brand-muted md:grid-cols-2">
            {[
              'JWT-protected dashboard access',
              'Read-only shortlist review mode',
              'CSV export for recruiter workflows',
              'Server-side authorization checks',
            ].map((item) => (
              <div key={item} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                {item}
              </div>
            ))}
          </div>
        </div>

        <Card className="border-white/15 bg-gradient-to-br from-white/8 to-white/4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">Recruiter Login</p>
              <h2 className="mt-2 text-2xl font-bold text-brand-text">Access the admin dashboard</h2>
            </div>

            <label className="block space-y-2">
              <span className="text-sm font-medium text-brand-text">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@company.com"
                autoComplete="email"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-brand-text outline-none transition focus:border-brand-primary/50"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-sm font-medium text-brand-text">Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter admin password"
                autoComplete="current-password"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-brand-text outline-none transition focus:border-brand-primary/50"
              />
            </label>

            {error && (
              <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                {error}
              </div>
            )}

            <Button type="submit" loading={loading} className="w-full">
              Sign in to Dashboard
            </Button>

            <p className="text-xs leading-6 text-brand-muted">
              Authentication uses JWT and server-side credential verification. If credentials are not configured, set <span className="font-semibold">ADMIN_EMAIL</span>, <span className="font-semibold">ADMIN_PASSWORD_HASH</span>, and <span className="font-semibold">JWT_SECRET</span>.
            </p>
          </form>
        </Card>
      </div>
    </SectionContainer>
  )
}

export default AdminLoginPage
