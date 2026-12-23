import type { AuthenticatedUser } from '../api/apiClient'

export function hasPermission(
  user: AuthenticatedUser | null | undefined,
  permission: string,
): boolean {
  return user?.permissions.includes(permission) ?? false
}

export function hasAnyPermission(
  user: AuthenticatedUser | null | undefined,
  permissions: readonly string[],
): boolean {
  return permissions.some((permission) => hasPermission(user, permission))
}

export function hasAllPermissions(
  user: AuthenticatedUser | null | undefined,
  permissions: readonly string[],
): boolean {
  return permissions.every((permission) => hasPermission(user, permission))
}

export function hasRole(
  user: AuthenticatedUser | null | undefined,
  roleKey: string,
): boolean {
  return user?.roles.some((role) => role.key === roleKey) ?? false
}
