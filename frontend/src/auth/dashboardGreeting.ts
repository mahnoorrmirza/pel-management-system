const SESSION_GREETING_KEY = 'pel.dashboard.greeting.index.v2'
const LAST_GREETING_KEY = 'pel.dashboard.greeting.last.v2'

export const LOGIN_GREETING = "Oh, look who's back."

export const DASHBOARD_GREETING_TEMPLATES: readonly string[] = [
  'Good to see you, {name}.',
  'Ready for another productive day, {name}?',
  'Welcome back, {name}.',
  "Let's make today count, {name}.",
  "Glad you're here, {name}.",
  'Nice to have you back, {name}.',
  'Hope your day is off to a great start, {name}.',
  'Fresh day, fresh progress, {name}.',
]

function formatGreeting(template: string, name?: string | null): string {
  const cleaned = (name ?? '').trim()
  if (!cleaned) {
    return template
      .replace(', {name}', '')
      .replace(' {name}', '')
  }
  return template.replaceAll('{name}', cleaned)
}

function resolveGreetingIndex(): number {
  const total = DASHBOARD_GREETING_TEMPLATES.length
  let lastIndex = -1
  try {
    const raw = window.localStorage.getItem(LAST_GREETING_KEY)
    if (raw !== null) {
      const parsed = Number.parseInt(raw, 10)
      if (Number.isInteger(parsed) && parsed >= 0 && parsed < total) {
        lastIndex = parsed
      }
    }
  } catch {
    // Ignore storage read errors.
  }

  if (total <= 1) return 0
  let nextIndex = Math.floor(Math.random() * total)
  if (nextIndex === lastIndex) {
    nextIndex = (nextIndex + 1) % total
  }
  return nextIndex
}

export function selectSessionGreeting(name?: string | null): string {
  const index = resolveGreetingIndex()
  try {
    window.sessionStorage.setItem(SESSION_GREETING_KEY, String(index))
    window.localStorage.setItem(LAST_GREETING_KEY, String(index))
  } catch {
    // Storage unavailable; caller still receives the formatted greeting.
  }
  return formatGreeting(DASHBOARD_GREETING_TEMPLATES[index] ?? DASHBOARD_GREETING_TEMPLATES[0], name)
}

export function getSessionGreeting(name?: string | null): string {
  const total = DASHBOARD_GREETING_TEMPLATES.length
  let index: number | null = null
  try {
    const saved = window.sessionStorage.getItem(SESSION_GREETING_KEY)
    if (saved !== null) {
      const parsed = Number.parseInt(saved, 10)
      if (Number.isInteger(parsed) && parsed >= 0 && parsed < total) {
        index = parsed
      }
    }
  } catch {
    // Ignore storage read errors.
  }

  if (index === null) {
    index = resolveGreetingIndex()
    try {
      window.sessionStorage.setItem(SESSION_GREETING_KEY, String(index))
      window.localStorage.setItem(LAST_GREETING_KEY, String(index))
    } catch {
      // Ignore storage write errors.
    }
  }

  return formatGreeting(DASHBOARD_GREETING_TEMPLATES[index] ?? DASHBOARD_GREETING_TEMPLATES[0], name)
}

export function clearSessionGreeting(): void {
  try {
    window.sessionStorage.removeItem(SESSION_GREETING_KEY)
  } catch {
    // Ignore storage removal errors.
  }
}
