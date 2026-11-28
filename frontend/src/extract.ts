import type { FieldKey } from './types'

// Unmentioned fields are `null` (not zero), so the UI can distinguish
// "worker did not report this" from "worker reported zero".
export type ExtractedValues = Record<FieldKey, number | null>

const EMPTY_VALUES: ExtractedValues = {
  households_visited: null,
  population_covered: null,
  pregnant_women: null,
  children_below_five: null,
  immunization_followups: null,
  hypertension_screened: null,
  diabetes_screened: null,
  referrals: null,
}

interface FieldDef {
  key: FieldKey
  keywords: string[]
}

// High-precision keyword lists. Generic measure words ("பேர்", "people",
// "குழந்தை"/"child" alone) are deliberately NOT here — they are too easy to
// misattribute (e.g. "15 பேருக்கு ரத்த அழுத்தம்" = 15 screened, not population).
const GENERIC_FIELDS: FieldDef[] = [
  {
    key: 'households_visited',
    // "வீட" / "குடும்ப" are consonant-ending stems so oblique Tamil forms
    // (வீட்டுக்கு, வீட்டில், குடும்பத்துக்கு) still match.
    keywords: ['வீட', 'குடும்ப', 'household', 'house', 'home', 'family', 'घर', 'परिवार'],
  },
  {
    key: 'pregnant_women',
    keywords: ['கர்ப்பிணி', 'கர்ப்பம்', 'pregnant', 'pregnancy', 'गर्भवती'],
  },
  {
    key: 'immunization_followups',
    keywords: [
      'தடுப்பூசி', 'பின்தொடர்தல்',
      'immunization', 'immunisation', 'vaccination', 'vaccine',
      'follow-up', 'followup', 'follow up',
      'टीकाकरण', 'टीका',
    ],
  },
  {
    key: 'hypertension_screened',
    keywords: [
      'இரத்த அழுத்தம்', 'இரத்த அழுத்த', 'ரத்த அழுத்தம்', 'ரத்த அழுத்த',
      'உயர் இரத்த அழுத்தம்', 'உயர் ரத்த அழுத்தம்', 'பிபி',
      'blood pressure', 'hypertension', 'high bp', 'bp',
      'रक्तचाप', 'उच्च रक्तचाप', 'बीपी',
    ],
  },
  {
    key: 'diabetes_screened',
    keywords: ['சர்க்கரை', 'நீரிழிவு', 'diabetes', 'diabetic', 'sugar', 'मधुमेह', 'शुगर', 'डायबिटीज'],
  },
  {
    key: 'referrals',
    keywords: ['பரிந்துரை', 'அனுப்பப்பட்ட', 'referral', 'referred', 'refer', 'रेफर', 'रेफरल'],
  },
  {
    key: 'population_covered',
    keywords: ['மக்கள் தொகை', 'மக்கள்', 'population', 'आबादी', 'जनसंख्या'],
  },
]

const TAMIL_DIGITS: Record<string, number> = {
  '௦': 0, '௧': 1, '௨': 2, '௩': 3, '௪': 4, '௫': 5, '௬': 6, '௭': 7, '௮': 8, '௯': 9,
}

const WORD_NUMBERS: Record<string, number> = {
  // Tamil
  'ஒன்று': 1, 'ஒரு': 1, 'ஒண்ணு': 1,
  'இரண்டு': 2, 'ரெண்டு': 2,
  'மூன்று': 3, 'மூணு': 3,
  'நான்கு': 4, 'நாலு': 4,
  'ஐந்து': 5, 'அஞ்சு': 5,
  'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8,
  'ஒன்பது': 9, 'ஒம்பது': 9,
  'பத்து': 10,
  'பதினொன்று': 11, 'பதினோரு': 11,
  'பன்னிரண்டு': 12, 'பதிமூன்று': 13, 'பதினான்கு': 14,
  'பதினைந்து': 15, 'பதினாறு': 16, 'பதினேழு': 17,
  'பதினெட்டு': 18, 'பத்தொன்பது': 19,
  'இருபது': 20, 'முப்பது': 30, 'நாற்பது': 40, 'ஐம்பது': 50,
  'அறுபது': 60, 'எழுபது': 70, 'எண்பது': 80, 'தொண்ணூறு': 90, 'நூறு': 100,
  // English
  'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
  'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
  'eleven': 11, 'twelve': 12, 'thirteen': 13, 'fourteen': 14,
  'fifteen': 15, 'sixteen': 16, 'seventeen': 17, 'eighteen': 18,
  'nineteen': 19, 'twenty': 20, 'thirty': 30, 'forty': 40,
  'fifty': 50, 'sixty': 60, 'seventy': 70, 'eighty': 80,
  'ninety': 90, 'hundred': 100,
  // Hindi
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5,
  'छह': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15,
  'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19,
  'बीस': 20, 'तीस': 30, 'चालीस': 40, 'पचास': 50, 'साठ': 60,
  'सत्तर': 70, 'अस्सी': 80, 'नब्बे': 90, 'सौ': 100,
  // Explicit zero
  'zero': 0, 'பூஜ்யம்': 0, 'சுழி': 0, 'शून्य': 0,
}

