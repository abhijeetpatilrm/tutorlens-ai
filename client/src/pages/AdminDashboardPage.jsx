import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Button from '../components/Button'
import Card from '../components/Card'
import SectionContainer from '../components/SectionContainer'
import { clearAdminSession, getAdminAuthHeaders, getAdminProfile } from '../utils/adminAuth'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000'

const decisionLabelMap = {
  strongly_recommend: { label: 'Strongly Recommend', tone: 'text-emerald-300', badge: 'bg-emerald-500/15 border-emerald-500/30' },
  recommend: { label: 'Recommend', tone: 'text-cyan-300', badge: 'bg-cyan-500/15 border-cyan-500/30' },
  consider: { label: 'Consider', tone: 'text-amber-300', badge: 'bg-amber-500/15 border-amber-500/30' },
  reject: { label: 'Reject', tone: 'text-rose-300', badge: 'bg-rose-500/15 border-rose-500/30' },
}

function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString()
}

function formatScore(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '0.0'
  return value.toFixed(1)
}

function exportCsv(rows) {
  const headers = [
    'sessionId',
    'recommendation',
    'overallScore',
    'clarityScore',
    'patienceScore',
    'warmthScore',
    'teachingScore',
    'evaluatedAt',
    'summary',
  ]

  const escapeCsv = (value) => {
    const text = value === null || value === undefined ? '' : String(value)
    return `"${text.replaceAll('"', '""')}"`
  }

  const csv = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((key) =>
          escapeCsv(
            key === 'summary'
              ? row.summary
              : key === 'evaluatedAt'
                ? formatDateTime(row.evaluatedAt)
                : row[key],
          ),
        )
        .join(','),
    ),
  ].join('\n')

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `tutorlens-shortlist-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function AdminDashboardPage() {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedDecision, setSelectedDecision] = useState('all')
  const [search, setSearch] = useState('')
  const [minScore, setMinScore] = useState('')
  const [sortBy, setSortBy] = useState('score')
  const [selectedId, setSelectedId] = useState(null)

  const fetchEvaluations = async () => {
    setLoading(true)
    setError('')

    try {
      const params = new URLSearchParams()
      params.set('limit', '100')
      params.set('sortBy', sortBy)
      if (selectedDecision !== 'all') params.set('decision', selectedDecision)
      if (search.trim()) params.set('search', search.trim())
      if (minScore.trim()) params.set('minScore', minScore.trim())

      const response = await fetch(`${API_BASE_URL}/api/admin/evaluations?${params.toString()}`, {
        headers: {
          ...getAdminAuthHeaders(),
        },
      })
      const payload = await response.json()

      if (!response.ok) {
        if (response.status === 401) {
          clearAdminSession()
          navigate('/admin/login', { replace: true })
          return
        }
        throw new Error(payload?.error || 'Unable to load shortlist data.')
      }

      setItems(Array.isArray(payload.items) ? payload.items : [])
      setSummary(payload.summary || null)
      setSelectedId((current) => current || payload.items?.[0]?.id || null)
    } catch (fetchError) {
      setError(fetchError.message || 'Failed to load admin shortlist.')
      setItems([])
      setSummary(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchEvaluations()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const selectedItem = useMemo(
    () => items.find((item) => item.id === selectedId) || items[0] || null,
    [items, selectedId],
  )

  const visibleDecisionMeta = (decision) => decisionLabelMap[decision] || decisionLabelMap.consider

  const handleExport = () => {
    exportCsv(items)
  }

  const handleLogout = () => {
    clearAdminSession()
    navigate('/admin/login', { replace: true })
  }

  const adminProfile = getAdminProfile()

  return (
    <SectionContainer className="pb-12 pt-10 md:pb-20 md:pt-14">
      <div className="mx-auto max-w-7xl">
        <div className="flex flex-col gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-muted">Recruiter Shortlist</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-brand-text md:text-5xl">Admin Dashboard</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-brand-muted md:text-base">
              Review candidate evaluations, sort by shortlist score, and export results for recruiter decision-making.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="hidden flex-col justify-center pr-3 text-right md:flex">
              <span className="text-xs uppercase tracking-[0.18em] text-brand-muted">Signed in as</span>
              <span className="text-sm font-semibold text-brand-text">{adminProfile?.name || adminProfile?.email || 'Admin'}</span>
            </div>
            <Button variant="secondary" onClick={fetchEvaluations} loading={loading}>
              Refresh
            </Button>
            <Button onClick={handleExport} disabled={!items.length}>
              Export CSV
            </Button>
            <Button variant="secondary" onClick={handleLogout}>
              Logout
            </Button>
          </div>
        </div>

        {error && (
          <Card className="mt-6 border-amber-500/20 bg-amber-500/10 text-amber-100">
            <p className="text-sm font-medium">{error}</p>
            <p className="mt-1 text-xs text-amber-100/80">
              If you want live shortlist data, set <span className="font-semibold">DATABASE_ENABLED=true</span> and point <span className="font-semibold">DATABASE_URL</span> to PostgreSQL.
            </p>
          </Card>
        )}

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          {[
            { label: 'Total Candidates', value: summary?.total ?? items.length },
            { label: 'Strongly Recommend', value: summary?.stronglyRecommend ?? items.filter((item) => item.recommendation === 'strongly_recommend').length },
            { label: 'Recommend', value: summary?.recommended ?? items.filter((item) => item.recommendation === 'recommend').length },
            { label: 'Consider', value: summary?.consider ?? items.filter((item) => item.recommendation === 'consider').length },
            { label: 'Average Score', value: summary ? formatScore(summary.averageScore) : formatScore(items.reduce((acc, item) => acc + (item.overallScore || 0), 0) / Math.max(items.length, 1)) },
          ].map((metric) => (
            <Card key={metric.label} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">{metric.label}</p>
              <p className="text-3xl font-bold text-brand-text">{metric.value}</p>
            </Card>
          ))}
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-[1.5fr_0.9fr]">
          <Card className="space-y-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-xl font-semibold text-brand-text">Shortlist Table</h2>
                <p className="text-sm text-brand-muted">Sorted by score by default. Click a row to inspect the candidate summary.</p>
              </div>
              <div className="flex flex-wrap gap-3">
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onKeyDown={(event) => event.key === 'Enter' && fetchEvaluations()}
                  placeholder="Search session or summary"
                  className="min-w-[220px] rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-brand-text placeholder:text-brand-muted/60 outline-none ring-0 transition focus:border-brand-primary/50"
                />
                <select
                  value={selectedDecision}
                  onChange={(event) => setSelectedDecision(event.target.value)}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-brand-text outline-none transition focus:border-brand-primary/50"
                >
                  <option value="all">All Decisions</option>
                  <option value="strongly_recommend">Strongly Recommend</option>
                  <option value="recommend">Recommend</option>
                  <option value="consider">Consider</option>
                  <option value="reject">Reject</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-brand-text outline-none transition focus:border-brand-primary/50"
                >
                  <option value="score">Sort by Score</option>
                  <option value="latest">Sort by Latest</option>
                </select>
                <input
                  value={minScore}
                  onChange={(event) => setMinScore(event.target.value)}
                  placeholder="Min score"
                  type="number"
                  min="1"
                  max="5"
                  step="0.1"
                  className="w-28 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-brand-text placeholder:text-brand-muted/60 outline-none transition focus:border-brand-primary/50"
                />
                <Button variant="secondary" onClick={fetchEvaluations} loading={loading}>
                  Apply
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/10">
              <table className="min-w-full divide-y divide-white/10 text-left text-sm">
                <thead className="bg-white/5 text-brand-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Session</th>
                    <th className="px-4 py-3 font-semibold">Decision</th>
                    <th className="px-4 py-3 font-semibold">Score</th>
                    <th className="px-4 py-3 font-semibold">Teaching</th>
                    <th className="px-4 py-3 font-semibold">Evaluated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 bg-white/[0.03]">
                  {loading && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-brand-muted">
                        Loading shortlist data...
                      </td>
                    </tr>
                  )}

                  {!loading && items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-brand-muted">
                        No shortlist data available yet.
                      </td>
                    </tr>
                  )}

                  {items.map((item) => {
                    const meta = visibleDecisionMeta(item.recommendation)
                    const isSelected = item.id === selectedItem?.id

                    return (
                      <tr
                        key={item.id}
                        onClick={() => setSelectedId(item.id)}
                        className={`cursor-pointer transition hover:bg-white/5 ${isSelected ? 'bg-brand-primary/10' : ''}`}
                      >
                        <td className="px-4 py-4">
                          <div className="font-semibold text-brand-text">{item.sessionId}</div>
                          <div className="text-xs text-brand-muted">{formatDateTime(item.evaluatedAt)}</div>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${meta.badge} ${meta.tone}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-4 py-4 font-semibold text-brand-text">{formatScore(item.overallScore)}</td>
                        <td className="px-4 py-4 text-brand-text">{formatScore(item.teachingScore)}</td>
                        <td className="px-4 py-4 text-brand-muted">{formatDateTime(item.evaluatedAt)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="space-y-5">
            {selectedItem ? (
              <>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-muted">Selected Candidate</p>
                  <h2 className="mt-2 text-2xl font-bold text-brand-text">{selectedItem.sessionId}</h2>
                  <p className="mt-1 text-sm text-brand-muted">Evaluated {formatDateTime(selectedItem.evaluatedAt)}</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'Clarity', value: selectedItem.clarityScore },
                    { label: 'Patience', value: selectedItem.patienceScore },
                    { label: 'Warmth', value: selectedItem.warmthScore },
                    { label: 'Teaching', value: selectedItem.teachingScore },
                  ].map((metric) => (
                    <div key={metric.label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                      <p className="text-xs uppercase tracking-[0.16em] text-brand-muted">{metric.label}</p>
                      <p className="mt-2 text-2xl font-bold text-brand-text">{formatScore(metric.value)}</p>
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-muted">Summary</p>
                  <p className="mt-3 text-sm leading-6 text-brand-text">{selectedItem.summary}</p>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-muted">Strengths</p>
                  <ul className="mt-3 space-y-2 text-sm text-brand-text">
                    {(selectedItem.strengths || []).map((item) => (
                      <li key={item} className="rounded-xl border border-emerald-500/15 bg-emerald-500/8 px-3 py-2">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-muted">Improvements</p>
                  <ul className="mt-3 space-y-2 text-sm text-brand-text">
                    {(selectedItem.improvements || []).map((item) => (
                      <li key={item} className="rounded-xl border border-amber-500/15 bg-amber-500/8 px-3 py-2">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-muted">Model</p>
                  <p className="mt-2 text-sm text-brand-text">{selectedItem.evaluatorModel}</p>
                </div>
              </>
            ) : (
              <p className="text-sm text-brand-muted">Select a candidate row to inspect details.</p>
            )}
          </Card>
        </div>

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-xs text-brand-muted">
          This dashboard currently runs in read-only mode. Authentication and role-based access come next.
        </div>
      </div>
    </SectionContainer>
  )
}

export default AdminDashboardPage