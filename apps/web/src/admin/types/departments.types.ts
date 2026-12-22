/**
 * @file departments.types.ts
 * @description Types for Admin Department management, head assignment, and active staff membership.
 */

export interface DepartmentMember {
  id: string;
  username: string;
  fullName: string;
  email: string;
  staffId?: string | null;
  rank?: string | null;
  roles: string[];
  isHead?: boolean;
}

export interface DepartmentListItem {
  shortName: string;
  id: string;
  code: string;
  name: string;
  stationName?: string | null;
  stationId?: string | null;
  parentId?: string | null;
  parentName?: string | null;
  headUserId?: string | null;
  headName?: string | null;
  memberCount: number;
  isActive: boolean;
}

export interface DepartmentDetail extends DepartmentListItem {
  members: DepartmentMember[];
}
