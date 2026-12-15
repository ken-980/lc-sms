/**
 * @file department.setup.api.ts
 * @description API helpers for department session inspection, password rotation, MFA enrolment, and recovery codes.
 */
import { API_V1_PREFIX, apiRequest } from "@/lib/api";
import type {
  DepartmentMfaEnrolStartResult,
  DepartmentMfaEnrolVerifyResult,
  DepartmentSetupSessionState,
  DepartmentSetupStepCode,
} from "../types/setup.types";

export interface AccountCapabilities {
  canSign: boolean;
  hasSignatureImage: boolean;
}

export interface DepartmentAccountProfile {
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

export interface DepartmentAccountSecurity {
  mfaEnabled: boolean;
  recoveryCodesRemaining: number;
  passwordChangedAt?: string | null;
  canDisableMfa: boolean;
}

export interface SignatureMetadata {
  id: string;
  uploadedAt: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface AccountSignatureStatus {
  hasSignature: boolean;
  current: SignatureMetadata | null;
}

export interface DepartmentAccountMe {
  user: DepartmentAccountProfile;
  security: DepartmentAccountSecurity;
  capabilities: AccountCapabilities;
}

export interface DepartmentSessionItem {
  sessionRef: string;
  createdAt: string;
  lastActiveAt: string;
  ipAddress: string;
  device: string;
  current: boolean;
}

export interface DepartmentSecurityActivity {
  id: string;
  action: string;
  description?: string;
  ipAddress?: string | null;
  createdAt: string;
}

export interface DepartmentMfaReenrolStart {
  otpauthUri: string;
  manualKey: string;
}

const PRIVILEGED_ADMIN_ROLES = new Set(["SUPER_ADMIN", "SYSTEM_ADMIN"]);

function extractSteps(
  source: Record<string, unknown>,
): DepartmentSetupStepCode[] {
  const raw = source.pendingSteps ?? source.requiredSteps;
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => String(item)).filter(Boolean);
}

/**
 * Inspects current department session state and any remaining setup steps.
 */
export async function fetchDepartmentSetupSession(): Promise<DepartmentSetupSessionState> {
  try {
    const res = await apiRequest<Record<string, unknown>>({
      url: `${API_V1_PREFIX}/department/auth/session`,
      method: "GET",
      withCredentials: true,
    });

    const dataObj =
      res && typeof res.data === "object" && res.data !== null
        ? (res.data as Record<string, unknown>)
        : res;

    if (!dataObj || typeof dataObj !== "object") {
      return { authenticated: false, user: null, pendingSteps: [] };
    }

    const nestedUser =
      "user" in dataObj && dataObj.user && typeof dataObj.user === "object"
        ? (dataObj.user as DepartmentSetupSessionState["user"])
        : "id" in dataObj && dataObj.id
          ? (dataObj as unknown as DepartmentSetupSessionState["user"])
          : null;

    const pendingSteps = extractSteps(dataObj);

    return {
      authenticated: Boolean(nestedUser || pendingSteps.length > 0),
      user: nestedUser,
      pendingSteps,
    };
  } catch {
    return { authenticated: false, user: null, pendingSteps: [] };
  }
}

/**
 * Completes the `CHANGE_PASSWORD` setup step and returns updated pending steps if provided.
 */
export async function submitDepartmentSetupPassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ pendingSteps?: DepartmentSetupStepCode[] }> {
  const res = await apiRequest<Record<string, unknown>>({
    url: `${API_V1_PREFIX}/department/auth/setup/change-password`,
    method: "POST",
    data: payload,
    withCredentials: true,
  });
  const body =
    res && typeof res.data === "object" && res.data !== null
      ? (res.data as Record<string, unknown>)
      : res;
  const steps = body ? extractSteps(body) : undefined;
  return { pendingSteps: steps && steps.length > 0 ? steps : undefined };
}

/**
 * Starts TOTP enrolment (`ENROL_MFA`) for the department user.
 */
export async function startDepartmentMfaEnrolment(): Promise<DepartmentMfaEnrolStartResult> {
  const res = await apiRequest<Record<string, unknown>>({
    url: `${API_V1_PREFIX}/department/auth/setup/mfa/start`,
    method: "POST",
    withCredentials: true,
  });
  const body =
    res && typeof res.data === "object" && res.data !== null
      ? (res.data as Record<string, unknown>)
      : res;

  const otpauthUri = String(body.otpauthUri ?? body.uri ?? body.qrUri ?? "");
  const secret = String(
    body.manualKey ?? body.secret ?? body.base32Secret ?? "",
  );

  return {
    otpauthUri,
    manualKey: secret,
    issuer: typeof body.issuer === "string" ? body.issuer : undefined,
    accountName:
      typeof body.accountName === "string" ? body.accountName : undefined,
  };
}

/**
 * Verifies a 6-digit TOTP code to complete `ENROL_MFA` and returns one-time recovery codes.
 */
export async function verifyDepartmentMfaEnrolment(
  code: string,
): Promise<DepartmentMfaEnrolVerifyResult> {
  const res = await apiRequest<Record<string, unknown>>({
    url: `${API_V1_PREFIX}/department/auth/setup/mfa/verify`,
    method: "POST",
    data: { code },
    withCredentials: true,
  });
  const body =
    res && typeof res.data === "object" && res.data !== null
      ? (res.data as Record<string, unknown>)
      : res;

  const codes = Array.isArray(body.recoveryCodes)
    ? body.recoveryCodes.map(String)
    : Array.isArray(body.codes)
      ? body.codes.map(String)
      : undefined;

  return {
    verified: true,
    recoveryCodes: codes,
    pendingSteps: extractSteps(body),
  };
}

/**
 * Acknowledges `VIEW_RECOVERY_CODES` and finalizes full department session setup.
 */
export async function completeDepartmentSetup(): Promise<void> {
  await apiRequest({
    url: `${API_V1_PREFIX}/department/auth/setup/complete`,
    method: "POST",
    withCredentials: true,
  });
}
