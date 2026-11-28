import type { FieldKey } from './types'

export interface FieldMeta {
  key: FieldKey
  label: string
  ta: string
}

export const FIELD_META: FieldMeta[] = [
  { key: 'households_visited', label: 'Households visited', ta: 'வீடுகள்' },
  { key: 'population_covered', label: 'Population covered', ta: 'மக்கள் தொகை' },
  { key: 'pregnant_women', label: 'Pregnant women', ta: 'கர்ப்பிணிகள்' },
  { key: 'children_below_five', label: 'Children below five', ta: '5 வயதுக்குட்பட்டோர்' },
  { key: 'immunization_followups', label: 'Immunization follow-ups', ta: 'தடுப்பூசி பின்தொடர்தல்' },
  { key: 'hypertension_screened', label: 'Hypertension screened', ta: 'இரத்த அழுத்தப் பரிசோதனை' },
  { key: 'diabetes_screened', label: 'Diabetes screened', ta: 'நீரிழிவுப் பரிசோதனை' },
  { key: 'referrals', label: 'Referrals', ta: 'பரிந்துரைகள்' },
]

export function fieldLabel(key: FieldKey): string {
  return FIELD_META.find((f) => f.key === key)?.label ?? key
}
