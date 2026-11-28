import type { FollowUpCategory } from './types'

export type FollowUpAction = 'completed' | 'pending'

export interface FollowUpIntent {
  householdRef: string | null
  category: FollowUpCategory | null
  action: FollowUpAction | null
  dueDate: string | null
  dueHint: string | null
  description: string
}

const CATEGORY_KEYWORDS: { category: FollowUpCategory; words: string[] }[] = [
  { category: 'immunization', words: ['தடுப்பூசி', 'immunization', 'immunisation', 'vaccination', 'vaccine', 'टीकाकरण', 'टीका'] },
  { category: 'ncd', words: ['ரத்த அழுத்த', 'இரத்த அழுத்த', 'blood pressure', 'hypertension', 'சர்க்கரை', 'நீரிழிவு', 'diabetes', 'diabetic', 'sugar', 'रक्तचाप', 'मधुमेह', 'शुगर'] },
  { category: 'maternal', words: ['கர்ப்பிணி', 'கர்ப்பம்', 'pregnant', 'pregnancy', 'maternal', 'गर्भवती', 'प्रसूति'] },
  { category: 'child', words: ['குழந்தை', 'சிறுவர்', 'child', 'children', 'infant', 'बच्चे', 'शिशु'] },
  { category: 'referral', words: ['பரிந்துரை', 'referral', 'referred', 'refer', 'रेफर'] },
]

const COMPLETED_WORDS = ['முடிந்துவிட்டது', 'முடிந்தது', 'முடிந்த', 'முடித்தேன்', 'முடிஞ்சது', 'முடிஞ்சி', 'completed', 'complete', 'done', 'finished', 'பூர்த்தி']
const PENDING_WORDS = ['வேண்டும்', 'create', 'schedule', 'tomorrow', 'நாளை', 'next week', 'அடுத்த வாரம்', 'next month', 'அடுத்த மாதம்', 'follow-up', 'followup', 'follow up', 'பின்தொடர்தல்']

function daysAheadISO(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  const off = d.getTimezoneOffset()
  const local = new Date(d.getTime() - off * 60000)
  return local.toISOString().slice(0, 10)
}

function extractHouseholdRef(text: string): string | null {
  const m1 = text.match(/HH[-\s#]*(\d+)/i)
  if (m1) return m1[1]
  const m2 = text.match(/(?:household|வீடு|வீட்டிற்கு|வீட்டுக்கு|வீடுகளுக்கு)\s*#?\s*(\d+)/i)
  if (m2) return m2[1]
  return null
}

function detectCategory(text: string): FollowUpCategory | null {
  const t = text.toLowerCase()
  for (const { category, words } of CATEGORY_KEYWORDS) {
    if (words.some((w) => t.includes(w))) return category
  }
  return null
}

function detectDueDate(text: string): { dueDate: string; hint: string } | null {
  const t = text.toLowerCase()
  if (t.includes('next month') || t.includes('அடுத்த மாதம்')) {
    return { dueDate: daysAheadISO(30), hint: 'next month' }
  }
  if (t.includes('next week') || t.includes('அடுத்த வாரம்')) {
    return { dueDate: daysAheadISO(7), hint: 'next week' }
  }
  if (t.includes('tomorrow') || t.includes('நாளை')) {
    return { dueDate: daysAheadISO(1), hint: 'tomorrow' }
  }
  return null
}

/**
 * Extract a follow-up update/creation intent from a Tamil/English voice
 * transcript. Returns null fields for anything the worker did not say —
 * the UI must ask for clarification before saving.
 */
export function extractFollowUpIntent(text: string): FollowUpIntent {
  const t = text.toLowerCase()
  const householdRef = extractHouseholdRef(text)
  const category = detectCategory(text)
  const due = detectDueDate(text)

  let action: FollowUpAction | null = null
  if (COMPLETED_WORDS.some((w) => t.includes(w))) action = 'completed'
  else if (PENDING_WORDS.some((w) => t.includes(w))) action = 'pending'

  return {
    householdRef,
    category,
    action,
    dueDate: due ? due.dueDate : null,
    dueHint: due ? due.hint : null,
    description: text.trim(),
  }
}
