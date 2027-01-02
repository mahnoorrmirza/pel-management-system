import { useCallback, useEffect, useRef, useState } from 'react'
import { apiClient, ApiError } from '../api/apiClient'
import {
  ABSOLUTE_SESSION_LIMIT_MS,
  broadcastSessionLogoutSignal,
  evaluateTabSessionWithSharedActivity,
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_DURATION_MS,
  parsePositiveNumber,
  parseSharedLogoutSignal,
  parseSharedSessionActivity,
  PROACTIVE_REFRESH_WINDOW_MS,
  readSharedSessionActivity,
  SESSION_CHANNEL_NAME,
  SHARED_ACTIVITY_KEY,
  SHARED_LOGOUT_KEY,
  TOTAL_INACTIVITY_LIMIT_MS,
  writeSharedSessionActivity,
  type SessionExpiryReason,
  type SharedLogoutSignal,
  type SharedSessionActivity,
} from './sessionPolicy'

export {
  ABSOLUTE_SESSION_LIMIT_MS,
  INACTIVITY_TIMEOUT_MS,
  INACTIVITY_WARNING_DURATION_MS,
  TOTAL_INACTIVITY_LIMIT_MS,
  type SessionExpiryReason,
}

const SESSION_STARTED_KEY = 'pel.auth.session-started-at.v1'
const LAST_ACTIVITY_KEY = 'pel.auth.last-activity-at.v1'

function getSessionStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

function getLocalStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}

function openSessionChannel(): BroadcastChannel | null {
  try {
    if (typeof BroadcastChannel === 'undefined') return null
    return new BroadcastChannel(SESSION_CHANNEL_NAME)
  } catch {
    return null
  }
}

export function broadcastSessionLogout(signal: SharedLogoutSignal): void {
  const channel = openSessionChannel()
  try {
    broadcastSessionLogoutSignal(signal, getLocalStorage(), channel)
  } finally {
    channel?.close()
  }
}

export function markSessionStarted(
  now = Date.now(),
  sessionKey: string | null = null,
): void {
  const storage = getSessionStorage()
  if (storage) {
    try {
      storage.setItem(SESSION_STARTED_KEY, String(now))
      storage.setItem(LAST_ACTIVITY_KEY, String(now))
    } catch {
      // Storage unavailable; hook keeps in-memory timestamps.
    }
  }
  if (sessionKey) {
    const channel = openSessionChannel()
    try {
      writeSharedSessionActivity(
        { sessionKey, lastActivityAt: now, sessionStartedAt: now },
        getLocalStorage(),
        channel,
      )
    } finally {
      channel?.close()
    }
  }
}

export function clearSessionTimestamps(): void {
  const storage = getSessionStorage()
  if (!storage) return
  try {
    storage.removeItem(SESSION_STARTED_KEY)
    storage.removeItem(LAST_ACTIVITY_KEY)
  } catch {
    // Ignore storage errors.
  }
}

function readTimestamp(key: string): number | null {
  const storage = getSessionStorage()
  if (!storage) return null
  try {
    return parsePositiveNumber(storage.getItem(key))
  } catch {
    return null
  }
}

function writeSessionTimestamp(key: string, value: number): void {
  const storage = getSessionStorage()
  if (!storage) return
  try {
    storage.setItem(key, String(value))
  } catch {
    // Ignore storage errors.
  }
}

export function getSessionRemainingSeconds(now = Date.now()): {
  inactivitySeconds: number
  absoluteSeconds: number
} | null {
  const startedAt = readTimestamp(SESSION_STARTED_KEY)
  const lastActivity = readTimestamp(LAST_ACTIVITY_KEY)
  if (startedAt === null && lastActivity === null) return null
  const sessionKey = apiClient.getSessionKey()
  const shared = readSharedSessionActivity(sessionKey, getLocalStorage())
  const effectiveStart = shared
    ? Math.min(startedAt ?? now, shared.sessionStartedAt)
    : (startedAt ?? now)
  const effectiveActivity = shared
    ? Math.max(lastActivity ?? effectiveStart, shared.lastActivityAt)
    : (lastActivity ?? effectiveStart)
  return {
    inactivitySeconds: Math.max(
      0,
      Math.ceil((effectiveActivity + INACTIVITY_TIMEOUT_MS - now) / 1000),
    ),
    absoluteSeconds: Math.max(
      0,
      Math.ceil((effectiveStart + ABSOLUTE_SESSION_LIMIT_MS - now) / 1000),
    ),
  }
}

