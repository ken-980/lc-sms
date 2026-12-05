/**
 * @file Frontend authentication and role types for the Department portal.
 */

export const DEPARTMENT_ROLES = [
  "DEPARTMENT_HEAD",
  "DEPARTMENT_STAFF",
] as const;

export type DepartmentRoleCode = (typeof DEPARTMENT_ROLES)[number];

export interface DepartmentSessionUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  profileImageUrl?: string;
  roles: string[];
  departmentId?: string;
  departmentName?: string;
}

export interface DepartmentSessionLoaderData {
  user: DepartmentSessionUser;
  pendingSteps: string[];
}
