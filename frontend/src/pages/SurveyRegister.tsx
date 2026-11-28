import { useEffect, useMemo, useState } from 'react'
import { getSurveys } from '../api'
import { useApp } from '../context'
import { formatDate } from '../dates'
import { fieldLabel } from '../fieldMeta'
import type { FieldKey, SurveyEntry } from '../types'
import { StateView } from '../components/StateView'

export function SurveyRegister() {
  const { villages } = useApp()
  const [surveys, setSurveys] = useState<SurveyEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [villageFilter, setVillageFilter] = useState<number | ''>('')
  const [selectedId, setSelectedId] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    getSurveys()
      .then((s) => {
        if (!active) return
        setSurveys(s)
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return surveys.filter((s) => {
      if (villageFilter !== '' && s.village !== villageFilter) return false
      if (!q) return true
      return (
        s.village_name.toLowerCase().includes(q) ||
        s.worker_name.toLowerCase().includes(q)
      )
    })
  }, [surveys, search, villageFilter])

  if (loading) return <StateView kind="loading" message="Loading survey register…" />
  if (error) {
    return (
      <StateView
        kind="error"
        message={`Cannot load records. Is the backend running at http://127.0.0.1:8002?\n${error}`}
      />
    )
  }

  return (
    <div className="screen">
      <div className="screen-head">
        <h2>Survey Register</h2>
        <p>{surveys.length} record(s) in the database.</p>
      </div>

      <div className="filter-row">
        <input
          type="search"
          className="search-input"
          placeholder="Search village or worker…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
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

      {filtered.length === 0 ? (
        <StateView kind="empty" message="No survey records found." />
      ) : (
        <ul className="record-list">
          {filtered.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className={`record-card ${selectedId === s.id ? 'record-card-open' : ''}`}
                onClick={() => setSelectedId(selectedId === s.id ? null : s.id)}
              >
                <div className="record-head">
                  <span className="record-village">{s.village_name}</span>
                  <span className="record-date">{formatDate(s.survey_date)}</span>
                </div>
                <div className="record-worker">{s.worker_name}</div>
                <div className="record-metrics">
                  <span>{s.households_visited ?? '—'} households</span>
                  <span>{s.population_covered ?? '—'} people</span>
                  <span>{s.referrals ?? '—'} referrals</span>
                </div>
              </button>
              {selectedId === s.id ? (
                <div className="record-detail">
                  {Object.entries({
                    households_visited: s.households_visited,
                    population_covered: s.population_covered,
                    pregnant_women: s.pregnant_women,
                    children_below_five: s.children_below_five,
                    immunization_followups: s.immunization_followups,
                    hypertension_screened: s.hypertension_screened,
                    diabetes_screened: s.diabetes_screened,
                    referrals: s.referrals,
                  }).map(([key, value]) => (
                    <div className="record-detail-row" key={key}>
                      <span>{fieldLabel(key as FieldKey)}</span>
                      <strong>{value === null ? '—' : value}</strong>
                    </div>
                  ))}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