export function useSessionSecurity(
  isAuthenticated: boolean,
  onExpire: (reason: SessionExpiryReason) => void,
  onRemoteLogout?: (message?: string) => void,
) {
  const [warningSecondsLeft, setWarningSecondsLeft] = useState<number | null>(
    null,
  )
  const [isKeepingAlive, setIsKeepingAlive] = useState(false)
  const [keepAliveError, setKeepAliveError] = useState<string | null>(null)
  const startedAtRef = useRef<number>(0)
  const lastActivityRef = useRef<number>(0)
  const expiredRef = useRef(false)
  const warningRef = useRef<number | null>(null)
  const sessionKeyRef = useRef<string | null>(null)
  const channelRef = useRef<BroadcastChannel | null>(null)
  const nextBackgroundRefreshAtRef = useRef<number>(0)
  const backgroundRefreshInFlightRef = useRef(false)
  const onExpireRef = useRef(onExpire)
  const onRemoteLogoutRef = useRef(onRemoteLogout)

  useEffect(() => {
    onExpireRef.current = onExpire
  }, [onExpire])

  useEffect(() => {
    onRemoteLogoutRef.current = onRemoteLogout
  }, [onRemoteLogout])

  const applyActivityTimestamp = useCallback(
    (timestamp: number, broadcast: boolean) => {
      if (timestamp > lastActivityRef.current) {
        lastActivityRef.current = timestamp
      }
      writeSessionTimestamp(LAST_ACTIVITY_KEY, lastActivityRef.current)
      if (broadcast && sessionKeyRef.current) {
        writeSharedSessionActivity(
          {
            sessionKey: sessionKeyRef.current,
            lastActivityAt: lastActivityRef.current,
            sessionStartedAt: startedAtRef.current,
          },
          getLocalStorage(),
          channelRef.current,
        )
      }
      if (
        warningRef.current !== null &&
        Date.now() - lastActivityRef.current < INACTIVITY_TIMEOUT_MS
      ) {
        warningRef.current = null
        setWarningSecondsLeft(null)
        setKeepAliveError(null)
        apiClient.setProactiveRefreshPaused(false)
      }
    },
    [],
  )

  const staySignedIn = useCallback(async () => {
    if (isKeepingAlive) return
    setIsKeepingAlive(true)
    setKeepAliveError(null)
    try {
      await apiClient.keepAlive()
      const now = Date.now()
      lastActivityRef.current = now
      writeSessionTimestamp(LAST_ACTIVITY_KEY, now)
      sessionKeyRef.current = apiClient.getSessionKey() ?? sessionKeyRef.current
      if (sessionKeyRef.current) {
        writeSharedSessionActivity(
          {
            sessionKey: sessionKeyRef.current,
            lastActivityAt: now,
            sessionStartedAt: startedAtRef.current,
          },
          getLocalStorage(),
          channelRef.current,
        )
      }
      warningRef.current = null
      setWarningSecondsLeft(null)
      apiClient.setProactiveRefreshPaused(false)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        return
      }
      setKeepAliveError(
        error instanceof ApiError
          ? error.message
          : 'Could not reach the server to keep your session active. Try again.',
      )
    } finally {
      setIsKeepingAlive(false)
    }
  }, [isKeepingAlive])

  useEffect(() => {
    if (!isAuthenticated) {
      expiredRef.current = false
      warningRef.current = null
      sessionKeyRef.current = null
      apiClient.setProactiveRefreshPaused(false)
      return
    }

    const now = Date.now()
    const sessionKey = apiClient.getSessionKey()
    sessionKeyRef.current = sessionKey
    const storedStart = readTimestamp(SESSION_STARTED_KEY)
    const storedActivity = readTimestamp(LAST_ACTIVITY_KEY)
    const shared = readSharedSessionActivity(sessionKey, getLocalStorage())

    startedAtRef.current = shared
      ? Math.min(storedStart ?? now, shared.sessionStartedAt)
      : (storedStart ?? now)
    lastActivityRef.current = shared
      ? Math.max(storedActivity ?? now, shared.lastActivityAt)
      : (storedActivity ?? now)

    writeSessionTimestamp(SESSION_STARTED_KEY, startedAtRef.current)
    writeSessionTimestamp(LAST_ACTIVITY_KEY, lastActivityRef.current)
    expiredRef.current = false
    apiClient.setProactiveRefreshPaused(false)

    const channel = openSessionChannel()
    channelRef.current = channel

    if (sessionKey) {
      writeSharedSessionActivity(
        {
          sessionKey,
          lastActivityAt: lastActivityRef.current,
          sessionStartedAt: startedAtRef.current,
        },
        getLocalStorage(),
        channel,
      )
    }

    const handleRemoteActivity = (incoming: SharedSessionActivity) => {
      if (!sessionKeyRef.current || incoming.sessionKey !== sessionKeyRef.current) {
        return
      }
      if (incoming.sessionStartedAt < startedAtRef.current) {
        startedAtRef.current = incoming.sessionStartedAt
        writeSessionTimestamp(SESSION_STARTED_KEY, startedAtRef.current)
      }
      if (incoming.lastActivityAt > lastActivityRef.current) {
        applyActivityTimestamp(incoming.lastActivityAt, false)
      }
    }

    const handleRemoteLogout = (signal: SharedLogoutSignal) => {
      if (!sessionKeyRef.current || signal.sessionKey !== sessionKeyRef.current) {
        return
      }
      if (expiredRef.current) return
      expiredRef.current = true
      warningRef.current = null
      setWarningSecondsLeft(null)
      apiClient.setProactiveRefreshPaused(true)
      onRemoteLogoutRef.current?.(signal.message || undefined)
    }

    if (channel) {
      channel.onmessage = (event: MessageEvent<unknown>) => {
        const data = event.data as Record<string, unknown> | null
        if (!data || typeof data !== 'object') return
        if (data.type === 'activity') {
          const parsed = parseSharedSessionActivity(JSON.stringify(data))
          if (parsed) handleRemoteActivity(parsed)
        } else if (data.type === 'logout') {
          const parsed = parseSharedLogoutSignal(JSON.stringify(data))
          if (parsed) handleRemoteLogout(parsed)
        }
      }
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === SHARED_ACTIVITY_KEY) {
        const parsed = parseSharedSessionActivity(event.newValue)
        if (parsed) handleRemoteActivity(parsed)
      } else if (event.key === SHARED_LOGOUT_KEY) {
        const parsed = parseSharedLogoutSignal(event.newValue)
        if (parsed) handleRemoteLogout(parsed)
      }
    }
    window.addEventListener('storage', handleStorage)

    let lastThrottleWrite = now
    const recordLocalActivity = (ignoreWhenWarning: boolean) => {
      if (ignoreWhenWarning && warningRef.current !== null) return
      const current = Date.now()
      if (current - lastThrottleWrite < 5000 && warningRef.current === null) return
      lastThrottleWrite = current
      applyActivityTimestamp(current, true)
    }

    const handleUserActivity = () => {
      recordLocalActivity(true)
    }

    const unsubscribeApiActivity = apiClient.onActivity(() => {
      recordLocalActivity(warningRef.current !== null)
    })

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'scroll',
      'touchstart',
    ]
    events.forEach((event) =>
      window.addEventListener(event, handleUserActivity, { passive: true }),
    )

    const interval = window.setInterval(() => {
      if (expiredRef.current) return
      const current = Date.now()

      const evaluated = evaluateTabSessionWithSharedActivity({
        sessionKey: sessionKeyRef.current,
        localStartedAt: startedAtRef.current,
        localLastActivityAt: lastActivityRef.current,
        now: current,
        sharedStorage: getLocalStorage(),
      })

      if (evaluated.effectiveStartedAt < startedAtRef.current) {
        startedAtRef.current = evaluated.effectiveStartedAt
        writeSessionTimestamp(SESSION_STARTED_KEY, startedAtRef.current)
      }
      if (evaluated.effectiveLastActivityAt > lastActivityRef.current) {
        lastActivityRef.current = evaluated.effectiveLastActivityAt
        writeSessionTimestamp(LAST_ACTIVITY_KEY, lastActivityRef.current)
      }

      if (evaluated.status.state === 'expired') {
        expiredRef.current = true
        warningRef.current = null
        setWarningSecondsLeft(null)
        apiClient.setProactiveRefreshPaused(true)
        if (sessionKeyRef.current) {
          broadcastSessionLogoutSignal(
            {
              sessionKey: sessionKeyRef.current,
              reason: evaluated.status.reason,
              message:
                evaluated.status.reason === 'absolute'
                  ? 'Your 12-hour session has ended. Please sign in again.'
                  : 'You were signed out after 30 minutes of inactivity. Please sign in again.',
              at: current,
            },
            getLocalStorage(),
            channelRef.current,
          )
        }
        onExpireRef.current(evaluated.status.reason)
        return
      }

      if (evaluated.status.state === 'warning') {
        warningRef.current = evaluated.status.warningSecondsLeft
        setWarningSecondsLeft(evaluated.status.warningSecondsLeft)
        apiClient.setProactiveRefreshPaused(true)
        return
      }

      if (warningRef.current !== null) {
        warningRef.current = null
        setWarningSecondsLeft(null)
        setKeepAliveError(null)
      }
      apiClient.setProactiveRefreshPaused(false)

      const tokenRemainingMs = apiClient.getTokenRemainingMs()
      if (
        tokenRemainingMs !== null &&
        tokenRemainingMs <= PROACTIVE_REFRESH_WINDOW_MS &&
        !backgroundRefreshInFlightRef.current &&
        current >= nextBackgroundRefreshAtRef.current
      ) {
        backgroundRefreshInFlightRef.current = true
        void apiClient
          .refreshSession()
          .then(() => {
            nextBackgroundRefreshAtRef.current = 0
          })
          .catch(() => {
            nextBackgroundRefreshAtRef.current = Date.now() + 15_000
          })
          .finally(() => {
            backgroundRefreshInFlightRef.current = false
          })
      }
    }, 1000)

    return () => {
      window.clearInterval(interval)
      unsubscribeApiActivity()
      window.removeEventListener('storage', handleStorage)
      events.forEach((event) =>
        window.removeEventListener(event, handleUserActivity),
      )
      channel?.close()
      if (channelRef.current === channel) {
        channelRef.current = null
      }
    }
  }, [isAuthenticated, applyActivityTimestamp])

  return {
    warningSecondsLeft: isAuthenticated ? warningSecondsLeft : null,
    isKeepingAlive,
    keepAliveError,
    staySignedIn,
  }
}
