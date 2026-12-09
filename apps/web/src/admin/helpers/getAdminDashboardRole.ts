/**
 * @file getAdminDashboardRole.ts
 * @description Resolves the dashboard persona for the administrative portal from a role list.
 */

export type AdminDashboardRole = "SUPER_ADMIN" | "ADMIN";

/**
 * Determines whether the user should see the Super Admin or Admin dashboard.
 * Note: Role checks in the frontend are for UX presentation only; the backend enforces all permissions.
 */
export function getAdminDashboardRole(
  roles: readonly string[],
): AdminDashboardRole {
  if (roles.includes("SUPER_ADMIN")) {
    return "SUPER_ADMIN";
  }
  return "ADMIN";
}
