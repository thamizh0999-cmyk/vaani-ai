import type { FollowUpCategory, FollowUpStatus } from './types'

export const CATEGORY_OPTIONS: { value: FollowUpCategory; label: string; ta: string }[] = [
  { value: 'maternal', label: 'Maternal health', ta: 'தாய் சேய் நலம்' },
  { value: 'child', label: 'Child health', ta: 'குழந்தை நலம்' },
  { value: 'immunization', label: 'Immunization', ta: 'தடுப்பூசி' },
  { value: 'ncd', label: 'NCD screening', ta: 'நீரிழிவு / அழுத்தம்' },
  { value: 'referral', label: 'Referral', ta: 'பரிந்துரை' },
  { value: 'other', label: 'Other community health', ta: 'பிற' },
]

export const STATUS_OPTIONS: { value: FollowUpStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'completed', label: 'Completed' },
  { value: 'referred', label: 'Referred' },
  { value: 'cancelled', label: 'Cancelled' },
]

export function categoryLabel(cat: FollowUpCategory): string {
  return CATEGORY_OPTIONS.find((c) => c.value === cat)?.label ?? cat
}

export function statusLabel(status: FollowUpStatus): string {
  return STATUS_OPTIONS.find((s) => s.value === status)?.label ?? status
}
