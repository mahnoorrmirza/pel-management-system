import { useState, type FormEvent } from 'react'
import { apiClient, ApiError } from '../api/apiClient'
import { useAuth } from './AuthContext'
import { ThemeToggle } from '../components/ThemeToggle'
import './LoginPage.css'

export default function LoginPage() {
  const { login, retrySession, state } = useAuth()
  const [mode, setMode] = useState<'login' | 'activate'>('login')
  const [organizationSlug, setOrganizationSlug] = useState('pak-euro-links')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return
    setLocalError(null)
    setIsSubmitting(true)
    try {
      if (mode === 'login') {
        await login({
          organizationSlug: organizationSlug.trim(),
          email: email.trim(),
          password,
        })
      } else {
        await apiClient.activateAccount({
          organizationSlug: organizationSlug.trim(),
          email: email.trim(),
          temporaryPassword: password,
          newPassword,
        })
        await retrySession()
      }
    } catch (error) {
      setLocalError(
        error instanceof ApiError
          ? error.message
          : 'Could not activate your account. Check your details and try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const error =
    localError || (state.status === 'unauthenticated' ? state.error : null)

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
            <span className="pel-login-kicker">
              {mode === 'login' ? 'WELCOME BACK' : 'FIRST-TIME SETUP'}
            </span>
            <h2 id="pel-login-title">
              {mode === 'login' ? 'Sign in to your workspace' : 'Activate your account'}
            </h2>
            <p className="pel-login-intro">
              {mode === 'login'
                ? 'Use the organization account provided by your administrator.'
                : 'Enter the temporary password you received and pick a strong new password.'}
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
                <span>{mode === 'login' ? 'Password' : 'Temporary password'}</span>
                <span className="pel-login-password-wrap">
                  <input
                    autoComplete="current-password"
                    maxLength={128}
                    placeholder={
                      mode === 'login'
                        ? 'Enter your password'
                        : 'Enter your temporary password'
                    }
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

              {mode === 'activate' && (
                <label className="pel-login-field">
                  <span>New password</span>
                  <input
                    autoComplete="new-password"
                    minLength={12}
                    maxLength={128}
                    placeholder="At least 12 characters"
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                  />
                </label>
              )}

              <button className="pel-login-submit" disabled={isSubmitting} type="submit">
                {isSubmitting ? (
                  <>
                    <span className="pel-login-spinner" aria-hidden="true" />{' '}
                    {mode === 'login' ? 'Signing in…' : 'Activating…'}
                  </>
                ) : (
                  <>
                    {mode === 'login' ? 'Sign in' : 'Activate & sign in'}{' '}
                    <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </form>

            <button
              className="pel-login-mode-toggle"
              onClick={() => {
                setLocalError(null)
                setMode(mode === 'login' ? 'activate' : 'login')
              }}
              type="button"
            >
              {mode === 'login'
                ? 'First time here? Activate with a temporary password'
                : 'Back to sign in'}
            </button>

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
