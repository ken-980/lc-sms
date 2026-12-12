/**
 * @file setup.types.ts
 * @description Types for first-login setup steps, session state, and MFA enrolment.
 */

export type SetupStepCode = "VERIFY_MFA" | "CHANGE_PASSWORD" | "ENROL_MFA";

export type UiSetupStepId =
  | "VERIFY_MFA"
  | "CHANGE_PASSWORD"
  | "ENROL_MFA"
  | "RECOVERY_CODES";

export interface AdminSessionUser {
  id: string;
  username: string;
  fullName?: string;
  name?: string;
  email?: string;
  phone?: string;
  staffId?: string;
  rank?: string;
  profileImageUrl?: string | null;
  roles: string[];
  mfaEnabled?: boolean;
  departmentId?: string | null;
  stationId?: string | null;
}

export interface AdminSessionResponseData {
  authenticated?: boolean;
  sessionState?: "LIMITED" | "FULL";
  pendingSteps?: SetupStepCode[];
  requiredSteps?: SetupStepCode[];
  user?: AdminSessionUser;
}

export interface VerifyLoginMfaResult {
  pendingSteps: SetupStepCode[];
  remainingRecoveryCodes?: number;
  warning?: string;
}

export interface ChangePasswordResult {
  pendingSteps: SetupStepCode[];
  passwordChangedAt?: string;
  recoveryCodesRemaining?: number;
}

export interface EnrolStartResult {
  otpauthUri: string;
  manualKey: string;
  expiresInSeconds?: number;
}

export interface EnrolVerifyResult {
  pendingSteps: SetupStepCode[];
  recoveryCodes: string[];
}
