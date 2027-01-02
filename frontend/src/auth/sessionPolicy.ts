export const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000 // 30 minutes before warning
export const INACTIVITY_WARNING_DURATION_MS = 5 * 60 * 1000 // 5-minute countdown after warning
export const TOTAL_INACTIVITY_LIMIT_MS =
  INACTIVITY_TIMEOUT_MS + INACTIVITY_WARNING_DURATION_MS // 35 minutes total
export const ABSOLUTE_SESSION_LIMIT_MS = 12 * 60 * 60 * 1000 // 12 hours absolute limit
export const PROACTIVE_REFRESH_WINDOW_MS = 2 * 60 * 1000

export const SESSION_WARNING_HEADING = 'Still there?'
export const SESSION_WARNING_CONTINUE_LABEL = 'Yes, continue working'
export const SESSION_WARNING_LOGOUT_LABEL = 'No, log me out'

// Non-sensitive cross-tab sync keys (never store tokens or user PII here).
export const SHARED_ACTIVITY_KEY = 'pel.auth.activity.v1'
export const SHARED_LOGOUT_KEY = 'pel.auth.logout-signal.v1'
export const SESSION_CHANNEL_NAME = 'pel.auth.session.v1'

export type SessionExpiryReason = 'inactivity' | 'absolute'

export interface SharedSessionActivity {
  sessionKey: string
  lastActivityAt: number
  sessionStartedAt: number
}

export interface SharedLogoutSignal {
  sessionKey: string
  reason: 'manual' | 'inactivity' | 'absolute' | 'revoked'
  message: string
  at: number
}

export type SessionBroadcastMessage =
  | ({ type: 'activity' } & SharedSessionActivity)
  | ({ type: 'logout' } & SharedLogoutSignal)

export interface StorageLike {
  getItem: (key: string) => string | null
  setItem: (key: string, value: string) => void
  removeItem: (key: string) => void
}

export interface BroadcastChannelLike {
  postMessage: (message: unknown) => void
  close?: () => void
}

export function getUnauthorizedMessage(event?: { errorCode?: string }): string {
  switch (event?.errorCode) {
    case 'SESSION_IDLE_EXPIRED':
      return 'You were signed out after 30 minutes of inactivity. Please sign in again.'
    case 'SESSION_ABSOLUTE_LIMIT':
      return 'Your 12-hour session has ended. Please sign in again.'
    case 'SESSION_REVOKED':
      return 'Your session was ended. Please sign in again.'
    default:
      return 'Your session expired. Sign in again.'
  }
}

export function parsePositiveNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value
  }
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null
  }
  return null
}

export function parseSharedSessionActivity(
  raw: string | null | undefined,
): SharedSessionActivity | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const sessionKey =
      typeof parsed.sessionKey === 'string' && parsed.sessionKey.trim().length > 0
        ? parsed.sessionKey
        : null
    const lastActivityAt = parsePositiveNumber(parsed.lastActivityAt)
    const sessionStartedAt = parsePositiveNumber(parsed.sessionStartedAt)
    if (!sessionKey || lastActivityAt === null || sessionStartedAt === null) {
      return null
    }
    return { sessionKey, lastActivityAt, sessionStartedAt }
  } catch {
    return null
  }
}

export function parseSharedLogoutSignal(
  raw: string | null | undefined,
): SharedLogoutSignal | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const sessionKey =
      typeof parsed.sessionKey === 'string' && parsed.sessionKey.trim().length > 0
        ? parsed.sessionKey
        : null
    const at = parsePositiveNumber(parsed.at)
    const message = typeof parsed.message === 'string' ? parsed.message : ''
    const reason = parsed.reason
    if (
      !sessionKey ||
      at === null ||
      (reason !== 'manual' &&
        reason !== 'inactivity' &&
        reason !== 'absolute' &&
        reason !== 'revoked')
    ) {
      return null
    }
    return { sessionKey, reason, message, at }
  } catch {
    return null
  }
}

export function readSharedSessionActivity(
  sessionKey: string | null,
  storage: StorageLike | null,
): SharedSessionActivity | null {
  if (!sessionKey || !storage) return null
  try {
    const parsed = parseSharedSessionActivity(storage.getItem(SHARED_ACTIVITY_KEY))
    if (!parsed || parsed.sessionKey !== sessionKey) return null
    return parsed
  } catch {
    return null
  }
}

