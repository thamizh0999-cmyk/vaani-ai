import type { SpeechLang } from '../speech'

interface LanguageSelectorProps {
  value: SpeechLang
  onChange: (lang: SpeechLang) => void
  disabled?: boolean
}

const OPTIONS: { value: SpeechLang; label: string }[] = [
  { value: 'ta-IN', label: 'தமிழ்' },
  { value: 'en-IN', label: 'English' },
  { value: 'hi-IN', label: 'हिंदी' },
]

export function LanguageSelector({ value, onChange, disabled }: LanguageSelectorProps) {
  return (
    <div className="lang-selector" role="radiogroup" aria-label="Survey language">
      {OPTIONS.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          disabled={disabled}
          className={`lang-chip ${value === opt.value ? 'lang-chip-active' : ''}`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}
