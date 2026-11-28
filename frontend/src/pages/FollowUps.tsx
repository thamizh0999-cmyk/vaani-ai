import { useEffect, useRef, useState } from 'react'
import {
  completeFollowUp,
  createFollowUp,
  getFollowUpDashboard,
  getFollowUps,
  getHouseholds,
  updateFollowUp,
} from '../api'
import { useApp } from '../context'
import { formatDate } from '../dates'
import { CATEGORY_OPTIONS, STATUS_OPTIONS, categoryLabel, statusLabel } from '../followupMeta'
import { extractFollowUpIntent } from '../followupIntent'
import type { FollowUpIntent } from '../followupIntent'
import { createRecognition } from '../speech'
import type { SpeechRecognitionInstance } from '../speech'
import type { FollowUp, FollowUpCategory, FollowUpDashboard, FollowUpStatus, Household } from '../types'
import { StatCard } from '../components/StatCard'
import { StateView } from '../components/StateView'

export function FollowUps() {
  const { villages, selectedWorkerId } = useApp()
  const [dashboard, setDashboard] = useState<FollowUpDashboard | null>(null)
  const [followups, setFollowups] = useState<FollowUp[]>([])
  const [households, setHouseholds] = useState<Household[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [villageFilter, setVillageFilter] = useState<number | ''>('')
  const [dueTo, setDueTo] = useState('')

  // Voice
  const [listening, setListening] = useState(false)
  const [intent, setIntent] = useState<FollowUpIntent | null>(null)
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const transcriptRef = useRef('')

  // Review form
  const [rvHousehold, setRvHousehold] = useState<number | ''>('')
  const [rvCategory, setRvCategory] = useState<FollowUpCategory>('other')
  const [rvStatus, setRvStatus] = useState<FollowUpStatus>('pending')
  const [rvDue, setRvDue] = useState('')

  // Manual form
  const [showForm, setShowForm] = useState(false)
  const [mHousehold, setMHousehold] = useState<number | ''>('')
  const [mCategory, setMCategory] = useState<FollowUpCategory>('other')
  const [mDue, setMDue] = useState('')
  const [mDesc, setMDesc] = useState('')

  function load() {
    setLoading(true)
    setError(null)
    Promise.all([
      getFollowUpDashboard(),
      getFollowUps({
        status: statusFilter || undefined,
        category: categoryFilter || undefined,
        village: villageFilter === '' ? undefined : villageFilter,
        due_to: dueTo || undefined,
      }),
      getHouseholds(),
    ])
      .then(([d, f, h]) => {
        setDashboard(d)
        setFollowups(f)
        setHouseholds(h)
        setLoading(false)
      })
      .catch((e: Error) => {
        setError(e.message)
        setLoading(false)
      })
  }

  useEffect(load, [statusFilter, categoryFilter, villageFilter, dueTo])

  async function updateStatus(id: number, status: FollowUpStatus) {
    await updateFollowUp(id, { status })
    load()
  }

  async function confirmVoice() {
    if (rvHousehold === '') {
      setVoiceNotice('Select a household before saving.')
      return
    }
    setSaving(true)
    setVoiceNotice(null)
    try {
      if (rvStatus === 'completed') {
        const res = await completeFollowUp({
          household: rvHousehold,
          category: rvCategory,
          worker: selectedWorkerId ?? undefined,
        })
        setVoiceNotice(
          res.updated_existing
            ? `Marked ${categoryLabel(rvCategory)} follow-up completed (existing).`
            : `Recorded completed ${categoryLabel(rvCategory)} follow-up.`,
        )
      } else {
        await createFollowUp({
          household: rvHousehold,
          category: rvCategory,
          worker: selectedWorkerId ?? undefined,
          due_date: rvDue || null,
          description: intent?.description ?? '',
        })
        setVoiceNotice(`Created ${categoryLabel(rvCategory)} follow-up.`)
      }
      setIntent(null)
      load()
    } catch (e) {
      setVoiceNotice(`Failed: ${e instanceof Error ? e.message : 'unknown error'}`)
    } finally {
      setSaving(false)
    }
  }

  async function submitManual() {
    if (mHousehold === '') {
      setVoiceNotice('Select a household.')
      return
    }
    setSaving(true)
    try {
      await createFollowUp({
        household: mHousehold,
        category: mCategory,
        worker: selectedWorkerId ?? undefined,
        due_date: mDue || null,
        description: mDesc.trim(),
      })
      setShowForm(false)
      setMDesc('')
      setMDue('')
      load()
    } catch (e) {
      setVoiceNotice(`Failed: ${e instanceof Error ? e.message : 'unknown error'}`)
    } finally {
      setSaving(false)
    }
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
        const c = event.results[i][0].transcript
        if (event.results[i].isFinal) finalText += c
        else interimText += c
      }
      transcriptRef.current = (finalText || interimText).trim()
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => {
      setListening(false)
      const text = transcriptRef.current.trim()
      transcriptRef.current = ''
      if (!text) return
      const it = extractFollowUpIntent(text)
      setIntent(it)
      // Pre-fill the review form from the intent.
      const match = it.householdRef
        ? households.filter((h) => h.reference_id.toLowerCase().includes(it.householdRef!.toLowerCase()))
        : []
      setRvHousehold(match.length === 1 ? match[0].id : '')
      setRvCategory(it.category ?? 'other')
      setRvStatus(it.action === 'completed' ? 'completed' : 'pending')
      setRvDue(it.dueDate ?? '')
      if (!it.householdRef) {
        setVoiceNotice('Which household? (no household reference heard)')
      } else if (match.length === 0) {
        setVoiceNotice(`No household matches "${it.householdRef}". Select one below.`)
      } else if (match.length > 1) {
        setVoiceNotice(`Multiple households match "${it.householdRef}". Confirm below.`)
      } else {
        setVoiceNotice(`Recognized: ${text}`)
      }
    }
    try {
      rec.start()
    } catch {
      setListening(false)
    }
  }

  if (loading) return <StateView kind="loading" message="Loading follow-ups…" />
  if (error) return <StateView kind="error" message={error} />
  if (!dashboard) return <StateView kind="empty" message="No follow-up data." />

  return (
    <div className="screen">
      <div className="screen-head">
        <h2>Follow-ups</h2>
        <p>Longitudinal community health follow-up tracking.</p>
      </div>

      <div className="stat-grid">
        <StatCard label="Total pending" value={dashboard.total_pending} accent="navy" />
        <StatCard label="Due today" value={dashboard.due_today} accent="teal" />
        <StatCard label="Overdue" value={dashboard.overdue} accent="rose" />
        <StatCard label="Completed" value={dashboard.completed} accent="teal" />
        <StatCard label="Referred" value={dashboard.referred} accent="amber" />
      </div>

      <button
        type="button"
        className={`btn voice-report-btn ${listening ? 'voice-report-listening' : ''}`}
        onClick={toggleVoice}
      >
        🎙 {listening ? 'Listening…' : 'Speak a follow-up update'}
      </button>
      {voiceNotice ? <p className="notice notice-teal">{voiceNotice}</p> : null}

      {intent ? (
        <div className="review-card">
          <h3>Confirm follow-up update</h3>
          <p className="muted-note">Transcript: “{intent.description}”</p>
          <label className="number-field">
            <span className="number-field-label">Household</span>
            <select value={rvHousehold} onChange={(e) => setRvHousehold(Number(e.target.value))}>
              <option value="">Select…</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.reference_id} — {h.village_name}
                </option>
              ))}
            </select>
          </label>
          <label className="number-field">
            <span className="number-field-label">Category</span>
            <select value={rvCategory} onChange={(e) => setRvCategory(e.target.value as FollowUpCategory)}>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="number-field">
            <span className="number-field-label">Status</span>
            <select value={rvStatus} onChange={(e) => setRvStatus(e.target.value as FollowUpStatus)}>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
            </select>
          </label>
          <label className="number-field">
            <span className="number-field-label">Due date (optional)</span>
            <input type="date" value={rvDue} onChange={(e) => setRvDue(e.target.value)} />
          </label>
          <div className="review-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setIntent(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={confirmVoice}>
              {saving ? 'Saving…' : 'Confirm & Save'}
            </button>
          </div>
        </div>
      ) : null}

      <div className="filter-row">
        <select
          className="filter-select"
          value={villageFilter}
          onChange={(e) => setVillageFilter(e.target.value === '' ? '' : Number(e.target.value))}
        >
          <option value="">All villages</option>
          {villages.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
        <select
          className="filter-select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="">All categories</option>
          {CATEGORY_OPTIONS.map((c) => (
            <option key={c.value} value={c.value}>
              {c.label}
            </option>
          ))}
        </select>
        <select
          className="filter-select"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>

      <div className="date-range">
        <input
          type="date"
          value={dueTo}
          onChange={(e) => setDueTo(e.target.value)}
          aria-label="Due on or before"
        />
        <span className="date-range-sep">due on or before</span>
        {dueTo ? (
          <button type="button" className="btn btn-ghost date-clear" onClick={() => setDueTo('')}>
            Clear
          </button>
        ) : null}
      </div>

      <button type="button" className="btn btn-ghost" onClick={() => setShowForm((v) => !v)}>
        {showForm ? 'Close form' : '+ New follow-up'}
      </button>

      {showForm ? (
        <div className="card form-card">
          <label className="number-field">
            <span className="number-field-label">Household</span>
            <select value={mHousehold} onChange={(e) => setMHousehold(Number(e.target.value))}>
              <option value="">Select…</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.reference_id} — {h.village_name}
                </option>
              ))}
            </select>
          </label>
          <label className="number-field">
            <span className="number-field-label">Category</span>
            <select value={mCategory} onChange={(e) => setMCategory(e.target.value as FollowUpCategory)}>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="number-field">
            <span className="number-field-label">Due date (optional)</span>
            <input type="date" value={mDue} onChange={(e) => setMDue(e.target.value)} />
          </label>
          <label className="number-field">
            <span className="number-field-label">Description</span>
            <input value={mDesc} onChange={(e) => setMDesc(e.target.value)} />
          </label>
          <button type="button" className="btn btn-primary" disabled={saving} onClick={submitManual}>
            {saving ? 'Saving…' : 'Create follow-up'}
          </button>
        </div>
      ) : null}

      {followups.length === 0 ? (
        <StateView kind="empty" message="No follow-ups match the filters." />
      ) : (
        <ul className="fu-list">
          {followups.map((f) => (
            <li key={f.id} className={`fu-item fu-${f.status}`}>
              <div className="fu-head">
                <span className="fu-ref">{f.household_ref}</span>
                <span className="fu-cat">{categoryLabel(f.category)}</span>
                <span className={`badge badge-${f.status === 'pending' ? 'demo' : f.status === 'completed' ? 'voice' : 'manual'}`}>
                  {statusLabel(f.status)}
                </span>
              </div>
              <div className="fu-meta">
                {f.village_name}
                {f.due_date ? ` · due ${formatDate(f.due_date)}` : ''}
                {f.worker_name ? ` · ${f.worker_name}` : ''}
              </div>
              <div className="fu-actions">
                {f.status === 'pending' ? (
                  <>
                    <button type="button" className="btn btn-primary" onClick={() => updateStatus(f.id, 'completed')}>
                      Complete
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => updateStatus(f.id, 'referred')}>
                      Refer
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => updateStatus(f.id, 'cancelled')}>
                      Cancel
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn btn-ghost" onClick={() => updateStatus(f.id, 'pending')}>
                    Reopen
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
