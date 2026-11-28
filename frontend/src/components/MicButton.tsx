interface MicButtonProps {
  listening: boolean
  disabled: boolean
  onClick: () => void
}

export function MicButton({ listening, disabled, onClick }: MicButtonProps) {
  return (
    <div className="mic-wrap">
      {listening ? (
        <span className="pulse-ring" aria-hidden="true" />
      ) : null}
      <button
        type="button"
        className={`mic-button ${listening ? 'mic-button-listening' : ''}`}
        onClick={onClick}
        disabled={disabled}
        aria-label={listening ? 'Stop listening' : 'Start speaking'}
      >
        <svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2Z"
          />
        </svg>
      </button>
      <p className="mic-hint">
        {listening ? 'Listening… tap to stop' : 'Tap to speak'}
      </p>
    </div>
  )
}
