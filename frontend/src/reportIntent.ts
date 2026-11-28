export type ReportPeriod = 'daily' | 'weekly' | 'monthly'

const REPORT_WORDS = ['report', 'அறிக்கை', 'रिपोर्ट']
const DAILY_WORDS = ['daily', 'today', 'இன்று', 'இன்றைய', 'தினசரி', 'आज', 'दैनिक', 'रोज']
const WEEKLY_WORDS = [
  'weekly', 'week', 'வாரம்', 'வார', 'इस हफ्ते', 'सप्ताह', 'हफ्ता', 'साप्ताहिक',
]
const MONTHLY_WORDS = ['monthly', 'month', 'மாதம்', 'மாத', 'மாதாந்திர', 'महीना', 'मासिक']

/**
 * Detect a "generate <daily|weekly|monthly> report" voice intent.
 * Returns the period, or null when no report intent is present.
 */
export function detectReportIntent(text: string): ReportPeriod | null {
  const t = text.toLowerCase()
  if (!REPORT_WORDS.some((w) => t.includes(w))) return null
  if (DAILY_WORDS.some((w) => t.includes(w))) return 'daily'
  if (WEEKLY_WORDS.some((w) => t.includes(w))) return 'weekly'
  if (MONTHLY_WORDS.some((w) => t.includes(w))) return 'monthly'
  return 'weekly'
}
