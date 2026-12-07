import { useState, type FormEvent } from 'react'
import { useAuth } from './AuthContext'
import './LoginPage.css'

function LoginPage() {
  const { login, state } = useAuth()
  const [organizationSlug, setOrganizationSlug] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSubmitting(true)
    try {
      await login({ organizationSlug, email, password })
      setPassword('')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section aria-labelledby="login-title" className="auth-card">
        <div aria-hidden="true" className="auth-brand-mark">PEL</div>
        <p className="auth-eyebrow">PAK EURO LINKS</p>
        <h1 id="login-title">Employee sign in</h1>
        <p className="auth-intro">
          Sign in with your organization account to continue.
        </p>

        {state.status === 'unauthenticated' && state.error && (
          <div className="auth-error" role="alert">{state.error}</div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          <label>
            <span>Organization slug</span>
            <input
              autoComplete="organization"
              maxLength={100}
              onChange={(event) => setOrganizationSlug(event.target.value)}
              required
              value={organizationSlug}
            />
          </label>
          <label>
            <span>Email address</span>
            <input
              autoComplete="username"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label>
            <span>Password</span>
            <input
              autoComplete="current-password"
              maxLength={128}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          <button disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <p className="auth-footnote">Authorized employees only</p>
      </section>
    </main>
  )
}

export default LoginPage
