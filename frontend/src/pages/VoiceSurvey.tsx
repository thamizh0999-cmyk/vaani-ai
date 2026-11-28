import { useEffect, useRef, useState } from 'react'
import { ApiError, createSurvey } from '../api'
import { useApp } from '../context'
import { todayISO } from '../dates'
import { extractFields } from '../extract'
import type { ExtractedValues } from '../extract'
import { FIELD_META } from '../fieldMeta'
import { createRecognition, speechSupported } from '../speech'
import type { SpeechLang, SpeechRecognitionInstance } from '../speech'
import type { FieldKey, SurveyEntry, SurveyPayload } from '../types'
import { LanguageSelector } from '../components/LanguageSelector'
import { MicButton } from '../components/MicButton'
import { WorkerVillagePicker } from '../components/WorkerVillagePicker'

type InputMode = 'voice' | 'demo' | 'manual' | null

const SAMPLE_TAMIL =
  'இன்று 20 வீடுகளுக்கு சென்றேன். 10 கர்ப்பிணி பெண்கள் உள்ளனர். 6 குழந்தைகளுக்கு தடுப்பூசி பின்தொடர்தல் தேவை. 15 பேருக்கு ரத்த அழுத்த பரிசோதனை செய்தேன். 12 பேருக்கு சர்க்கரை பரிசோதனை செய்தேன். 2 பேரை மருத்துவமனைக்கு பரிந்துரை செய்தேன்.'

const SAMPLE_ENGLISH =
  'Today I visited 20 households. 10 pregnant women are there. 6 children need immunization follow-up. 15 people got blood pressure checked. 12 people got sugar checked. 2 were referred to hospital.'

function emptyValues(): ExtractedValues {
  return {
    households_visited: null,
    population_covered: null,
    pregnant_women: null,
    children_below_five: null,
    immunization_followups: null,
    hypertension_screened: null,
    diabetes_screened: null,
    referrals: null,
  }
}

