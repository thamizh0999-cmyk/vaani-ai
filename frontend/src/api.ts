import type {
  ASHAWorker,
  DashboardData,
  FollowUp,
  FollowUpDashboard,
  Household,
  HouseholdHistory,
  ReportSummary,
  SurveyEntry,
  SurveyPayload,
  Village,
} from './types'

const API_BASE = '/api'

interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export class ApiError extends Error {
  fields: Record<string, string[]>

  constructor(message: string, fields: Record<string, string[]> = {}) {
    super(message)
    this.name = 'ApiError'
    this.fields = fields
  }
}

function getCookie(name: string): string | null {
  const prefix = `${name}=`
  const cookie = document.cookie
    .split('; ')
    .find((item) => item.startsWith(prefix))

  return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : null
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers)

  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const csrfToken = getCookie('csrftoken')
  if (csrfToken && !['GET', 'HEAD', 'OPTIONS', 'TRACE'].includes(method)) {
    headers.set('X-CSRFToken', csrfToken)
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
  })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
    if (body && typeof body === 'object') {
      const fields: Record<string, string[]> = {}
      let message = ''
      for (const [key, value] of Object.entries(body)) {
        if (key === 'detail' || key === 'message') {
          if (typeof value === 'string') message = value
        } else if (Array.isArray(value)) {
          fields[key] = value.map((v) => String(v))
        }
      }
      throw new ApiError(message || `Request failed (HTTP ${res.status})`, fields)
    }
    throw new ApiError(`Request failed (HTTP ${res.status})`)
  }
  return res.json() as Promise<T>
}

export async function getVillages(): Promise<Village[]> {
  const data = await request<Paginated<Village>>('/villages/')
  return data.results
}

export async function getWorkers(): Promise<ASHAWorker[]> {
  const data = await request<Paginated<ASHAWorker>>('/workers/')
  return data.results
}

export async function getDashboard(): Promise<DashboardData> {
  return request<DashboardData>('/dashboard/')
}

export async function getSurveys(params?: {
  village?: number
  worker?: number
}): Promise<SurveyEntry[]> {
  const qs = new URLSearchParams()
  if (params?.village) qs.set('village', String(params.village))
  if (params?.worker) qs.set('worker', String(params.worker))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const data = await request<Paginated<SurveyEntry>>(`/surveys/${suffix}`)
  return data.results
}

export async function createSurvey(payload: SurveyPayload): Promise<SurveyEntry> {
  return request<SurveyEntry>('/surveys/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export interface ReportQuery {
  period?: 'daily' | 'weekly' | 'monthly'
  worker?: number
  village?: number
  start_date?: string
  end_date?: string
}

function reportQueryString(params: ReportQuery): string {
  const qs = new URLSearchParams()
  if (params.period) qs.set('period', params.period)
  if (params.worker) qs.set('worker', String(params.worker))
  if (params.village) qs.set('village', String(params.village))
  if (params.start_date) qs.set('start_date', params.start_date)
  if (params.end_date) qs.set('end_date', params.end_date)
  return qs.toString()
}

export async function getReportSummary(params: ReportQuery): Promise<ReportSummary> {
  const qs = reportQueryString(params)
  return request<ReportSummary>(`/reports/summary/?${qs}`)
}

export function reportDownloadUrl(params: ReportQuery): string {
  const qs = reportQueryString(params)
  return `${API_BASE}/reports/download/?${qs}`
}

// ---- Households & follow-ups ----

export interface HouseholdPayload {
  reference_id: string
  village: number
  ward?: string
  household_size?: number | null
  is_active?: boolean
}

export interface FollowUpPayload {
  household: number
  village?: number
  worker?: number | null
  category: string
  description?: string
  due_date?: string | null
  status?: string
  survey?: number | null
}

export async function getHouseholds(params?: {
  search?: string
  village?: number
  active?: boolean
}): Promise<Household[]> {
  const qs = new URLSearchParams()
  if (params?.search) qs.set('search', params.search)
  if (params?.village) qs.set('village', String(params.village))
  if (params?.active !== undefined) qs.set('active', String(params.active))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const data = await request<Paginated<Household>>(`/households/${suffix}`)
  return data.results
}

export async function createHousehold(payload: HouseholdPayload): Promise<Household> {
  return request<Household>('/households/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateHousehold(
  id: number,
  payload: Partial<HouseholdPayload>,
): Promise<Household> {
  return request<Household>(`/households/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deactivateHousehold(id: number): Promise<Household> {
  return request<Household>(`/households/${id}/deactivate/`, { method: 'POST' })
}

export async function getHouseholdHistory(id: number): Promise<HouseholdHistory> {
  return request<HouseholdHistory>(`/households/${id}/history/`)
}

export async function getFollowUps(params?: {
  status?: string
  category?: string
  village?: number
  household?: number
  overdue?: boolean
  due_from?: string
  due_to?: string
}): Promise<FollowUp[]> {
  const qs = new URLSearchParams()
  if (params?.status) qs.set('status', params.status)
  if (params?.category) qs.set('category', params.category)
  if (params?.village) qs.set('village', String(params.village))
  if (params?.household) qs.set('household', String(params.household))
  if (params?.overdue) qs.set('overdue', 'true')
  if (params?.due_from) qs.set('due_from', params.due_from)
  if (params?.due_to) qs.set('due_to', params.due_to)
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  const data = await request<Paginated<FollowUp>>(`/followups/${suffix}`)
  return data.results
}

export async function createFollowUp(payload: FollowUpPayload): Promise<FollowUp> {
  return request<FollowUp>('/followups/', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateFollowUp(
  id: number,
  payload: Partial<FollowUpPayload>,
): Promise<FollowUp> {
  return request<FollowUp>(`/followups/${id}/`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function getFollowUpDashboard(params?: {
  village?: number
}): Promise<FollowUpDashboard> {
  const qs = new URLSearchParams()
  if (params?.village) qs.set('village', String(params.village))
  const suffix = qs.toString() ? `?${qs.toString()}` : ''
  return request<FollowUpDashboard>(`/followups/dashboard/${suffix}`)
}

export async function completeFollowUp(payload: {
  household: number
  category: string
  worker?: number | null
}): Promise<{ followup: FollowUp; updated_existing: boolean }> {
  return request<{ followup: FollowUp; updated_existing: boolean }>(
    '/followups/complete/',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

// ---- Authentication ----

export interface AuthUser {
  id: number
  username: string
  first_name: string
  last_name: string
  role: 'admin' | 'medical_officer' | 'asha_worker' | 'demo_user'
  role_display: string
  worker: {
    id: number
    worker_id: string
    name: string
    village_id: number
  } | null
  assigned_villages: {
    id: number
    name: string
  }[]
}

export interface AuthResponse {
  authenticated: boolean
  user: AuthUser
}

export async function initializeCsrf(): Promise<void> {
  await request<{ csrfToken: string }>('/auth/csrf/')
}

export async function login(
  username: string,
  password: string,
): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/login/', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export async function getCurrentUser(): Promise<AuthResponse> {
  return request<AuthResponse>('/auth/me/')
}

export async function logout(): Promise<{ authenticated: boolean; message: string }> {
  return request('/auth/logout/', {
    method: 'POST',
  })
}
