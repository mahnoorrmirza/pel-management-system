import { createContext, useContext } from 'react'
import type { AuthenticatedUser, LoginCredentials } from '../api/apiClient'

export type AuthState =
  | { status: 'loading'; user: null; error: null }
  | { status: 'authenticated'; user: AuthenticatedUser; error: null }
  | { status: 'unauthenticated'; user: null; error: string | null }
  | { status: 'unavailable'; user: null; error: string }

export interface AuthContextValue {
  state: AuthState
  login: (credentials: LoginCredentials) => Promise<void>
  logout: (message?: string, options?: { skipServerRevoke?: boolean }) => Promise<void>
  retrySession: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.')
  }
  return context
}
