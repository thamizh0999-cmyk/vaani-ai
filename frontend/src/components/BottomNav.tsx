import { useApp } from '../context'
import type { Tab } from '../context'

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Home', icon: '⌂' },
  { id: 'voice', label: 'Speak', icon: '🎙' },
  { id: 'register', label: 'Register', icon: '☰' },
  { id: 'households', label: 'Homes', icon: '⌂' },
  { id: 'followups', label: 'Follow', icon: '⏱' },
  { id: 'reports', label: 'Reports', icon: '▤' },
]

export function BottomNav() {
  const { tab, navigate } = useApp()
  return (
    <nav className="bottom-nav" aria-label="Primary">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`bottom-nav-item ${tab === t.id ? 'bottom-nav-active' : ''}`}
          aria-current={tab === t.id ? 'page' : undefined}
          onClick={() => navigate(t.id)}
        >
          <span className="bottom-nav-icon">{t.icon}</span>
          <span className="bottom-nav-label">{t.label}</span>
        </button>
      ))}
    </nav>
  )
}
