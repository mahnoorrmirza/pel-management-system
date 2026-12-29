import { useCallback, useEffect, useRef, useState } from 'react'

export const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000 // 30 minutes
export const INACTIVITY_WARNING_MS = 2 * 60 * 1000 // 2 minutes before expiry
export const ABSOLUTE_SESSION_LIMIT_MS = 12 * 60 * 60 * 1000 // 12 hours

const SESSION_STARTED_KEY = 'pel.auth.session-started-at.v1'
const LAST_ACTIVITY_KEY = 'pel.auth.last-activity-at.v1'

export function markSessionStarted(now = Date.now()): void {
  try {
    window.sessionStorage.setItem(SESSION_STARTED_KEY, String(now))
    window.sessionStorage.setItem(LAST_ACTIVITY_KEY, String(now))
  } catch {
    // Storage unavailable; hook keeps in-memory timestamps.
  }
}

export function clearSessionTimestamps(): void {
  try {
    window.sessionStorage.removeItem(SESSION_STARTED_KEY)
    window.sessionStorage.removeItem(LAST_ACTIVITY_KEY)
  } catch {
    // Ignore storage errors.
  }
}

function readTimestamp(key: string): number | null {
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  } catch {
    return null
  }
}

export type SessionExpiryReason = 'inactivity' | 'absolute'

export function getSessionRemainingSeconds(now = Date.now()): {
  inactivitySeconds: number
  absoluteSeconds: number
} | null {
  const startedAt = readTimestamp(SESSION_STARTED_KEY)
  const lastActivity = readTimestamp(LAST_ACTIVITY_KEY)
  if (startedAt === null && lastActivity === null) return null
  const effectiveStart = startedAt ?? now
  const effectiveActivity = lastActivity ?? effectiveStart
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
) {
  const [warningSecondsLeft, setWarningSecondsLeft] = useState<number | null>(
    null,
  )
  const startedAtRef = useRef<number>(0)
  const lastActivityRef = useRef<number>(0)
  const expiredRef = useRef(false)
  const warningRef = useRef<number | null>(null)
  const onExpireRef = useRef(onExpire)

  useEffect(() => {
    onExpireRef.current = onExpire
  }, [onExpire])

  const resetInactivity = useCallback(() => {
    const now = Date.now()
    // Activity resets only the inactivity timer, never the 12-hour absolute limit.
    lastActivityRef.current = now
    try {
      window.sessionStorage.setItem(LAST_ACTIVITY_KEY, String(now))
    } catch {
      // Ignore storage errors.
    }
    if (warningRef.current !== null) {
      warningRef.current = null
      setWarningSecondsLeft(null)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      expiredRef.current = false
      warningRef.current = null
      return
    }

    const now = Date.now()
    const storedStart = readTimestamp(SESSION_STARTED_KEY)
    const storedActivity = readTimestamp(LAST_ACTIVITY_KEY)
    startedAtRef.current = storedStart ?? now
    lastActivityRef.current = storedActivity ?? now
    if (!storedStart) markSessionStarted(now)
    expiredRef.current = false

    let lastThrottleWrite = now
    const handleUserActivity = () => {
      // Once the warning modal is visible, require explicit "Stay signed in" click.
      if (warningRef.current !== null) return
      const current = Date.now()
      if (current - lastThrottleWrite < 5000) return
      lastThrottleWrite = current
      lastActivityRef.current = current
      try {
        window.sessionStorage.setItem(LAST_ACTIVITY_KEY, String(current))
      } catch {
        // Ignore storage errors.
      }
    }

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
      const absoluteRemaining =
        startedAtRef.current + ABSOLUTE_SESSION_LIMIT_MS - current
      const inactivityRemaining =
        lastActivityRef.current + INACTIVITY_TIMEOUT_MS - current

      if (absoluteRemaining <= 0) {
        expiredRef.current = true
        warningRef.current = null
        setWarningSecondsLeft(null)
        onExpireRef.current('absolute')
        return
      }

      if (inactivityRemaining <= 0) {
        expiredRef.current = true
        warningRef.current = null
        setWarningSecondsLeft(null)
        onExpireRef.current('inactivity')
        return
      }

      if (inactivityRemaining <= INACTIVITY_WARNING_MS) {
        const seconds = Math.max(1, Math.ceil(inactivityRemaining / 1000))
        warningRef.current = seconds
        setWarningSecondsLeft(seconds)
      } else if (warningRef.current !== null) {
        warningRef.current = null
        setWarningSecondsLeft(null)
      }
    }, 1000)

    return () => {
      window.clearInterval(interval)
      events.forEach((event) =>
        window.removeEventListener(event, handleUserActivity),
      )
    }
  }, [isAuthenticated])

  return {
    warningSecondsLeft: isAuthenticated ? warningSecondsLeft : null,
    staySignedIn: resetInactivity,
  }
}
