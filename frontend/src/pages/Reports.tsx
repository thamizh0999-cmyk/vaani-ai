import { useEffect, useMemo, useRef, useState } from 'react'
import { getReportSummary, reportDownloadUrl } from '../api'
import type { ReportQuery } from '../api'
import { useApp } from '../context'
import { formatDate } from '../dates'
import { FIELD_META } from '../fieldMeta'
import { detectReportIntent } from '../reportIntent'
import type { ReportPeriod } from '../reportIntent'
import { createRecognition } from '../speech'
import type { SpeechRecognitionInstance } from '../speech'
import type { ReportSummary } from '../types'
import { StatCard } from '../components/StatCard'
import { StateView } from '../components/StateView'

const PERIODS: { id: ReportPeriod; label: string }[] = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
]

export function Reports() {
  const { workers, villages } = useApp()
  const [period, setPeriod] = useState<ReportPeriod>('weekly')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [villageFilter, setVillageFilter] = useState<number | ''>('')
  const [workerFilter, setWorkerFilter] = useState<number | ''>('')
  const [summary, setSummary] = useState<ReportSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [listening, setListening] = useState(false)
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null)
  const voicePendingRef = useRef(false)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const transcriptRef = useRef('')

  const query: ReportQuery = useMemo(() => {
    const hasRange = Boolean(startDate && endDate)
    return {
      period,
      worker: workerFilter === '' ? undefined : workerFilter,
      village: villageFilter === '' ? undefined : villageFilter,
      start_date: hasRange ? startDate : undefined,
      end_date: hasRange ? endDate : undefined,
    }
  }, [period, startDate, endDate, workerFilter, villageFilter])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    getReportSummary(query)
      .then((s) => {
        if (!active) return
        setSummary(s)
        setLoading(false)
        if (voicePendingRef.current) {
          voicePendingRef.current = false
          setVoiceNotice(`Report generated (${s.period}). Download below.`)
        }
      })
      .catch((e: Error) => {
        if (!active) return
        setError(e.message)
        setLoading(false)
        if (voicePendingRef.current) {
          voicePendingRef.current = false
          setVoiceNotice(`Could not generate report: ${e.message}`)
        }
      })
    return () => {
      active = false
    }
  }, [query])

  function selectPeriod(p: ReportPeriod) {
    setPeriod(p)
    setStartDate('')
    setEndDate('')
  }

  function toggleVoice() {
    if (listening) {
      recognitionRef.current?.stop()
      return
    }
    const rec = createRecognition()
    if (!rec) {
      setVoiceNotice('Voice recognition is not supported in this browser.')
      return
    }
    recognitionRef.current = rec
    rec.lang = 'ta-IN'
    rec.continuous = false
    rec.interimResults = true
    rec.onstart = () => setListening(true)
    rec.onresult = (event) => {
      let finalText = ''
      let interimText = ''
      for (let i = 0; i < event.results.length; i++) {
        const chunk = event.results[i][0].transcript
        if (event.results[i].isFinal) finalText += chunk
        else interimText += chunk
      }
      transcriptRef.current = (finalText || interimText).trim()
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => {
      setListening(false)
      const text = transcriptRef.current.trim()
      transcriptRef.current = ''
      if (!text) return
      const intent = detectReportIntent(text)
      if (intent) {
        voicePendingRef.current = true
        setVoiceNotice(`Recognized "${text}" — generating ${intent} report…`)
        selectPeriod(intent)
      } else {
        setVoiceNotice(`No report intent recognized in "${text}"`)
      }
    }
    try {
      rec.start()
    } catch {
      setListening(false)
    }
  }

  const downloadUrl = reportDownloadUrl(query)

  if (loading) return <StateView kind="loading" message="Preparing report…" />
  if (error || !summary) {
    return (
      <StateView
        kind="error"
        message={`Cannot load report. Is the backend running at http://127.0.0.1:8002?\n${error ?? ''}`}
      />
    )
  }

  const maxHouseholds = Math.max(
    1,
    ...summary.daily_breakdown.map((d) => d.households_visited),
  )
  const comp = summary.completeness
  const hasRange = Boolean(startDate && endDate)

  return (
    <div className="screen">
      <div className="screen-head">
        <h2>Reports</h2>
        <p>Community health survey summary from saved records.</p>
      </div>

      <div className="segmented" role="tablist" aria-label="Report range">
        {PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={period === p.id}
            className={`segment ${period === p.id ? 'segment-active' : ''}`}
            onClick={() => selectPeriod(p.id)}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="filter-row">
        <select
          className="filter-select"
          value={workerFilter}
          onChange={(e) =>
            setWorkerFilter(e.target.value === '' ? '' : Number(e.target.value))
          }
        >
          <option value="">All workers</option>
          {workers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
        <select
          className="filter-select"
          value={villageFilter}
          onChange={(e) =>
            setVillageFilter(e.target.value === '' ? '' : Number(e.target.value))
          }
        >
          <option value="">All villages</option>
          {villages.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
      </div>

      <div className="date-range">
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          aria-label="Start date"
        />
        <span className="date-range-sep">to</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          aria-label="End date"
        />
        {hasRange ? (
          <button
            type="button"
            className="btn btn-ghost date-clear"
            onClick={() => {
              setStartDate('')
              setEndDate('')
            }}
          >
            Clear
          </button>
        ) : null}
      </div>

      <button
        type="button"
        className={`btn voice-report-btn ${listening ? 'voice-report-listening' : ''}`}
        onClick={toggleVoice}
      >
        🎙 {listening ? 'Listening…' : 'Say "generate my weekly report"'}
      </button>
      {voiceNotice ? <p className="notice notice-teal">{voiceNotice}</p> : null}

      <p className="range-note">
        {hasRange
          ? `Custom range: ${formatDate(startDate)} — ${formatDate(endDate)}`
          : `${summary.start_date} — ${summary.end_date}`}{' '}
        · {summary.totals.total_surveys} survey entry(s)
      </p>

      {summary.totals.total_surveys === 0 ? (
        <p className="notice notice-amber">No survey records in this period.</p>
      ) : null}

      <div className="stat-grid">
        {FIELD_META.map((f) => (
          <StatCard
            key={f.key}
            label={f.label}
            value={summary.totals[f.key]}
            accent={f.key === 'referrals' || f.key === 'pregnant_women' ? 'rose' : 'teal'}
          />
        ))}
      </div>

      <section className="chart-card">
        <h3>Daily activity — households visited</h3>
        <div className="bar-chart" role="img" aria-label="Bar chart of households visited per day">
          {summary.daily_breakdown.map((d) => (
            <div className="bar-col" key={d.date}>
              <div
                className="bar-fill"
                style={{ height: `${Math.round((d.households_visited / maxHouseholds) * 100)}%` }}
                title={`${d.date}: ${d.households_visited}`}
              />
              <span className="bar-label">{d.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="table-card">
        <h3>Daily breakdown</h3>
        <div className="table-scroll">
          <table className="report-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Entries</th>
                <th>Households</th>
                <th>Population</th>
                <th>Pregnant</th>
                <th>Children&lt;5</th>
                <th>Immunization</th>
                <th>Hypertension</th>
                <th>Diabetes</th>
                <th>Referrals</th>
              </tr>
            </thead>
            <tbody>
              {summary.daily_breakdown.map((d) => (
                <tr key={d.date}>
                  <td>{d.date.slice(5)}</td>
                  <td>{d.entries}</td>
                  <td>{d.households_visited}</td>
                  <td>{d.population_covered}</td>
                  <td>{d.pregnant_women}</td>
                  <td>{d.children_below_five}</td>
                  <td>{d.immunization_followups}</td>
                  <td>{d.hypertension_screened}</td>
                  <td>{d.diabetes_screened}</td>
                  <td>{d.referrals}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {summary.village_breakdown.length > 1 ? (
        <section className="table-card">
          <h3>Village breakdown</h3>
          <div className="table-scroll">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Village</th>
                  <th>Entries</th>
                  <th>Households</th>
                  <th>Pregnant</th>
                  <th>Referrals</th>
                </tr>
              </thead>
              <tbody>
                {summary.village_breakdown.map((v) => (
                  <tr key={v.village_id}>
                    <td>{v.village_name}</td>
                    <td>{v.entries}</td>
                    <td>{v.households_visited}</td>
                    <td>{v.pregnant_women}</td>
                    <td>{v.referrals}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <section className="completeness-card">
        <h3>Reporting completeness</h3>
        <p>
          {comp.days_with_entries} of {comp.days_in_period} days reported ·{' '}
          {Math.round(comp.reporting_rate * 100)}%
        </p>
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${Math.round(comp.reporting_rate * 100)}%` }}
          />
        </div>
      </section>

      <a className="btn btn-primary btn-block download-btn" href={downloadUrl}>
        Download PDF report
      </a>
    </div>
  )
}
