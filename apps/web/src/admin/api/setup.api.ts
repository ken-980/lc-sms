/**
 * @file setup.api.ts
 * @description API calls for first-login setup steps and session inspection.
 */
import { API_V1_PREFIX, apiRequest, unwrapData } from "@/lib/api";
import type {
  AdminSessionResponseData,
  ChangePasswordResult,
  EnrolStartResult,
  EnrolVerifyResult,
  VerifyLoginMfaResult,
} from "../types/setup.types";

/**
 * Reads the current admin session and pending setup steps.
 */
export async function fetchAdminSession(): Promise<AdminSessionResponseData> {
  return unwrapData<AdminSessionResponseData>({
    url: "/admin/auth/session",
    method: "GET",
  });
}

/**
 * Logs out the current session.
 */
export async function logoutAdminSession(): Promise<void> {
  await apiRequest({
    url: "/api/admin/auth/logout",
    method: "POST",
  });
}

/**
 * Verifies login MFA using either a 6-digit TOTP code or a single-use recovery code.
 */
export async function verifyLoginMfa(
  payload: { code: string } | { recoveryCode: string },
): Promise<VerifyLoginMfaResult> {
  return unwrapData<VerifyLoginMfaResult>({
    url: `${API_V1_PREFIX}/account/mfa/verify-login`,
    method: "POST",
    data: payload,
  });
}

/**
 * Changes the user's password (including first-login temporary password change).
 */
export async function changeAccountPassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<ChangePasswordResult> {
  return unwrapData<ChangePasswordResult>({
    url: `${API_V1_PREFIX}/account/password/change`,
    method: "POST",
    data: payload,
  });
}

/**
 * Starts TOTP MFA enrolment and returns otpauthUri and manualKey.
 */
export async function startMfaEnrolment(): Promise<EnrolStartResult> {
  return unwrapData<EnrolStartResult>({
    url: `${API_V1_PREFIX}/account/mfa/enrol/start`,
    method: "POST",
  });
}

/**
 * Verifies the initial TOTP code to complete enrolment and receive one-time recovery codes.
 */
export async function verifyMfaEnrolment(
  code: string,
): Promise<EnrolVerifyResult> {
  return unwrapData<EnrolVerifyResult>({
    url: `${API_V1_PREFIX}/account/mfa/enrol/verify`,
    method: "POST",
    data: { code },
  });
}
