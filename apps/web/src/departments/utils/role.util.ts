/**
 * @file Shared role-checking utilities for Department routes and sidebar navigation.
 */
import type { DepartmentSessionUser } from "../types/auth.types.department";

/**
 * Returns true if the user holds at least one of the specified role codes.
 *
 * @param {Pick<DepartmentSessionUser, "roles"> | null | undefined} user
 * @param {readonly string[]} allowedRoles
 * @returns {boolean}
 */
export function hasAnyRole(
  user: Pick<DepartmentSessionUser, "roles"> | null | undefined,
  allowedRoles: readonly string[],
): boolean {
  if (!user || !Array.isArray(user.roles)) return false;
  return user.roles.some((role) => allowedRoles.includes(role));
}
