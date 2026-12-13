/**
 * @file users.types.ts
 * @description Types for the Admin User Management directory, creation, detail, and actions.
 */

export type UserAccountStatus = "ACTIVE" | "SUSPENDED" | "LOCKED" | "PENDING";

export interface RoleOption {
  code: string;
  label: string;
  scope?: "DEPARTMENT" | "STATION" | "ADMIN" | "GLOBAL";
}

export interface AdminUserListItem {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone?: string | null;
  staffId?: string | null;
  rank?: string | null;
  profileImageUrl?: string | null;
  roles: string[];
  departmentId?: string | null;
  departmentName?: string | null;
  stationId?: string | null;
  stationName?: string | null;
  status: UserAccountStatus;
  mfaEnabled: boolean;
  lastLoginAt?: string | null;
}

export interface RoleHistoryEntry {
  id: string;
  role: string;
  assignedAt: string;
  revokedAt?: string | null;
  assignedBy?: string | null;
}

export interface AdminUserDetail extends AdminUserListItem {
  lockedUntil?: string | null;
  failedLoginAttempts?: number;
  activeSessionCount?: number;
  roleHistory?: RoleHistoryEntry[];
  allowedActions?: string[];
}

export interface UsersListMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ProvisionedCredentials {
  fullName: string;
  username: string;
  email: string;
  roleCodes: string[];
  temporaryPassword: string;
}
