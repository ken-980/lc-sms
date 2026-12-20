/**
 * @file auth.types.stores.ts
 * @description Authentication, session, and first-login onboarding types for the Stores portal.
 */

export type StoresSetupStep = "CHANGE_PASSWORD" | "ENROL_MFA" | "VERIFY_MFA";

export type StoresRoleCode =
  | "SENIOR_STORE_KEEPER"
  | "STORE_KEEPER"
  | "STOCK_CONTROL_OFFICER"
  | "STOCK_CONTROL";

export interface StoresSessionUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  staffId?: string | null;
  rank?: string | null;
  stationId?: string | null;
  stationName?: string | null;
  profileImageUrl?: string | null;
  signatureImageUrl?: string | null;
  roles: string[];
  mfaEnabled?: boolean;
}

export interface StoresLoginResponse {
  user: StoresSessionUser;
  requiredSteps: StoresSetupStep[];
  pendingSteps?: StoresSetupStep[];
}

export interface StoresSessionResponse {
  user: StoresSessionUser | null;
  pendingSteps: StoresSetupStep[];
  requiredSteps?: StoresSetupStep[];
}

export interface StoresSessionLoaderData {
  user: StoresSessionUser;
  pendingSteps: StoresSetupStep[];
}

export interface StoresSetupLoaderData {
  user: StoresSessionUser;
  pendingSteps: StoresSetupStep[];
}