export function VoiceSurvey() {
  const { selectedWorkerId, selectedVillageId, navigate } = useApp()
  const supported = speechSupported()

  const [lang, setLang] = useState<SpeechLang>('ta-IN')
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [mode, setMode] = useState<InputMode>(null)
  const [values, setValues] = useState<ExtractedValues>(emptyValues)
  const [surveyDate, setSurveyDate] = useState(todayISO())
  const [speechError, setSpeechError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saved, setSaved] = useState<SurveyEntry | null>(null)
  const [reviewing, setReviewing] = useState(false)

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const transcriptRef = useRef('')
  const shouldListenRef = useRef(false)
  const savingRef = useRef(false)

  useEffect(() => {
    return () => {
      shouldListenRef.current = false
      recognitionRef.current?.abort()
      recognitionRef.current = null
    }
  }, [])

  function commit(text: string, inputMode: InputMode) {
    const trimmed = text.trim()
    setTranscript(trimmed)
    setMode(inputMode)
    setSaved(null)
    setValues(trimmed ? extractFields(trimmed) : emptyValues())
  }

  function finishListening() {
    setListening(false)
    const text = transcriptRef.current.trim()
    transcriptRef.current = ''
    if (text) commit(text, 'voice')
  }

  function startRecognitionSession() {
    if (!shouldListenRef.current) return

    const rec = createRecognition()
    if (!rec) {
      shouldListenRef.current = false
      setSpeechError('Speech recognition is not supported in this browser.')
      finishListening()
      return
    }

    recognitionRef.current = rec
    let sessionFinal = ''

    rec.lang = lang
    rec.continuous = true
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

      sessionFinal = finalText

      const shown = [
        transcriptRef.current,
        sessionFinal,
        interimText,
      ].filter(Boolean).join(' ').trim()

      setTranscript(shown)
    }

    rec.onerror = (event) => {
      if (event.error === 'no-speech' || event.error === 'aborted') return

      shouldListenRef.current = false

      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setSpeechError('Microphone access denied. Allow microphone permission or use the sample below.')
      } else {
        setSpeechError(`Recognition error: ${event.error}`)
      }
    }

    rec.onend = () => {
      if (recognitionRef.current === rec) {
        recognitionRef.current = null
      }

      transcriptRef.current = [
        transcriptRef.current,
        sessionFinal,
      ].filter(Boolean).join(' ').trim()

      if (shouldListenRef.current) {
        window.setTimeout(() => {
          if (shouldListenRef.current) startRecognitionSession()
        }, 250)
      } else {
        finishListening()
      }
    }

    try {
      rec.start()
    } catch {
      shouldListenRef.current = false
      setSpeechError('Could not start microphone. Please try again.')
      finishListening()
    }
  }

  function startListening() {
    if (shouldListenRef.current) return

    transcriptRef.current = ''
    setTranscript('')
    setSpeechError(null)
    setSaved(null)

    shouldListenRef.current = true
    startRecognitionSession()
  }

  function stopListening() {
    shouldListenRef.current = false

    if (recognitionRef.current) {
      recognitionRef.current.stop()
    } else {
      finishListening()
    }
  }

  function toggleMic() {
    if (shouldListenRef.current) stopListening()
    else startListening()
  }

  function updateField(key: FieldKey, raw: string) {
    const trimmed = raw.trim()
    if (trimmed === '') {
      setValues((prev) => ({ ...prev, [key]: null }))
      return
    }
    const n = parseInt(trimmed, 10)
    setValues((prev) => ({ ...prev, [key]: Number.isNaN(n) ? 0 : Math.max(0, n) }))
  }

  async function confirmAndSave() {
    if (savingRef.current) return
    if (selectedWorkerId == null || selectedVillageId == null) {
      setSaveError('Select an ASHA worker and village before saving.')
      return
    }
    if (!surveyDate) {
      setSaveError('Select a survey date.')
      return
    }

    const payload: SurveyPayload = {
      worker: selectedWorkerId,
      village: selectedVillageId,
      survey_date: surveyDate,
      // Unmentioned fields stay null (missing), never silently 0.
      ...values,
    }

    savingRef.current = true
    setSaving(true)
    setSaveError(null)
    try {
      const entry = await createSurvey(payload)
      setSaved(entry)
      setReviewing(false)
      setTranscript('')
      setMode(null)
      setValues(emptyValues())
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length > 0) {
        const msgs = Object.entries(e.fields)
          .map(([field, messages]) => `${field}: ${messages.join(', ')}`)
          .join(' · ')
        setSaveError(msgs)
      } else {
        setSaveError(e instanceof Error ? e.message : 'Failed to save survey.')
      }
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const modeBadge =
    mode === 'voice'
      ? 'Voice input'
      : mode === 'demo'
        ? 'Demo input'
        : mode === 'manual'
          ? 'Manual input'
          : null

  return (
    <div className="screen">
      <div className="screen-head">
        <h2>Speak to VAANI</h2>
        <p>Describe your survey in Tamil, English or Hindi.</p>
      </div>

      <WorkerVillagePicker />

      <LanguageSelector value={lang} onChange={setLang} disabled={listening} />

      <div className="voice-panel">
        <MicButton listening={listening} disabled={false} onClick={toggleMic} />

        {!supported ? (
          <p className="notice notice-amber">
            Microphone speech recognition is not available in this browser. Use the sample or type
            your survey below.
          </p>
        ) : null}
        {speechError ? <p className="notice notice-rose">{speechError}</p> : null}

        <div className="transcript-box">
          <div className="transcript-head">
            <span className="transcript-label">Recognized speech</span>
            {modeBadge ? <span className={`badge badge-${mode}`}>{modeBadge}</span> : null}
          </div>
          <p className={`transcript-text ${transcript ? '' : 'transcript-empty'}`}>
            {transcript || 'Your spoken words will appear here…'}
          </p>
          <textarea
            className="transcript-input"
            rows={3}
            placeholder="…or type / paste the survey text here"
            value={transcript}
            onChange={(e) => commit(e.target.value, 'manual')}
          />
          <div className="demo-row">
            <button type="button" className="btn btn-ghost" onClick={() => commit(SAMPLE_TAMIL, 'demo')}>
              Load sample (Tamil · demo)
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => commit(SAMPLE_ENGLISH, 'demo')}>
              Load sample (English · demo)
            </button>
          </div>
        </div>
      </div>

      <section className="extract-section">
        <div className="section-title-row">
          <h3>Extracted details</h3>
          <span className="muted-note">Edit if needed</span>
        </div>
        <label className="date-field">
          <span>Survey date</span>
          <input type="date" value={surveyDate} onChange={(e) => setSurveyDate(e.target.value)} />
        </label>
        <div className="field-grid">
          {FIELD_META.map((f) => (
            <label className="number-field" key={f.key}>
              <span className="number-field-label">
                {f.label} <em>{f.ta}</em>
              </span>
              <input
                type="number"
                min={0}
                inputMode="numeric"
                placeholder="—"
                value={values[f.key] ?? ''}
                onChange={(e) => updateField(f.key, e.target.value)}
              />
            </label>
          ))}
        </div>
      </section>

      {reviewing ? (
        <div className="review-card">
          <h3>Confirm before saving</h3>
          <ul className="review-list">
            {FIELD_META.map((f) => (
              <li key={f.key} className={values[f.key] === null ? 'review-empty' : ''}>
                <span>{f.label}</span>
                <strong>{values[f.key] === null ? 'Not mentioned' : values[f.key]}</strong>
              </li>
            ))}
          </ul>
          <div className="review-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setReviewing(false)}>
              Edit
            </button>
            <button type="button" className="btn btn-primary" disabled={saving} onClick={confirmAndSave}>
              {saving ? 'Saving…' : 'Confirm & Save'}
            </button>
          </div>
        </div>
      ) : (
        <div className="save-bar">
          <button type="button" className="btn btn-primary btn-block" onClick={() => setReviewing(true)}>
            Review &amp; Confirm
          </button>
        </div>
      )}

      {saveError ? <p className="notice notice-rose">{saveError}</p> : null}
      {saved ? (
        <div className="notice notice-teal">
          Saved — record #{saved.id} ({saved.village_name}, {saved.households_visited} households on{' '}
          {saved.survey_date}).{' '}
          <button type="button" className="link-btn" onClick={() => navigate('register')}>
            View register
          </button>
        </div>
      ) : null}
    </div>
  )
}
