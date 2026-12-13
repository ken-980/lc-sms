/**
 * @file setup.types.ts
 * @description Types for department first-login setup steps (`CHANGE_PASSWORD`, `ENROL_MFA`, `VIEW_RECOVERY_CODES`).
 */

export type DepartmentSetupStepCode =
  | "CHANGE_PASSWORD"
  | "ENROL_MFA"
  | "VIEW_RECOVERY_CODES"
  | string;

export interface DepartmentSetupSessionState {
  authenticated: boolean;
  user?: {
    id: string;
    username: string;
    fullName: string;
    email?: string | null;
    roles: string[];
    departmentId?: string | null;
    departmentName?: string | null;
  } | null;
  pendingSteps: DepartmentSetupStepCode[];
  completedSteps?: DepartmentSetupStepCode[];
}

export interface DepartmentMfaEnrolStartResult {
  otpauthUri: string;
  manualKey: string;
  issuer?: string;
  accountName?: string;
}

export interface DepartmentMfaEnrolVerifyResult {
  verified: boolean;
  recoveryCodes?: string[];
  pendingSteps?: DepartmentSetupStepCode[];
}