export function writeSharedSessionActivity(
  activity: SharedSessionActivity,
  storage: StorageLike | null,
  channel?: BroadcastChannelLike | null,
): SharedSessionActivity {
  let merged = activity
  if (activity.sessionKey && storage) {
    try {
      const existing = readSharedSessionActivity(activity.sessionKey, storage)
      merged = {
        sessionKey: activity.sessionKey,
        lastActivityAt: Math.max(
          activity.lastActivityAt,
          existing?.lastActivityAt ?? 0,
        ),
        sessionStartedAt: existing
          ? Math.min(activity.sessionStartedAt, existing.sessionStartedAt)
          : activity.sessionStartedAt,
      }
      storage.setItem(SHARED_ACTIVITY_KEY, JSON.stringify(merged))
    } catch {
      // Storage unavailable; local tab timer still functions.
    }
  }
  if (channel && activity.sessionKey) {
    try {
      const message: SessionBroadcastMessage = {
        type: 'activity',
        ...merged,
      }
      channel.postMessage(message)
    } catch {
      // Ignore broadcast errors.
    }
  }
  return merged
}

export function broadcastSessionLogoutSignal(
  signal: SharedLogoutSignal,
  storage: StorageLike | null,
  channel?: BroadcastChannelLike | null,
): void {
  if (!signal.sessionKey) return
  if (storage) {
    try {
      storage.setItem(SHARED_LOGOUT_KEY, JSON.stringify(signal))
      const existing = readSharedSessionActivity(signal.sessionKey, storage)
      if (existing) {
        storage.removeItem(SHARED_ACTIVITY_KEY)
      }
    } catch {
      // Ignore storage errors.
    }
  }
  if (channel) {
    try {
      const message: SessionBroadcastMessage = {
        type: 'logout',
        ...signal,
      }
      channel.postMessage(message)
    } catch {
      // Ignore broadcast errors.
    }
  }
}

export function computeSessionStatus(
  startedAt: number,
  lastActivityAt: number,
  now: number,
):
  | { state: 'expired'; reason: SessionExpiryReason; warningSecondsLeft: null }
  | { state: 'warning'; warningSecondsLeft: number }
  | { state: 'active'; warningSecondsLeft: null } {
  const absoluteRemaining = startedAt + ABSOLUTE_SESSION_LIMIT_MS - now
  if (absoluteRemaining <= 0) {
    return { state: 'expired', reason: 'absolute', warningSecondsLeft: null }
  }
  const idleElapsed = now - lastActivityAt
  if (idleElapsed >= TOTAL_INACTIVITY_LIMIT_MS) {
    return { state: 'expired', reason: 'inactivity', warningSecondsLeft: null }
  }
  if (idleElapsed >= INACTIVITY_TIMEOUT_MS) {
    const seconds = Math.max(
      1,
      Math.ceil((TOTAL_INACTIVITY_LIMIT_MS - idleElapsed) / 1000),
    )
    return { state: 'warning', warningSecondsLeft: seconds }
  }
  return { state: 'active', warningSecondsLeft: null }
}

/**
 * Resolves the effective session timestamps and status by reconciling the
 * current tab with any newer activity recorded by duplicated tabs sharing the
 * same opaque sessionKey (no token is ever stored in localStorage).
 */
export function evaluateTabSessionWithSharedActivity(params: {
  sessionKey: string | null
  localStartedAt: number
  localLastActivityAt: number
  now: number
  sharedStorage: StorageLike | null
}): {
  effectiveStartedAt: number
  effectiveLastActivityAt: number
  status: ReturnType<typeof computeSessionStatus>
} {
  const shared = readSharedSessionActivity(
    params.sessionKey,
    params.sharedStorage,
  )
  const effectiveStartedAt = shared
    ? Math.min(params.localStartedAt, shared.sessionStartedAt)
    : params.localStartedAt
  const effectiveLastActivityAt = shared
    ? Math.max(params.localLastActivityAt, shared.lastActivityAt)
    : params.localLastActivityAt
  return {
    effectiveStartedAt,
    effectiveLastActivityAt,
    status: computeSessionStatus(
      effectiveStartedAt,
      effectiveLastActivityAt,
      params.now,
    ),
  }
}
