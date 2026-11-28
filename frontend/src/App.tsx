import { useCallback, useEffect, useMemo, useState } from 'react'
import { getCurrentUser, getVillages, getWorkers, logout } from './api'
import type { AuthUser } from './api'
import { BottomNav } from './components/BottomNav'
import { AppContext } from './context'
import type { Tab } from './context'
import { Dashboard } from './pages/Dashboard'
import { FollowUps } from './pages/FollowUps'
import { Households } from './pages/Households'
import { Login } from './pages/Login'
import { Reports } from './pages/Reports'
import { SurveyRegister } from './pages/SurveyRegister'
import { VoiceSurvey } from './pages/VoiceSurvey'
import type { ASHAWorker, Village } from './types'

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [tab, setTab] = useState<Tab>('dashboard')
  const [workers, setWorkers] = useState<ASHAWorker[]>([])
  const [villages, setVillages] = useState<Village[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedWorkerId, setSelectedWorkerId] = useState<number | null>(null)
  const [selectedVillageId, setSelectedVillageId] = useState<number | null>(null)
  const [loggingOut, setLoggingOut] = useState(false)

  // Restore an existing Django session when the application starts.
  useEffect(() => {
    let active = true

    getCurrentUser()
      .then((response) => {
        if (active) setAuthUser(response.user)
      })
      .catch(() => {
        if (active) setAuthUser(null)
      })
      .finally(() => {
        if (active) setAuthChecking(false)
      })

    return () => {
      active = false
    }
  }, [])

  // Load application data only after authentication.
  useEffect(() => {
    if (!authUser) {
      setWorkers([])
      setVillages([])
      setSelectedWorkerId(null)
      setSelectedVillageId(null)
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    setError(null)

    Promise.all([getWorkers(), getVillages()])
      .then(([workerList, villageList]) => {
        if (!active) return

        setWorkers(workerList)
        setVillages(villageList)

        if (authUser.role === 'asha_worker') {
          setSelectedWorkerId(authUser.worker?.id ?? null)
          setSelectedVillageId(authUser.worker?.village_id ?? null)
        } else {
          setSelectedWorkerId(workerList[0]?.id ?? null)
          setSelectedVillageId(
            authUser.assigned_villages[0]?.id ??
              workerList[0]?.assigned_village?.id ??
              villageList[0]?.id ??
              null,
          )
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
  }, [authUser])

  const handleLogin = useCallback((user: AuthUser) => {
    setError(null)
    setTab('dashboard')
    setAuthUser(user)
  }, [])

  const handleLogout = useCallback(async () => {
    if (loggingOut) return

    setLoggingOut(true)
    setError(null)

    try {
      await logout()
      setAuthUser(null)
      setTab('dashboard')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to sign out.')
    } finally {
      setLoggingOut(false)
    }
  }, [loggingOut])

  const value = useMemo(
    () => ({
      authUser,
      setAuthUser,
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
    [
      authUser,
      tab,
      workers,
      villages,
      loading,
      error,
      selectedWorkerId,
      selectedVillageId,
    ],
  )

  if (authChecking) {
    return (
      <main className="login-page">
        <p>Checking your VAANI session…</p>
      </main>
    )
  }

  if (!authUser) {
    return <Login onLogin={handleLogin} />
  }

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

          <div className="header-account">
            <span
              className="demo-badge"
              title={`Signed in as ${authUser.username}`}
            >
              {authUser.role === 'demo_user'
                ? 'DEMO ACCOUNT'
                : authUser.role_display.toUpperCase()}
            </span>
            <button
              type="button"
              className="btn btn-ghost header-logout"
              onClick={handleLogout}
              disabled={loggingOut}
            >
              {loggingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </header>

        {error && (
          <div className="page">
            <p className="notice notice-rose" role="alert">
              {error}
            </p>
          </div>
        )}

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
