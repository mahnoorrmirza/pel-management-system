import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { apiClient, ApiError, type LoginCredentials } from '../api/apiClient'
import { AuthContext, type AuthState } from './AuthContext'
import {
  clearSessionGreeting,
  selectSessionGreeting,
} from './dashboardGreeting'
import {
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
        clearSessionGreeting()
        clearSessionTimestamps()
        setState({
          status: 'unauthenticated',
          user: null,
          error: 'Your session expired. Sign in again.',
        })
        return
      }
      setState({
        status: 'unavailable',
        user: null,
        error: getErrorMessage(error),
      })
    }
  }, [])

  const retrySession = useCallback(async () => {
    setState({ status: 'loading', user: null, error: null })
    await restoreSession()
  }, [restoreSession])

  useEffect(() => {
    const unsubscribe = apiClient.onUnauthorized(() => {
      clearSessionGreeting()
      clearSessionTimestamps()
      setState({
        status: 'unauthenticated',
        user: null,
        error: 'Your session expired. Sign in again.',
      })
    })
    void Promise.resolve().then(restoreSession)
    return unsubscribe
  }, [restoreSession])

  const login = useCallback(async (credentials: LoginCredentials) => {
    setState({ status: 'unauthenticated', user: null, error: null })
    try {
      const response = await apiClient.login(credentials)
      selectSessionGreeting(response.user.firstName)
      markSessionStarted()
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

  const logout = useCallback(async (message?: string) => {
    clearSessionGreeting()
    clearSessionTimestamps()
    setState({
      status: 'unauthenticated',
      user: null,
      error: message ?? null,
    })
    try {
      await apiClient.logout()
    } catch {
      setState({
        status: 'unauthenticated',
        user: null,
        error:
          message ??
          'You were signed out on this device, but the backend could not confirm revocation. The access token will expire automatically.',
      })
    }
  }, [])

  const value = useMemo(
    () => ({ state, login, logout, retrySession }),
    [state, login, logout, retrySession],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
