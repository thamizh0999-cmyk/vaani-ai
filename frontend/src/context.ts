import { createContext, useContext } from 'react'
import type { ASHAWorker, Village } from './types'
import type { AuthUser } from './api'

export type Tab = 'dashboard' | 'voice' | 'register' | 'households' | 'followups' | 'reports'

export interface AppState {
  authUser: AuthUser | null
  setAuthUser: (user: AuthUser | null) => void
  tab: Tab
  workers: ASHAWorker[]
  villages: Village[]
  loading: boolean
  error: string | null
  selectedWorkerId: number | null
  selectedVillageId: number | null
  setSelectedWorkerId: (id: number) => void
  setSelectedVillageId: (id: number) => void
  navigate: (tab: Tab) => void
}

export const AppContext = createContext<AppState | null>(null)

export function useApp(): AppState {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within AppProvider')
  return ctx
}
