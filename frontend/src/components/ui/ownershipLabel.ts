export type PersonNameLike = {
  firstName: string
  lastName: string
}

export function formatPersonName(
  person: PersonNameLike | string | null | undefined,
  fallback = 'Unknown',
): string {
  if (!person) return fallback
  if (typeof person === 'string') {
    const trimmed = person.trim()
    return trimmed || fallback
  }
  const full = `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim()
  return full || fallback
}

/**
 * Formats record ownership consistently across all modules.
 *
 * Visibility permissions (e.g., `students.view.all`) never imply ownership.
 * A record is labelled "Assigned to you" strictly when `assignedEmployeeId`
 * matches the authenticated user's ID.
 */
export function formatAssignedLabel(
  assignedEmployeeId: string | null | undefined,
  assignedEmployee: PersonNameLike | string | null | undefined,
  currentUserId: string | null | undefined,
): string {
  if (
    assignedEmployeeId &&
    currentUserId &&
    assignedEmployeeId === currentUserId
  ) {
    return 'Assigned to you'
  }
  const name = formatPersonName(assignedEmployee, '')
  if (name) return name
  return assignedEmployeeId ? 'Assigned employee' : 'Unassigned'
}
