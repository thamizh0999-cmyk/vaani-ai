interface StateViewProps {
  message: string
  kind?: 'loading' | 'error' | 'empty'
}

export function StateView({ message, kind = 'empty' }: StateViewProps) {
  return (
    <div className={`state-view state-${kind}`} role="status">
      {kind === 'loading' ? <span className="spinner" aria-hidden="true" /> : null}
      <p>{message}</p>
    </div>
  )
}
