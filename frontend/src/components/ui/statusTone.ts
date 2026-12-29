export type StatusTone = 'ok' | 'warn' | 'bad' | 'gold' | 'info'

export function getStatusTone(value: string): StatusTone {
  const normalized = value.trim().toLowerCase().replaceAll('_', ' ')
  if (!normalized) return 'info'

  if (
    normalized.includes('approved') ||
    normalized.includes('enrolled') ||
    normalized.includes('completed') ||
    normalized.includes('complete') ||
    normalized.includes('unconditional') ||
    normalized.includes('converted') ||
    normalized.includes('qualified') ||
    normalized === 'active' ||
    normalized === 'enabled'
  ) {
    return 'ok'
  }

  if (
    normalized.includes('reject') ||
    normalized.includes('refus') ||
    normalized.includes('withdraw') ||
    normalized.includes('expired') ||
    normalized.includes('overdue') ||
    normalized.includes('lost') ||
    normalized.includes('cancel') ||
    normalized.includes('deactivat') ||
    normalized === 'inactive' ||
    normalized === 'high' ||
    normalized === 'urgent'
  ) {
    return 'bad'
  }

  if (
    normalized.includes('pending') ||
    normalized.includes('hold') ||
    normalized.includes('review') ||
    normalized.includes('follow-up') ||
    normalized.includes('follow up') ||
    normalized.includes('needed') ||
    normalized.includes('medium') ||
    normalized.includes('today')
  ) {
    return 'warn'
  }

  if (
    normalized.includes('offer') ||
    normalized.includes('conditional') ||
    normalized.includes('interview') ||
    normalized.includes('invited') ||
    normalized.includes('interested') ||
    normalized.includes('draft') ||
    normalized.includes('meeting')
  ) {
    return 'gold'
  }

  return 'info'
}

export function getStatusToneClass(value: string): string {
  return `tone-${getStatusTone(value)}`
}

export function getStatusBadgeClass(value: string): string {
  return `pel-tone-badge ${getStatusToneClass(value)}`
}

export function getDueDateToneClass(isoDate: string | null | undefined, completed = false): string | null {
  if (!isoDate || completed) return null
  const parsed = new Date(isoDate)
  if (Number.isNaN(parsed.getTime())) return null

  const today = new Date()
  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
  const dueStart = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime()

  if (dueStart < todayStart) return 'pel-tone-badge tone-bad'
  if (dueStart === todayStart) return 'pel-tone-badge tone-warn'
  return null
}

export function formatBadgeLabel(value: string): string {
  return value.replaceAll('_', ' ')
}
