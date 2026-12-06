import type { DashboardRole } from "@/departments/types/department-dashboard.types";

/**
 * Resolves the UI dashboard view from a user's assigned roles.
 * If a user holds both `DEPARTMENT_HEAD` and `DEPARTMENT_STAFF`, `"HEAD"` wins.
 */
export function getDashboardRole(roles: readonly string[] = []): DashboardRole {
  return roles.includes("DEPARTMENT_HEAD") ? "HEAD" : "STAFF";
}
