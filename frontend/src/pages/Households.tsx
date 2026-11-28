import { useEffect, useState } from 'react'
import {
  createHousehold,
  deactivateHousehold,
  getHouseholdHistory,
  getHouseholds,
} from '../api'
import { useApp } from '../context'
import { formatDate } from '../dates'
import { categoryLabel, statusLabel } from '../followupMeta'
import type { Household, HouseholdHistory } from '../types'
import { StateView } from '../components/StateView'

export function Households() {
  const { villages, selectedVillageId } = useApp()
  const [households, setHouseholds] = useState<Household[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [history, setHistory] = useState<HouseholdHistory | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [ref, setRef] = useState('')
  const [ward, setWard] = useState('')
  const [size, setSize] = useState('')
  const [villageId, setVillageId] = useState<number | ''>(selectedVillageId ?? '')

  function load() {
    setLoading(true)
    setError(null)
    getHouseholds({ search: search.trim() || undefined })
      .then((h) => {
        setHouseholds(h)
        setLoading(false)
      })
      .catch((e: Error) => {
        setError(e.message)
        setLoading(false)
      })
  }

  useEffect(load, [search])

  useEffect(() => {
    if (selectedId == null) {
      setHistory(null)
      return
    }
    getHouseholdHistory(selectedId)
      .then(setHistory)
      .catch((e: Error) => setError(e.message))
  }, [selectedId])

  async function submitAdd() {
    if (!ref.trim() || villageId === '') {
      setFormError('Reference ID and village are required.')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      await createHousehold({
        reference_id: ref.trim().toUpperCase(),
        village: villageId,
        ward: ward.trim(),
        household_size: size.trim() === '' ? null : Number(size),
      })
      setRef('')
      setWard('')
      setSize('')
      setShowAdd(false)
      load()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Failed to create household.')
    } finally {
      setSaving(false)
    }
  }

  async function onDeactivate(id: number) {
    await deactivateHousehold(id)
    load()
    setSelectedId(null)
  }

  if (selectedId != null && history) {
    const h = history.household
    const pending = history.followups.filter((f) => f.status === 'pending')
    const done = history.followups.filter((f) => f.status !== 'pending')
    return (
      <div className="screen">
        <div className="screen-head">
          <button type="button" className="btn btn-ghost" onClick={() => setSelectedId(null)}>
            ← Back
          </button>
          <h2>Household {h.reference_id}</h2>
          <p>
            {h.village_name} · {h.ward || '—'} · size {h.household_size ?? '—'} ·{' '}
            {h.is_active ? 'Active' : 'Inactive'}
          </p>
        </div>

        <div className="household-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onDeactivate(h.id)}
            disabled={!h.is_active}
          >
            Deactivate household
          </button>
        </div>

        <section className="table-card">
          <h3>Pending follow-ups ({pending.length})</h3>
          {pending.length === 0 ? (
            <p className="muted-note">None pending.</p>
          ) : (
            <ul className="fu-list">
              {pending.map((f) => (
                <li key={f.id} className={`fu-item fu-${f.status}`}>
                  <span className="fu-cat">{categoryLabel(f.category)}</span>
                  <span className="fu-meta">
                    {f.due_date ? `due ${formatDate(f.due_date)}` : 'no due date'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="table-card">
          <h3>Follow-up history ({done.length})</h3>
          {done.length === 0 ? (
            <p className="muted-note">No completed follow-ups yet.</p>
          ) : (
            <ul className="fu-list">
              {done.map((f) => (
                <li key={f.id} className={`fu-item fu-${f.status}`}>
                  <span className="fu-cat">{categoryLabel(f.category)}</span>
                  <span className="fu-meta">{statusLabel(f.status)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="table-card">
          <h3>Village survey history</h3>
          {history.village_surveys.length === 0 ? (
            <p className="muted-note">No surveys recorded for this village.</p>
          ) : (
            <ul className="fu-list">
              {history.village_surveys.map((s) => (
                <li key={s.id} className="fu-item">
                  <span className="fu-cat">{formatDate(s.survey_date)}</span>
                  <span className="fu-meta">
                    {s.households_visited} households · {s.referrals} referrals
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    )
  }

  return (
    <div className="screen">
      <div className="screen-head">
        <h2>Households</h2>
        <p>Anonymous household references — no personal identifiers.</p>
      </div>

      <div className="filter-row">
        <input
          type="search"
          className="search-input"
          placeholder="Search reference or ward…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button type="button" className="btn btn-primary" onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? 'Close' : '+ Add'}
        </button>
      </div>

      {showAdd ? (
        <div className="card form-card">
          <h3>New household</h3>
          <label className="number-field">
            <span className="number-field-label">Reference ID</span>
            <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="HH-125" />
          </label>
          <label className="number-field">
            <span className="number-field-label">Village</span>
            <select value={villageId} onChange={(e) => setVillageId(Number(e.target.value))}>
              <option value="">Select…</option>
              {villages.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </label>
          <label className="number-field">
            <span className="number-field-label">Ward / locality</span>
            <input value={ward} onChange={(e) => setWard(e.target.value)} placeholder="North" />
          </label>
          <label className="number-field">
            <span className="number-field-label">Household size (optional)</span>
            <input
              type="number"
              min={0}
              value={size}
              onChange={(e) => setSize(e.target.value)}
            />
          </label>
          {formError ? <p className="notice notice-rose">{formError}</p> : null}
          <button type="button" className="btn btn-primary" disabled={saving} onClick={submitAdd}>
            {saving ? 'Saving…' : 'Save household'}
          </button>
        </div>
      ) : null}

      {loading ? (
        <StateView kind="loading" message="Loading households…" />
      ) : error ? (
        <StateView kind="error" message={error} />
      ) : households.length === 0 ? (
        <StateView kind="empty" message="No households found." />
      ) : (
        <ul className="record-list">
          {households.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                className="record-card"
                onClick={() => setSelectedId(h.id)}
              >
                <div className="record-head">
                  <span className="record-village">{h.reference_id}</span>
                  <span className={`badge ${h.is_active ? 'badge-voice' : 'badge-manual'}`}>
                    {h.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <div className="record-worker">
                  {h.village_name} · {h.ward || '—'} · size {h.household_size ?? '—'}
                </div>
                <div className="record-metrics">
                  <span>{h.pending_followups} pending follow-up(s)</span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
