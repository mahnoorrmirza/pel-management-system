const SESSION_GREETING_KEY = 'pel.dashboard.greeting.v1'

export const DASHBOARD_GREETINGS: readonly string[] = [
  "Oh, look who's back.",
  'Clocked in? Mentally?',
  "The spreadsheet isn't going to update itself.",
  'Your tabs missed you.',
  "No pressure. Just everyone's future.",
  'Plot twist: you have work to do.',
  "You're not procrastinating. You're prioritizing.",
  'Not you again.',
  'Plot twist: more paperwork.',
]

export function selectSessionGreeting(): string {
  const index = Math.floor(Math.random() * DASHBOARD_GREETINGS.length)
  const greeting = DASHBOARD_GREETINGS[index] ?? DASHBOARD_GREETINGS[0]
  try {
    window.sessionStorage.setItem(SESSION_GREETING_KEY, greeting)
  } catch {
    // Session storage unavailable; caller still receives the selected greeting.
  }
  return greeting
}

export function getSessionGreeting(): string {
  try {
    const saved = window.sessionStorage.getItem(SESSION_GREETING_KEY)
    if (saved && DASHBOARD_GREETINGS.includes(saved)) {
      return saved
    }
  } catch {
    // Fall through to deterministic fallback for this session only.
  }
  return DASHBOARD_GREETINGS[0]
}

export function clearSessionGreeting(): void {
  try {
    window.sessionStorage.removeItem(SESSION_GREETING_KEY)
  } catch {
    // Ignore storage removal errors.
  }
}
