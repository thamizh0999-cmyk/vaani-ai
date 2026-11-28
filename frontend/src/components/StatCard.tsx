interface StatCardProps {
  label: string
  value: number
  accent?: 'teal' | 'navy' | 'amber' | 'rose' | 'indigo'
  subtitle?: string
}

const ACCENT: Record<NonNullable<StatCardProps['accent']>, string> = {
  teal: 'accent-teal',
  navy: 'accent-navy',
  amber: 'accent-amber',
  rose: 'accent-rose',
  indigo: 'accent-indigo',
}

export function StatCard({ label, value, accent = 'teal', subtitle }: StatCardProps) {
  return (
    <div className={`stat-card ${ACCENT[accent]}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value.toLocaleString()}</span>
      {subtitle ? <span className="stat-subtitle">{subtitle}</span> : null}
    </div>
  )
}
