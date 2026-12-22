/**
 * @file department.types.ts
 * @description Types for admin department creation, detail view, active members, and head assignment.
 */
export interface DepartmentMember {
  id: string;
  fullName: string;
  email?: string | null;
  rank?: string | null;
  status?: "ACTIVE" | "INACTIVE" | "SUSPENDED" | string;
  isActive?: boolean;
  departmentId?: string | null;
}

export interface DepartmentDetail {
  id: string;
  name: string;
  shortName?: string | null;
  code?: string | null;
  headUserId?: string | null;
  headName?: string | null;
  members?: DepartmentMember[];
}

export interface CreateDepartmentPayload {
  name: string;
  shortName?: string | null;
  code?: string | null;
}
