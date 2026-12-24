import { useState, type FormEvent } from 'react'
import { apiClient, ApiError } from '../api/apiClient'
import { useAuth } from './AuthContext'
import { selectSessionGreeting } from './dashboardGreeting'
import { markSessionStarted } from './useSessionSecurity'
import { ThemeToggle } from '../components/ThemeToggle'
import './LoginPage.css'

const DEFAULT_ORGANIZATION_SLUG = 'pak-euro-links'
const isApiConfigured = Boolean((import.meta.env?.VITE_API_BASE_URL ?? '').trim())

function readInitialResetToken(): string {
  try {
    const params = new URLSearchParams(window.location.search)
    const token = (params.get('resetToken') ?? '').trim()
    if (token) {
      params.delete('resetToken')
      const next = params.toString()
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${next ? `?${next}` : ''}${window.location.hash}`,
      )
    }
    return token
  } catch {
    return ''
  }
}

export default function LoginPage() {
  const { login, retrySession, state } = useAuth()
  const [resetToken, setResetToken] = useState(() => readInitialResetToken())
  const [mode, setMode] = useState<'login' | 'forgot' | 'activate' | 'reset'>(
    () => (resetToken ? 'reset' : 'login'),
  )
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [infoMessage, setInfoMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return
    setLocalError(null)
    setInfoMessage(null)
    setIsSubmitting(true)
    try {
      if (mode === 'login') {
        await login({
          organizationSlug: DEFAULT_ORGANIZATION_SLUG,
          email: email.trim(),
          password,
        })
      } else if (mode === 'forgot') {
        const result = await apiClient.forgotPassword({
          organizationSlug: DEFAULT_ORGANIZATION_SLUG,
          email: email.trim(),
        })
        setInfoMessage(result.message)
      } else if (mode === 'reset') {
        await apiClient.resetPassword(resetToken, newPassword)
        setResetToken('')
        setNewPassword('')
        setMode('login')
        setInfoMessage('Your password has been updated. Please sign in with your new password.')
      } else {
        await apiClient.activateAccount({
          organizationSlug: DEFAULT_ORGANIZATION_SLUG,
          email: email.trim(),
          temporaryPassword: password,
          newPassword,
        })
        selectSessionGreeting()
        markSessionStarted()
        await retrySession()
      }
    } catch (error) {
      setLocalError(
        error instanceof ApiError
          ? error.message
          : mode === 'forgot'
            ? 'Could not process the password reset request. Please try again.'
            : mode === 'reset'
              ? 'Could not reset your password. Your link may have expired.'
              : 'Could not activate your account. Check your details and try again.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const error =
    localError ||
    (state.status === 'unauthenticated' ? state.error : null) ||
    (!isApiConfigured
      ? 'Backend API is not connected. Set VITE_API_BASE_URL to connect to the live server.'
      : null)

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
              {mode === 'login'
                ? 'WELCOME BACK'
                : mode === 'forgot' || mode === 'reset'
                  ? 'PASSWORD RECOVERY'
                  : 'FIRST-TIME SETUP'}
            </span>
            <h2 id="pel-login-title">
              {mode === 'login'
                ? 'Sign in to your workspace'
                : mode === 'forgot'
                  ? 'Forgot password'
                  : mode === 'reset'
                    ? 'Set a new password'
                    : 'Activate your account'}
            </h2>
            <p className="pel-login-intro">
              {mode === 'login'
                ? 'Use the work email and password provided by your administrator.'
                : mode === 'forgot'
                  ? 'Enter your work email to request password recovery instructions.'
                  : mode === 'reset'
                    ? 'Choose a strong new password of at least 12 characters for your account.'
                    : 'Enter the temporary password you received and pick a strong new password.'}
            </p>

            {error && (
              <div className="pel-login-error" role="alert">
                <span className="pel-login-error-dot" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div className="pel-login-info" role="status">
                <span>{infoMessage}</span>
              </div>
            )}

            <form className="pel-login-form" onSubmit={handleSubmit}>
              {mode !== 'reset' && (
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
              )}

              {(mode === 'login' || mode === 'activate') && (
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
              )}

              {(mode === 'activate' || mode === 'reset') && (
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

              {mode === 'login' && (
                <div className="pel-login-aux-row">
                  <button
                    className="pel-login-forgot-link"
                    onClick={() => {
                      setLocalError(null)
                      setInfoMessage(null)
                      setMode('forgot')
                    }}
                    type="button"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button className="pel-login-submit" disabled={isSubmitting} type="submit">
                {isSubmitting ? (
                  <>
                    <span className="pel-login-spinner" aria-hidden="true" />{' '}
                    {mode === 'login'
                      ? 'Signing in…'
                      : mode === 'forgot'
                        ? 'Submitting…'
                        : mode === 'reset'
                          ? 'Updating password…'
                          : 'Activating…'}
                  </>
                ) : (
                  <>
                    {mode === 'login'
                      ? 'Sign In'
                      : mode === 'forgot'
                        ? 'Send recovery request'
                        : mode === 'reset'
                          ? 'Update password'
                          : 'Activate & sign in'}{' '}
                    <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </form>

            {mode === 'login' ? (
              <button
                className="pel-login-mode-toggle"
                onClick={() => {
                  setLocalError(null)
                  setInfoMessage(null)
                  setMode('activate')
                }}
                type="button"
              >
                First time here? Activate with a temporary password
              </button>
            ) : (
              <button
                className="pel-login-mode-toggle"
                onClick={() => {
                  setLocalError(null)
                  setInfoMessage(null)
                  setMode('login')
                }}
                type="button"
              >
                Back to sign in
              </button>
            )}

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
