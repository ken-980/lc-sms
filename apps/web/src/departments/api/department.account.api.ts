/**
 * @file department.account.api.ts
 * @description Account profile, raw-byte avatar upload, and signature management API integration (`/api/v1/account/*`).
 */
import { API_V1_PREFIX, ApiError, apiRequest, unwrapData } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";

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

export function getAccountAvatarUrl(userId: string): string {
  return `${API_V1_PREFIX}/account/avatar/${encodeURIComponent(userId)}`;
}

export function getActiveSignatureImageUrl(): string {
  return `${API_V1_PREFIX}/account/signature/image`;
}

export function getDocumentSignatureImageUrl(signatureId: string): string {
  return `${API_V1_PREFIX}/account/signatures/${encodeURIComponent(signatureId)}/image`;
}

function readString(val: unknown): string | null {
  if (typeof val === "string") return val;
  if (val && typeof val === "object") {
    const rec = val as Record<string, unknown>;
    const candidate = rec.name ?? rec.fullName ?? rec.code ?? rec.id;
    return typeof candidate === "string" ? candidate : null;
  }
  return null;
}

/**
 * Reads `/api/v1/account/me` including `capabilities: { canSign, hasSignatureImage }` and `profileImageUrl`.
 */
export async function fetchDepartmentAccountMe(): Promise<DepartmentAccountMe> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: `${API_V1_PREFIX}/account/me`,
    method: "GET",
  });

  const userRec =
    raw.user && typeof raw.user === "object"
      ? (raw.user as Record<string, unknown>)
      : raw;
  const secRec =
    raw.security && typeof raw.security === "object"
      ? (raw.security as Record<string, unknown>)
      : {};
  const capRec =
    raw.capabilities && typeof raw.capabilities === "object"
      ? (raw.capabilities as Record<string, unknown>)
      : userRec.capabilities && typeof userRec.capabilities === "object"
        ? (userRec.capabilities as Record<string, unknown>)
        : {};

  const roles = Array.isArray(userRec.roles)
    ? userRec.roles.map((r) => readString(r) ?? String(r)).filter(Boolean)
    : [];

  const isPrivilegedAdmin = roles.some((r) => PRIVILEGED_ADMIN_ROLES.has(r));
  const userId = String(userRec.id ?? "");

  const hasAvatar =
    userRec.hasAvatar === true ||
    raw.hasAvatar === true ||
    Boolean(
      typeof userRec.profileImageUrl === "string" &&
      userRec.profileImageUrl.trim(),
    );

  const profileImageUrl =
    typeof userRec.profileImageUrl === "string" &&
    userRec.profileImageUrl.trim()
      ? userRec.profileImageUrl.trim()
      : hasAvatar && userId
        ? getAccountAvatarUrl(userId)
        : null;

  return {
    user: {
      id: userId,
      username: String(userRec.username ?? ""),
      fullName: String(
        userRec.fullName ??
          userRec.fullname ??
          userRec.name ??
          userRec.username ??
          "",
      ),
      email: String(userRec.email ?? ""),
      phone: typeof userRec.phone === "string" ? userRec.phone : null,
      staffId: typeof userRec.staffId === "string" ? userRec.staffId : null,
      rank: readString(userRec.rank),
      profileImageUrl,
      roles,
      departmentName:
        readString(userRec.departmentName) ?? readString(userRec.department),
      stationName:
        readString(userRec.stationName) ?? readString(userRec.station),
    },
    security: {
      mfaEnabled: Boolean(secRec.mfaEnabled ?? userRec.mfaEnabled ?? false),
      recoveryCodesRemaining:
        typeof secRec.recoveryCodesRemaining === "number"
          ? secRec.recoveryCodesRemaining
          : 0,
      passwordChangedAt:
        typeof secRec.passwordChangedAt === "string"
          ? secRec.passwordChangedAt
          : null,
      canDisableMfa: Boolean(secRec.canDisableMfa ?? false),
    },
    capabilities: {
      // Business rule: never expose signing setup for SUPER_ADMIN or SYSTEM_ADMIN.
      canSign: isPrivilegedAdmin ? false : Boolean(capRec.canSign ?? false),
      hasSignatureImage: Boolean(capRec.hasSignatureImage ?? false),
    },
  };
}

/**
 * Updates editable profile fields (`fullName`, `phone`, `email`). Email changes trigger re-auth.
 */
export async function updateDepartmentProfile(payload: {
  fullName?: string;
  phone?: string;
  email?: string;
}): Promise<Partial<DepartmentAccountProfile>> {
  const res = await requestWithReauth<
    | { data?: Partial<DepartmentAccountProfile> }
    | Partial<DepartmentAccountProfile>
  >({
    url: `${API_V1_PREFIX}/account/profile`,
    method: "PATCH",
    data: payload,
  });
  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as Partial<DepartmentAccountProfile>);
}

/**
 * Uploads raw image bytes (`image/png`, `image/jpeg`, or `image/webp`, <= 1 MB) to `POST /api/v1/account/avatar`.
 */
