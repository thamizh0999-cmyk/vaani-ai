import { useEffect, useState } from 'react'
import { getDashboard, getFollowUpDashboard, getReportSummary, getSurveys } from '../api'
import { useApp } from '../context'
import { daysAgoISO, todayISO } from '../dates'
import { FIELD_META } from '../fieldMeta'
import type { DashboardData, FollowUpDashboard, ReportSummary, SurveyEntry } from '../types'
import { StatCard } from '../components/StatCard'
import { WorkerVillagePicker } from '../components/WorkerVillagePicker'
import { StateView } from '../components/StateView'

export function Dashboard() {
  const { workers, selectedWorkerId, selectedVillageId, navigate, error: ctxError } = useApp()
  const [data, setData] = useState<DashboardData | null>(null)
  const [surveys, setSurveys] = useState<SurveyEntry[]>([])
  const [report, setReport] = useState<ReportSummary | null>(null)
  const [fuDash, setFuDash] = useState<FollowUpDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    Promise.all([
      getDashboard(),
      getSurveys(),
      getReportSummary({ period: 'weekly' }),
      getFollowUpDashboard(),
    ])
      .then(([d, s, r, f]) => {
        if (!active) return
        setData(d)
        setSurveys(s)
        setReport(r)
        setFuDash(f)
        setLoading(false)
      })
      .catch((e: Error) => {
        if (!active) return
        setError(e.message)
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const worker = workers.find((w) => w.id === selectedWorkerId)
  const today = todayISO()
  const weekAgo = daysAgoISO(7)

  const todayHouseholds = surveys
    .filter((s) => s.survey_date === today && (selectedVillageId == null || s.village === selectedVillageId))
    .reduce((sum, s) => sum + (s.households_visited ?? 0), 0)

  const weekSurveys = surveys.filter((s) => s.survey_date >= weekAgo && s.survey_date <= today).length

  if (loading) return <StateView kind="loading" message="Loading dashboard…" />
  if (error || ctxError) {
    return (
      <StateView
        kind="error"
        message={`Cannot load data. Is the backend running at http://127.0.0.1:8002?\n${error ?? ctxError ?? ''}`}
      />
    )
  }
  if (!data) return <StateView kind="empty" message="No dashboard data available." />

  const totals = data.totals

  // Analytics
  const trendMax = Math.max(1, ...(report?.daily_breakdown ?? []).map((d) => d.households_visited))
  const villageMax = Math.max(1, ...data.by_village.map((v) => v.households_visited))
  const fuTotal = fuDash
    ? Object.values(fuDash.by_category).reduce((s, c) => s + c.total, 0)
    : 0
  const completionRate = fuTotal ? Math.round((fuDash?.completed ?? 0) / fuTotal * 100) : 0
  const pendingPct = fuTotal ? Math.round((fuDash?.total_pending ?? 0) / fuTotal * 100) : 0
  const completedPct = fuTotal ? Math.round((fuDash?.completed ?? 0) / fuTotal * 100) : 0
  const maternalTotal = (totals.pregnant_women ?? 0) + (fuDash?.by_category.maternal?.total ?? 0)
  const childTotal =
    (totals.children_below_five ?? 0) +
    (fuDash?.by_category.child?.total ?? 0) +
    (fuDash?.by_category.immunization?.total ?? 0)

  return (
    <div className="screen">
      <div className="welcome">
        <h2>வணக்கம்! Welcome to VAANI AI</h2>
        <p>
          {worker ? `${worker.name} · ${worker.worker_id}` : 'ASHA worker'} —{' '}
          {worker?.assigned_village ? worker.assigned_village.name : 'Village not assigned'}
        </p>
      </div>

      <WorkerVillagePicker />

      <div className="stat-grid">
        <StatCard label="Today's households visited" value={todayHouseholds} accent="teal" />
        <StatCard label="Population covered" value={totals.population_covered} accent="navy" />
        <StatCard label="Pregnant women" value={totals.pregnant_women} accent="rose" />
        <StatCard label="Children below five" value={totals.children_below_five} accent="amber" />
        <StatCard
          label="Pending immunization follow-ups"
          value={totals.immunization_followups}
          accent="indigo"
        />
        <StatCard label="Surveys this week" value={weekSurveys} accent="teal" subtitle="last 7 days" />
      </div>

      <section className="analytics">
        <h3>Analytics</h3>

        <div className="chart-card">
          <h4>Weekly reporting trend — households visited</h4>
          <div className="bar-chart" role="img" aria-label="Households visited per day this week">
            {(report?.daily_breakdown ?? []).map((d) => (
              <div className="bar-col" key={d.date}>
                <div
                  className="bar-fill"
                  style={{ height: `${Math.round((d.households_visited / trendMax) * 100)}%` }}
                  title={`${d.date}: ${d.households_visited}`}
                />
                <span className="bar-label">{d.date.slice(8)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="chart-card">
          <h4>Village-wise household visits</h4>
          {data.by_village.map((v) => (
            <div className="h-bar-row" key={v.village_id}>
              <span className="h-bar-label">{v.village_name}</span>
              <div className="h-bar-track">
                <div
                  className="h-bar-fill"
                  style={{ width: `${Math.round((v.households_visited / villageMax) * 100)}%` }}
                />
              </div>
              <span className="h-bar-value">{v.households_visited}</span>
            </div>
          ))}
        </div>

        <div className="chart-card">
          <h4>Follow-up completion</h4>
          <p>
            {fuDash?.completed ?? 0} of {fuTotal} completed · {completionRate}%
          </p>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${completionRate}%` }} />
          </div>
          <div className="stacked-bar" role="img" aria-label="Pending versus completed follow-ups">
            <div className="stacked-pending" style={{ width: `${pendingPct}%` }} />
            <div className="stacked-completed" style={{ width: `${completedPct}%` }} />
          </div>
          <div className="stacked-legend">
            <span><i className="dot dot-pending" /> Pending ({fuDash?.total_pending ?? 0})</span>
            <span><i className="dot dot-completed" /> Completed ({fuDash?.completed ?? 0})</span>
          </div>
        </div>

        <div className="stat-grid">
          <StatCard label="Maternal health activity" value={maternalTotal} accent="rose" />
          <StatCard label="Child health activity" value={childTotal} accent="teal" />
        </div>

        <div className="chart-card">
          <h4>Category-wise survey activity</h4>
          {FIELD_META.map((f) => {
            const max = Math.max(1, ...FIELD_META.map((x) => totals[x.key]))
            return (
              <div className="h-bar-row" key={f.key}>
                <span className="h-bar-label">{f.label}</span>
                <div className="h-bar-track">
                  <div
                    className="h-bar-fill h-bar-teal"
                    style={{ width: `${Math.round((totals[f.key] / max) * 100)}%` }}
                  />
                </div>
                <span className="h-bar-value">{totals[f.key]}</span>
              </div>
            )
          })}
        </div>
      </section>

      <section className="quick-actions">
        <h3>Quick actions</h3>
        <div className="quick-grid">
          <button type="button" className="quick-card quick-teal" onClick={() => navigate('voice')}>
            <span className="quick-icon">🎙</span>
            <span className="quick-title">Speak to VAANI</span>
            <span className="quick-sub">Record a survey</span>
          </button>
          <button type="button" className="quick-card quick-navy" onClick={() => navigate('register')}>
            <span className="quick-icon">☰</span>
            <span className="quick-title">Survey Register</span>
            <span className="quick-sub">View all records</span>
          </button>
          <button type="button" className="quick-card quick-teal" onClick={() => navigate('reports')}>
            <span className="quick-icon">▤</span>
            <span className="quick-title">Reports</span>
            <span className="quick-sub">Weekly summary</span>
          </button>
        </div>
      </section>
    </div>
  )
}
