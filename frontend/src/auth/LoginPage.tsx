import { useState, type FormEvent } from 'react'
import { useAuth } from './AuthContext'
import { ThemeToggle } from '../components/ThemeToggle'
import './LoginPage.css'

export default function LoginPage() {
  const { login, state } = useAuth()
  const [organizationSlug, setOrganizationSlug] = useState('pak-euro-links')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return
    setIsSubmitting(true)
    try {
      await login({
        organizationSlug: organizationSlug.trim(),
        email: email.trim(),
        password,
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  const error = state.status === 'unauthenticated' ? state.error : null

  return (
    <main className="pel-login-page">
      <div className="pel-login-topbar">
        <div className="pel-login-topbrand" aria-label="Pak Euro Links">
          <span className="pel-login-mark">P</span>
          <span className="pel-login-brandtext">
            <strong>Pak Euro Links</strong>
            <small>Management System</small>
          </span>
        </div>
        <ThemeToggle className="pel-login-theme" />
      </div>

      <div className="pel-login-layout">
        <section className="pel-login-story" aria-label="Workspace introduction">
          <div className="pel-login-story-inner">
            <span className="pel-login-eyebrow">STUDENT JOURNEY MANAGEMENT</span>
            <h1>Every student journey, thoughtfully connected.</h1>
            <p>
              One workspace for enquiries, student records, applications and
              the everyday work that moves students forward.
            </p>
            <div className="pel-login-story-rule" />
            <span className="pel-login-story-foot">PAK EURO LINKS · INTERNAL WORKSPACE</span>
          </div>
          <span className="pel-login-orbit pel-login-orbit-one" aria-hidden="true" />
          <span className="pel-login-orbit pel-login-orbit-two" aria-hidden="true" />
        </section>

        <section className="pel-login-panel" aria-labelledby="pel-login-title">
          <div className="pel-login-card">
            <div className="pel-login-mobile-brand" aria-hidden="true">PEL</div>
            <span className="pel-login-kicker">WELCOME BACK</span>
            <h2 id="pel-login-title">Sign in to your workspace</h2>
            <p className="pel-login-intro">
              Use the organization account provided by your administrator.
            </p>

            {error && (
              <div className="pel-login-error" role="alert">
                <span className="pel-login-error-dot" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <form className="pel-login-form" onSubmit={handleSubmit}>
              <label className="pel-login-field">
                <span>Organization</span>
                <input
                  autoComplete="organization"
                  maxLength={100}
                  placeholder="pak-euro-links"
                  required
                  value={organizationSlug}
                  onChange={(event) => setOrganizationSlug(event.target.value)}
                />
              </label>

              <label className="pel-login-field">
                <span>Work email</span>
                <input
                  autoComplete="username"
                  maxLength={254}
                  placeholder="name@pakeurolinks.com"
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>

              <label className="pel-login-field">
                <span>Password</span>
                <span className="pel-login-password-wrap">
                  <input
                    autoComplete="current-password"
                    maxLength={128}
                    placeholder="Enter your password"
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                  <button
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="pel-login-reveal"
                    onClick={() => setShowPassword((visible) => !visible)}
                    type="button"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </span>
              </label>

              <button className="pel-login-submit" disabled={isSubmitting} type="submit">
                {isSubmitting ? (
                  <><span className="pel-login-spinner" aria-hidden="true" /> Signing in…</>
                ) : (
                  <>Sign in <span aria-hidden="true">→</span></>
                )}
              </button>
            </form>

            <div className="pel-login-secure-note">
              <span className="pel-login-lock" aria-hidden="true">▣</span>
              Authorized employees only
            </div>
          </div>
          <footer className="pel-login-footer">
            <span>© {new Date().getFullYear()} Pak Euro Links</span>
            <span>Secure employee access</span>
          </footer>
        </section>
      </div>
    </main>
  )
}
