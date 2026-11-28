import { useState, type FormEvent } from 'react'
import { ApiError, initializeCsrf, login } from '../api'

interface LoginProps {
  onLogin: (user: Awaited<ReturnType<typeof login>>['user']) => void
}

export function Login({ onLogin }: LoginProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      await initializeCsrf()
      const response = await login(username.trim(), password)
      onLogin(response.user)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to connect. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <div className="login-brand-mark">V</div>
          <div>
            <h1>VAANI AI</h1>
            <p>Voice Health Survey</p>
          </div>
        </div>

        <div className="login-heading">
          <h2>Welcome back</h2>
          <p>Sign in to access your health survey workspace.</p>
          <p className="login-tamil">
            உங்கள் கணக்கில் உள்நுழைந்து தொடரவும்.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <label htmlFor="login-username">Username</label>
          <input
            id="login-username"
            type="text"
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Enter your username"
            required
            disabled={loading}
          />

          <label htmlFor="login-password">Password</label>
          <div className="login-password-wrap">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
              disabled={loading}
            />
            <button
              type="button"
              className="login-password-toggle"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="btn btn-primary btn-block login-submit"
            disabled={loading || !username.trim() || !password}
          >
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <footer className="login-footer">
          <span>VAANI AI</span>
          <span>Community Health Data Platform</span>
        </footer>
      </section>
    </main>
  )
}