function parseNumberToken(token: string): number | null {
  const t = token.replace(/[.,।]/g, '').trim()
  if (!t) return null
  if (/^\d+$/.test(t)) return parseInt(t, 10)
  if (/^[௦-௯]+$/.test(t)) {
    let n = 0
    for (const ch of t) n = n * 10 + (TAMIL_DIGITS[ch] ?? 0)
    return n
  }
  return WORD_NUMBERS[t.toLowerCase()] ?? null
}

function matchesKeywordAt(lower: string[], index: number, keywords: string[]): boolean {
  for (const kw of keywords) {
    const parts = kw.split(/\s+/)
    if (parts.length === 1) {
      const token = lower[index]
      if (!token) continue
      if (kw.length <= 2) {
        if (token === kw) return true
      } else if (token.includes(kw)) {
        return true
      }
    } else {
      const phrase = lower.slice(index, index + parts.length).join(' ')
      if (phrase === kw) return true
    }
  }
  return false
}

function findNearestNumber(
  numVal: (number | null)[],
  index: number,
): { value: number; dist: number } | null {
  // Prefer numbers BEFORE the keyword (dominant word order in Tamil/ASHA
  // dictation: "20 வீடுகள்", "15 பேருக்கு ரத்த அழுத்தம்"). Fall back to after.
  for (let d = 1; d <= 8; d++) {
    const before = index - d
    if (before >= 0 && numVal[before] !== null) {
      return { value: numVal[before] as number, dist: d }
    }
  }
  for (let d = 1; d <= 8; d++) {
    const after = index + d
    if (after < numVal.length && numVal[after] !== null) {
      return { value: numVal[after] as number, dist: d }
    }
  }
  return null
}

// ---- children below five: needs an age qualifier to avoid confusing
// "6 குழந்தைகளுக்கு தடுப்பூசி" (immunization follow-ups) with a child count.

const CHILD_KEYWORDS = ['குழந்தை', 'சிறுவர்', 'சிசு', 'child', 'children', 'infant', 'बच्चा', 'बच्चे', 'बच्चों']

const AGE_KEYWORDS = [
  'வயதுக்குட்பட்ட', 'வயதிற்குட்பட்ட', 'வயது',
  'under five', 'below five', 'under 5', 'below 5', 'under-five',
  'year', 'years', 'साल', 'वर्ष',
]

function isAgeWord(token: string): boolean {
  return (
    token.includes('வயது') ||
    token.includes('year') ||
    token.includes('साल') ||
    token.includes('वर्ष') ||
    token === 'under' ||
    token === 'below'
  )
}

// A number token counts as an "age" (and is skipped) if it sits next to an age word.
function isAgeNumber(lower: string[], index: number): boolean {
  const prev = index > 0 ? lower[index - 1] : ''
  const next = index < lower.length - 1 ? lower[index + 1] : ''
  return isAgeWord(next) || isAgeWord(prev)
}

function extractChildren(lower: string[], numVal: (number | null)[]): number | null {
  for (let i = 0; i < lower.length; i++) {
    if (!CHILD_KEYWORDS.some((k) => lower[i].includes(k))) continue

    // Require an age qualifier within ±5 tokens, else this is not "below five".
    let hasAge = false
    for (let j = Math.max(0, i - 5); j <= Math.min(lower.length - 1, i + 5); j++) {
      if (
        AGE_KEYWORDS.some((k) => {
          const parts = k.split(' ')
          if (parts.length === 1) return lower[j].includes(k)
          return lower.slice(j, j + parts.length).join(' ') === k
        })
      ) {
        hasAge = true
        break
      }
    }
    if (!hasAge) continue

    // Nearest number to the child word, skipping age numbers; before preferred.
    let bestAfter: { value: number; dist: number } | null = null
    for (let d = 1; d <= 6; d++) {
      const before = i - d
      if (before >= 0 && numVal[before] !== null && !isAgeNumber(lower, before)) {
        return numVal[before] as number
      }
      const after = i + d
      if (after < lower.length && numVal[after] !== null && !isAgeNumber(lower, after)) {
        if (bestAfter === null) bestAfter = { value: numVal[after] as number, dist: d }
      }
    }
    if (bestAfter !== null) return bestAfter.value
  }
  return null
}

/**
 * Extract structured survey counts from a free-text Tamil/English/Hindi transcript.
 * Fields not mentioned in the text are returned as `null` — never invented.
 */
export function extractFields(text: string): ExtractedValues {
  const values: ExtractedValues = { ...EMPTY_VALUES }
  const normalized = text.replace(/[.,;:!?()'"“”‘’\-\n]/g, ' ')
  const tokens = normalized.split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return values

  const lower = tokens.map((t) => t.toLowerCase())
  const numVal = tokens.map((t) => parseNumberToken(t))

  for (const field of GENERIC_FIELDS) {
    let bestValue: number | null = null
    let bestDist = Number.POSITIVE_INFINITY
    for (let i = 0; i < lower.length; i++) {
      if (!matchesKeywordAt(lower, i, field.keywords)) continue
      const found = findNearestNumber(numVal, i)
      if (found && found.dist < bestDist) {
        bestDist = found.dist
        bestValue = found.value
      }
    }
    if (bestValue !== null) values[field.key] = bestValue
  }

  const children = extractChildren(lower, numVal)
  if (children !== null) values.children_below_five = children

  return values
}