export async function uploadDepartmentAvatar(
  file: File,
): Promise<{ profileImageUrl: string }> {
  const res = await requestWithReauth<
    { data?: { profileImageUrl: string } } | { profileImageUrl: string }
  >({
    url: `${API_V1_PREFIX}/account/avatar`,
    method: "POST",
    data: file,
    headers: {
      "Content-Type": file.type,
    },
  });

  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as { profileImageUrl: string });
}

/**
 * Removes the current user's avatar (`DELETE /api/v1/account/avatar`).
 */
export async function deleteDepartmentAvatar(): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/account/avatar`,
    method: "DELETE",
  });
}

/**
 * Fetches current signature status and metadata (`GET /api/v1/account/signature`).
 */
export async function fetchAccountSignature(): Promise<AccountSignatureStatus> {
  const raw = await unwrapData<AccountSignatureStatus>({
    url: `${API_V1_PREFIX}/account/signature`,
    method: "GET",
  });
  return {
    hasSignature: Boolean(raw?.hasSignature),
    current: raw?.current ?? null,
  };
}

/**
 * Sends raw PNG/JPEG bytes (<= 5 MB) to `POST /api/v1/account/signature/preview` and returns `{ previewDataUrl }`.
 */
export async function previewAccountSignature(
  file: File,
): Promise<{ previewDataUrl: string }> {
  const res = await apiRequest<
    { data?: { previewDataUrl: string } } | { previewDataUrl: string }
  >({
    url: `${API_V1_PREFIX}/account/signature/preview`,
    method: "POST",
    data: file,
    headers: {
      "Content-Type": file.type,
    },
  });

  const payload =
    res && typeof res === "object" && "data" in res && res.data
      ? res.data
      : (res as { previewDataUrl: string });

  if (!payload?.previewDataUrl) {
    throw new ApiError(500, "Signature preview could not be generated.");
  }
  return payload;
}

/**
 * Saves raw PNG/JPEG signature bytes (`POST /api/v1/account/signature`). Requires recent re-authentication.
 */
export async function saveAccountSignature(
  file: File,
): Promise<AccountSignatureStatus> {
  const res = await requestWithReauth<
    { data?: AccountSignatureStatus } | AccountSignatureStatus
  >({
    url: `${API_V1_PREFIX}/account/signature`,
    method: "POST",
    data: file,
    headers: {
      "Content-Type": file.type,
    },
  });

  const payload =
    res && typeof res === "object" && "data" in res && res.data
      ? res.data
      : (res as AccountSignatureStatus);

  return {
    hasSignature: Boolean(payload?.hasSignature ?? true),
    current: payload?.current ?? null,
  };
}

/**
 * Deletes the user's active signature (`DELETE /api/v1/account/signature`). Requires recent re-authentication.
 */
export async function deleteAccountSignature(): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/account/signature`,
    method: "DELETE",
  });
}

export async function changeDepartmentAccountPassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/account/password/change`,
    method: "POST",
    data: payload,
  });
}

export async function startDepartmentMfaReenrol(): Promise<DepartmentMfaReenrolStart> {
  const res = await requestWithReauth<
    { data?: DepartmentMfaReenrolStart } | DepartmentMfaReenrolStart
  >({
    url: `${API_V1_PREFIX}/account/mfa/reenrol/start`,
    method: "POST",
  });
  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as DepartmentMfaReenrolStart);
}

export async function verifyDepartmentMfaReenrol(
  code: string,
): Promise<{ recoveryCodes?: string[] }> {
  const res = await requestWithReauth<
    { data?: { recoveryCodes?: string[] } } | { recoveryCodes?: string[] }
  >({
    url: `${API_V1_PREFIX}/account/mfa/enrol/verify`,
    method: "POST",
    data: { code },
  });
  return res && typeof res === "object" && "data" in res && res.data
    ? res.data
    : (res as { recoveryCodes?: string[] });
}

export async function regenerateDepartmentRecoveryCodes(): Promise<{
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

export async function fetchDepartmentSessions(): Promise<
  DepartmentSessionItem[]
> {
  const raw = await unwrapData<
    | DepartmentSessionItem[]
    | { sessions?: DepartmentSessionItem[]; items?: DepartmentSessionItem[] }
  >({
    url: `${API_V1_PREFIX}/account/sessions`,
    method: "GET",
  });
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    if (Array.isArray(raw.sessions)) return raw.sessions;
    if (Array.isArray(raw.items)) return raw.items;
  }
  return [];
}

export async function revokeDepartmentSession(
  sessionRef: string,
): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/account/sessions/${encodeURIComponent(sessionRef)}`,
    method: "DELETE",
  });
}

export async function revokeAllOtherDepartmentSessions(): Promise<{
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

export async function fetchDepartmentSecurityActivity(): Promise<
  DepartmentSecurityActivity[]
> {
  const raw = await unwrapData<
    | DepartmentSecurityActivity[]
    | {
        events?: DepartmentSecurityActivity[];
        items?: DepartmentSecurityActivity[];
      }
  >({
    url: `${API_V1_PREFIX}/account/security-activity`,
    method: "GET",
  });
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    if (Array.isArray(raw.events)) return raw.events;
    if (Array.isArray(raw.items)) return raw.items;
  }
  return [];
}
