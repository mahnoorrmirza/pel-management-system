import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  apiClient,
  ApiError,
  type LoginCredentials,
} from '../api/apiClient'
import { AuthContext, type AuthState } from './AuthContext'
import {
  clearSessionGreeting,
  selectSessionGreeting,
} from './dashboardGreeting'
import { getUnauthorizedMessage } from './sessionPolicy'
import {
  broadcastSessionLogout,
  clearSessionTimestamps,
  markSessionStarted,
} from './useSessionSecurity'

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  return 'Authentication could not be completed. Try again.'
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    status: 'loading',
    user: null,
    error: null,
  })

  const clearLocalAuth = useCallback((message: string | null) => {
    clearSessionGreeting()
    clearSessionTimestamps()
    apiClient.setProactiveRefreshPaused(false)
    setState({
      status: 'unauthenticated',
      user: null,
      error: message,
    })
  }, [])

  const restoreSession = useCallback(async () => {
    await Promise.resolve()
    try {
      if (!apiClient.hasSession()) {
        setState({ status: 'unauthenticated', user: null, error: null })
        return
      }
      const user = await apiClient.me()
      setState({ status: 'authenticated', user, error: null })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearLocalAuth(getUnauthorizedMessage({ errorCode: error.errorCode }))
        return
      }
      setState({
        status: 'unavailable',
        user: null,
        error: getErrorMessage(error),
      })
    }
  }, [clearLocalAuth])

  const retrySession = useCallback(async () => {
    setState({ status: 'loading', user: null, error: null })
    await restoreSession()
  }, [restoreSession])

  useEffect(() => {
    const unsubscribe = apiClient.onUnauthorized((event) => {
      const sessionKey = event.sessionKey ?? apiClient.getSessionKey()
      const message = getUnauthorizedMessage(event)
      if (sessionKey) {
        broadcastSessionLogout({
          sessionKey,
          reason:
            event.errorCode === 'SESSION_ABSOLUTE_LIMIT'
              ? 'absolute'
              : event.errorCode === 'SESSION_IDLE_EXPIRED'
                ? 'inactivity'
                : 'revoked',
          message,
          at: Date.now(),
        })
      }
      clearLocalAuth(message)
    })
    void Promise.resolve().then(restoreSession)
    return unsubscribe
  }, [restoreSession, clearLocalAuth])

  const login = useCallback(async (credentials: LoginCredentials) => {
    setState({ status: 'unauthenticated', user: null, error: null })
    try {
      const response = await apiClient.login(credentials)
      selectSessionGreeting(response.user.firstName)
      markSessionStarted(Date.now(), apiClient.getSessionKey())
      setState({
        status: 'authenticated',
        user: response.user,
        error: null,
      })
    } catch (error) {
      setState({
        status: 'unauthenticated',
        user: null,
        error: getErrorMessage(error),
      })
    }
  }, [])

  const logout = useCallback(
    async (message?: string, options?: { skipServerRevoke?: boolean }) => {
      const sessionKey = apiClient.getSessionKey()
      const resolvedMessage = message ?? 'You signed out.'
      if (!options?.skipServerRevoke && sessionKey) {
        broadcastSessionLogout({
          sessionKey,
          reason: 'manual',
          message: resolvedMessage,
          at: Date.now(),
        })
      }
      clearLocalAuth(message ?? null)
      if (options?.skipServerRevoke) {
        apiClient.clearLocalSession()
        return
      }
      try {
        await apiClient.logout()
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          // Server session is already expired/revoked; keep the caller's message.
          return
        }
        setState({
          status: 'unauthenticated',
          user: null,
          error:
            message ??
            'You were signed out on this device, but the backend could not confirm revocation. The access token will expire automatically.',
        })
      }
    },
    [clearLocalAuth],
  )

  const value = useMemo(
    () => ({ state, login, logout, retrySession }),
    [state, login, logout, retrySession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
