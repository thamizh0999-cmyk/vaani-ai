import { useEffect, useMemo, useState } from 'react'
import { getVillages, getWorkers } from './api'
import { BottomNav } from './components/BottomNav'
import { AppContext } from './context'
import type { Tab } from './context'
import { Dashboard } from './pages/Dashboard'
import { FollowUps } from './pages/FollowUps'
import { Households } from './pages/Households'
import { Reports } from './pages/Reports'
import { SurveyRegister } from './pages/SurveyRegister'
import { VoiceSurvey } from './pages/VoiceSurvey'
import type { ASHAWorker, Village } from './types'

export default function App() {
  const [tab, setTab] = useState<Tab>('dashboard')
  const [workers, setWorkers] = useState<ASHAWorker[]>([])
  const [villages, setVillages] = useState<Village[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedWorkerId, setSelectedWorkerId] = useState<number | null>(null)
  const [selectedVillageId, setSelectedVillageId] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([getWorkers(), getVillages()])
      .then(([w, v]) => {
        if (!active) return
        setWorkers(w)
        setVillages(v)
        if (w.length > 0) {
          setSelectedWorkerId(w[0].id)
          setSelectedVillageId(w[0].assigned_village?.id ?? v[0]?.id ?? null)
        } else if (v.length > 0) {
          setSelectedVillageId(v[0].id)
        }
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

  const value = useMemo(
    () => ({
      tab,
      workers,
      villages,
      loading,
      error,
      selectedWorkerId,
      selectedVillageId,
      setSelectedWorkerId,
      setSelectedVillageId,
      navigate: setTab,
    }),
    [tab, workers, villages, loading, error, selectedWorkerId, selectedVillageId],
  )

  return (
    <AppContext.Provider value={value}>
      <div className="app">
        <header className="app-header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              V
            </span>
            <div className="brand-text">
              <h1>VAANI AI</h1>
              <p>Voice Health Survey</p>
            </div>
          </div>
          <span className="demo-badge" title="Demonstration environment — anonymous data only">
            DEMO DATA
          </span>
        </header>

        <main className="page">
          {tab === 'dashboard' && <Dashboard />}
          {tab === 'voice' && <VoiceSurvey />}
          {tab === 'register' && <SurveyRegister />}
          {tab === 'households' && <Households />}
          {tab === 'followups' && <FollowUps />}
          {tab === 'reports' && <Reports />}
        </main>

        <BottomNav />
      </div>
    </AppContext.Provider>
  )
}
