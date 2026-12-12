/**
 * @file account.api.ts
 * @description API calls for `/api/v1/account/*` endpoints.
 */
import { API_V1_PREFIX, apiRequest, unwrapData } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import type {
  AccountMeData,
  AccountProfile,
  AccountSecurityInfo,
  AccountSessionItem,
  SecurityActivityItem,
} from "../types/account.types";
import type { EnrolStartResult, EnrolVerifyResult } from "../types/setup.types";

/**
 * Fetches fresh user profile and security metadata from `/api/v1/account/me`.
 */
export async function fetchAccountMe(): Promise<AccountMeData> {
  const raw = await unwrapData<
    AccountMeData | (AccountProfile & { security?: AccountSecurityInfo })
  >({
    url: `${API_V1_PREFIX}/account/me`,
    method: "GET",
  });

  if ("user" in raw && raw.user) {
    return raw;
  }

  const flat = raw as AccountProfile & { security?: AccountSecurityInfo };
  return {
    user: flat,
    security: flat.security ?? {
      mfaEnabled: true,
      recoveryCodesRemaining: 0,
      canDisableMfa: false,
    },
  };
}

/**
 * Updates profile fields. Email updates require recent re-authentication.
 */
export async function updateAccountProfile(payload: {
  fullName?: string;
  phone?: string;
  email?: string;
}): Promise<AccountProfile> {
  const res = await requestWithReauth<
    { data?: AccountProfile } | AccountProfile
  >({
    url: `${API_V1_PREFIX}/account/profile`,
    method: "PATCH",
    data: payload,
  });
  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as AccountProfile);
}

/**
 * Uploads a new avatar image (PNG/JPEG/WebP <= 1 MB).
 */
export async function uploadAccountAvatar(
  file: File,
): Promise<{ profileImageUrl: string }> {
  const formData = new FormData();
  formData.append("avatar", file);

  const res = await requestWithReauth<
    { data?: { profileImageUrl: string } } | { profileImageUrl: string }
  >({
    url: `${API_V1_PREFIX}/account/avatar`,
    method: "POST",
    data: formData,
    headers: { "Content-Type": "multipart/form-data" },
  });

  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as { profileImageUrl: string });
}

/**
 * Removes the current user's avatar.
 */
export async function deleteAccountAvatar(): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/account/avatar`,
    method: "DELETE",
  });
}

/**
 * Lists active sessions for the current user.
 */
export async function fetchAccountSessions(): Promise<AccountSessionItem[]> {
  return unwrapData<AccountSessionItem[]>({
    url: `${API_V1_PREFIX}/account/sessions`,
    method: "GET",
  });
}

/**
 * Revokes a single session by `sessionRef`.
 */
export async function revokeAccountSession(sessionRef: string): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/account/sessions/${encodeURIComponent(sessionRef)}`,
    method: "DELETE",
  });
}

/**
 * Revokes all other active sessions except the current device.
 */
export async function revokeAllOtherSessions(): Promise<{
  revokedCount: number;
}> {
  const res = await requestWithReauth<
    { data?: { revokedCount: number } } | { revokedCount: number }
  >({
    url: `${API_V1_PREFIX}/account/sessions`,
    method: "DELETE",
  });
  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as { revokedCount: number });
}

/**
 * Fetches recent security activity entries for the current account.
 */
export async function fetchSecurityActivity(): Promise<SecurityActivityItem[]> {
  return unwrapData<SecurityActivityItem[]>({
    url: `${API_V1_PREFIX}/account/security-activity`,
    method: "GET",
  });
}

/**
 * Starts TOTP device replacement (requires recent re-authentication).
 */
export async function startMfaReenrol(): Promise<EnrolStartResult> {
  const res = await requestWithReauth<
    { data?: EnrolStartResult } | EnrolStartResult
  >({
    url: `${API_V1_PREFIX}/account/mfa/reenrol/start`,
    method: "POST",
  });
  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as EnrolStartResult);
}

/**
 * Completes TOTP device replacement verification.
 */
export async function verifyMfaReenrol(
  code: string,
): Promise<EnrolVerifyResult> {
  const res = await requestWithReauth<
    { data?: EnrolVerifyResult } | EnrolVerifyResult
  >({
    url: `${API_V1_PREFIX}/account/mfa/enrol/verify`,
    method: "POST",
    data: { code },
  });
  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as EnrolVerifyResult);
}

/**
 * Regenerates recovery codes (requires recent re-authentication).
 */
export async function regenerateRecoveryCodes(): Promise<{
  recoveryCodes: string[];
}> {
  const res = await requestWithReauth<
    { data?: { recoveryCodes: string[] } } | { recoveryCodes: string[] }
  >({
    url: `${API_V1_PREFIX}/account/mfa/recovery-codes/regenerate`,
    method: "POST",
  });
  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as { recoveryCodes: string[] });
}

/**
 * Helper to fetch non-reauth endpoint safely when needed.
 */
export { apiRequest };
