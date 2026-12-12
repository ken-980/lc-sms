/**
 * @file account.types.ts
 * @description Types for the signed-in administrator's account profile, security, sessions, and activity.
 */

export interface AccountProfile {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone?: string | null;
  staffId?: string | null;
  rank?: string | null;
  profileImageUrl?: string | null;
  roles: string[];
  departmentName?: string | null;
  stationName?: string | null;
}

export interface AccountSecurityInfo {
  mfaEnabled: boolean;
  recoveryCodesRemaining: number;
  passwordChangedAt?: string | null;
  canDisableMfa: boolean;
}

export interface AccountMeData {
  user: AccountProfile;
  security: AccountSecurityInfo;
}

export interface AccountSessionItem {
  sessionRef: string;
  createdAt: string;
  lastActiveAt: string;
  ipAddress: string;
  device: string;
  current: boolean;
}

export interface SecurityActivityItem {
  id: string;
  action: string;
  description?: string;
  ipAddress?: string | null;
  createdAt: string;
  status?: string;
}
