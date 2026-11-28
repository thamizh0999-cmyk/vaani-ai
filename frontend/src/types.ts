export interface Village {
  id: number
  name: string
  district: string
  state: string
}

export interface ASHAWorker {
  id: number
  name: string
  worker_id: string
  assigned_village: Village | null
}

export interface SurveyEntry {
  id: number
  worker: number
  worker_name: string
  village: number
  village_name: string
  survey_date: string
  households_visited: number | null
  population_covered: number | null
  pregnant_women: number | null
  children_below_five: number | null
  immunization_followups: number | null
  hypertension_screened: number | null
  diabetes_screened: number | null
  referrals: number | null
  created_at: string
}

export interface DashboardTotals {
  households_visited: number
  population_covered: number
  pregnant_women: number
  children_below_five: number
  immunization_followups: number
  hypertension_screened: number
  diabetes_screened: number
  referrals: number
  total_surveys: number
}

export interface VillageStat extends DashboardTotals {
  village_id: number
  village_name: string
  survey_count: number
}

export interface DashboardData {
  totals: DashboardTotals
  by_village: VillageStat[]
  recent_entries: SurveyEntry[]
}

export type FieldKey =
  | 'households_visited'
  | 'population_covered'
  | 'pregnant_women'
  | 'children_below_five'
  | 'immunization_followups'
  | 'hypertension_screened'
  | 'diabetes_screened'
  | 'referrals'

export type SurveyPayload = Omit<
  SurveyEntry,
  'id' | 'worker_name' | 'village_name' | 'created_at'
>

export interface ReportFieldCounts {
  households_visited: number
  population_covered: number
  pregnant_women: number
  children_below_five: number
  immunization_followups: number
  hypertension_screened: number
  diabetes_screened: number
  referrals: number
}

export interface ReportTotals extends ReportFieldCounts {
  total_surveys: number
}

export interface ReportDailyRow extends ReportFieldCounts {
  date: string
  entries: number
}

export interface ReportVillageRow extends ReportFieldCounts {
  village_id: number
  village_name: string
  entries: number
}

export interface ReportFieldCompleteness {
  reported: number
  total_entries: number
  rate: number
}

export interface ReportCompleteness {
  days_in_period: number
  days_with_entries: number
  reporting_rate: number
  fields: Record<FieldKey, ReportFieldCompleteness>
}

export interface ReportSummary {
  period: string
  start_date: string
  end_date: string
  worker: { id: number; name: string } | null
  village: { id: number; name: string; health_centre: string } | null
  totals: ReportTotals
  daily_breakdown: ReportDailyRow[]
  village_breakdown: ReportVillageRow[]
  completeness: ReportCompleteness
  averages: Record<FieldKey, number | null>
  followups: ReportFollowUpStats
}

export interface ReportFollowUpStats {
  completed_in_period: number
  pending: number
  overdue: number
  referred: number
  by_category: Record<
    string,
    { pending: number; completed: number; overdue: number; referred: number; total: number }
  >
}

export type FollowUpCategory =
  | 'maternal'
  | 'child'
  | 'immunization'
  | 'ncd'
  | 'referral'
  | 'other'

export type FollowUpStatus = 'pending' | 'completed' | 'referred' | 'cancelled'

export interface Household {
  id: number
  reference_id: string
  village: number
  village_name: string
  ward: string
  household_size: number | null
  is_active: boolean
  created_at: string
  pending_followups: number
}

export interface FollowUp {
  id: number
  household: number
  household_ref: string
  village: number
  village_name: string
  worker: number | null
  worker_name: string
  category: FollowUpCategory
  category_display: string
  description: string
  created_at: string
  due_date: string | null
  status: FollowUpStatus
  status_display: string
  completed_at: string | null
  survey: number | null
}

export interface FollowUpDashboard {
  total_pending: number
  due_today: number
  overdue: number
  completed: number
  referred: number
  by_category: Record<
    FollowUpCategory,
    { pending: number; completed: number; overdue: number; referred: number; total: number }
  >
}

export interface HouseholdHistory {
  household: Household
  followups: FollowUp[]
  village_surveys: SurveyEntry[]
}
