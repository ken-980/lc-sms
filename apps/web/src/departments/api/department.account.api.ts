/**
 * @file department.account.api.ts
 * @description API calls for `/api/v1/account/*` used by the Department Portal profile page.
 */
import { API_V1_PREFIX, unwrapData } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";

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

export interface DepartmentAccountMe {
  user: DepartmentAccountProfile;
  security: DepartmentAccountSecurity;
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
 * Fetches the authenticated department user's profile and security block from `/api/v1/account/me`.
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

  const roles = Array.isArray(userRec.roles)
    ? userRec.roles.map((r) => readString(r) ?? String(r)).filter(Boolean)
    : [];

  return {
    user: {
      id: String(userRec.id ?? ""),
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
      profileImageUrl:
        typeof userRec.profileImageUrl === "string"
          ? userRec.profileImageUrl
          : null,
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
 * Uploads a profile avatar (PNG/JPEG/WebP <= 1 MB).
 */
export async function uploadDepartmentAvatar(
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
 * Removes the current user's profile avatar.
 */
export async function deleteDepartmentAvatar(): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/account/avatar`,
    method: "DELETE",
  });
}

/**
 * Changes the user's password via `/api/v1/account/password/change`.
 */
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

/**
 * Starts TOTP authenticator replacement (`POST /api/v1/account/mfa/reenrol/start`).
 */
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

/**
 * Verifies the new authenticator device code (`POST /api/v1/account/mfa/enrol/verify`).
 */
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

/**
 * Regenerates single-use recovery codes (`POST /api/v1/account/mfa/recovery-codes/regenerate`).
 */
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

/**
 * Lists active sessions (`GET /api/v1/account/sessions`).
 */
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

/**
 * Revokes one active session by `sessionRef`.
 */
export async function revokeDepartmentSession(
  sessionRef: string,
): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/account/sessions/${encodeURIComponent(sessionRef)}`,
    method: "DELETE",
  });
}

/**
 * Revokes all other active sessions.
 */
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

/**
 * Lists recent security events (`GET /api/v1/account/security-activity`).
 */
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
