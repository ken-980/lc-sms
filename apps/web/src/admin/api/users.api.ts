/**
 * @file users.api.ts
 * @description API calls for `/api/v1/admin/users/*` with safe DTO normalization.
 */
import { API_V1_PREFIX, unwrapData, unwrapPaginated } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import type {
  AdminUserDetail,
  AdminUserListItem,
  ProvisionedCredentials,
  RoleOption,
  UserAccountStatus,
  UsersListMeta,
} from "../types/users.types";

// import {
//   normalizeRoleCode,
//   normalizeRoleCodes,
// } from "../helpers/roleCodes";

import { normalizeRoleCode, normalizeRoleCodes } from "../helpers/roleCode";

export { normalizeRoleCode, normalizeRoleCodes };

interface NamedRef {
  id?: string;
  code?: string;
  name?: string;
  label?: string;
  fullName?: string;
  username?: string;
}

function readLabel(val: unknown): string | null {
  if (typeof val === "string") return val;
  if (val && typeof val === "object") {
    const ref = val as NamedRef;
    return (
      ref.name ??
      ref.label ??
      ref.fullName ??
      ref.code ??
      ref.username ??
      ref.id ??
      null
    );
  }
  return null;
}

function readId(val: unknown): string | null {
  if (typeof val === "string") return val;
  if (
    val &&
    typeof val === "object" &&
    "id" in val &&
    typeof (val as NamedRef).id === "string"
  ) {
    return (val as NamedRef).id ?? null;
  }
  return null;
}
function normalizeRoles(rawRoles: unknown): string[] {
  if (!Array.isArray(rawRoles)) return [];
  const extracted = rawRoles
    .map((r) => {
      if (typeof r === "string") return r;
      if (r && typeof r === "object") {
        const ref = r as NamedRef;
        return ref.code ?? ref.name ?? ref.label ?? null;
      }
      return null;
    })
    .filter((r): r is string => Boolean(r));
  return normalizeRoleCodes(extracted);
}

function normalizeStatus(rawStatus: unknown): UserAccountStatus {
  const s = typeof rawStatus === "string" ? rawStatus.toUpperCase() : "";
  if (
    s === "ACTIVE" ||
    s === "SUSPENDED" ||
    s === "LOCKED" ||
    s === "PENDING"
  ) {
    return s;
  }
  return "ACTIVE";
}

function normalizeUserListItem(
  raw: Record<string, unknown>,
): AdminUserListItem {
  return {
    id: String(raw.id ?? ""),
    username: String(raw.username ?? ""),
    fullName: String(raw.fullName ?? raw.name ?? raw.username ?? ""),
    email: String(raw.email ?? ""),
    phone: typeof raw.phone === "string" ? raw.phone : null,
    staffId: typeof raw.staffId === "string" ? raw.staffId : null,
    rank: readLabel(raw.rank),
    profileImageUrl:
      typeof raw.profileImageUrl === "string" ? raw.profileImageUrl : null,
    roles: normalizeRoles(raw.roles),
    departmentId: readId(raw.departmentId) ?? readId(raw.department),
    departmentName: readLabel(raw.departmentName) ?? readLabel(raw.department),
    stationId: readId(raw.stationId) ?? readId(raw.station),
    stationName: readLabel(raw.stationName) ?? readLabel(raw.station),
    status: normalizeStatus(raw.status),
    mfaEnabled: Boolean(raw.mfaEnabled),
    lastLoginAt: readLabel(raw.lastLoginAt),
  };
}

/**
 * Fetches paginated/filtered users from `/api/v1/admin/users`.
 */
export async function fetchAdminUsers(params: {
  search?: string;
  role?: string;
  status?: string;
  departmentId?: string;
  page?: number;
  limit?: number;
}): Promise<{
  users: AdminUserListItem[];
  meta?: UsersListMeta;
  roleOptions?: RoleOption[];
}> {
  const res = await unwrapPaginated<
    | Record<string, unknown>[]
    | {
        items?: Record<string, unknown>[];
        users?: Record<string, unknown>[];
        roleOptions?: RoleOption[];
      },
    UsersListMeta & { roleOptions?: RoleOption[] }
  >({
    url: `${API_V1_PREFIX}/admin/users`,
    method: "GET",
    params,
  });

  const rawList = Array.isArray(res.data)
    ? res.data
    : Array.isArray(res.data?.items)
      ? res.data.items
      : Array.isArray(res.data?.users)
        ? res.data.users
        : [];

  const users = rawList
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object"),
    )
    .map(normalizeUserListItem);

  const rawRoleOptions =
    !Array.isArray(res.data) && Array.isArray(res.data?.roleOptions)
      ? res.data.roleOptions
      : Array.isArray(res.meta?.roleOptions)
        ? res.meta.roleOptions
        : undefined;

  const roleOptions: RoleOption[] | undefined = rawRoleOptions?.map((r) => ({
    code: String(r.code ?? ""),
    label: String(r.label ?? r.code ?? ""),
    scope: r.scope,
  }));

  return {
    users,
    meta: res.meta,
    roleOptions,
  };
}

function extractUserRecord(
  raw: Record<string, unknown>,
): Record<string, unknown> {
  if (raw.user && typeof raw.user === "object") {
    return raw.user as Record<string, unknown>;
  }
  if (raw.data && typeof raw.data === "object") {
    const inner = raw.data as Record<string, unknown>;
    if (inner.user && typeof inner.user === "object") {
      return inner.user as Record<string, unknown>;
    }
    return inner;
  }
  return raw;
}

function extractRolesFromRecord(rec: Record<string, unknown>): string[] {
  const candidates = [
    rec.roles,
    rec.roleCodes,
    rec.role,
    rec.activeRole,
    rec.assignments,
  ];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length > 0) {
      const parsed = normalizeRoles(candidate);
      if (parsed.length > 0) return parsed;
    }
    if (typeof candidate === "string" && candidate.trim()) {
      return [candidate.trim()];
    }
    if (candidate && typeof candidate === "object") {
      const label = readLabel(candidate);
      if (label) return [label];
    }
  }
  return [];
}

/**
 * Fetches full user detail, role history, and MFA/lockout status.
 */
export async function fetchAdminUserDetail(
  userId: string,
): Promise<AdminUserDetail> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}`,
    method: "GET",
  });

  const rec = extractUserRecord(raw);
  const base = normalizeUserListItem(rec);
  const roles =
    base.roles.length > 0 ? base.roles : extractRolesFromRecord(rec);

  const roleHistoryRaw = Array.isArray(rec.roleHistory)
    ? rec.roleHistory
    : Array.isArray(raw.roleHistory)
      ? raw.roleHistory
      : [];

  return {
    ...base,
    roles,
    fullName: readLabel(rec.fullName) ?? readLabel(rec.name) ?? base.username,
    email: readLabel(rec.email) ?? "",
    phone: readLabel(rec.phone),
    staffId: readLabel(rec.staffId),
    rank: readLabel(rec.rank),
    departmentName: readLabel(rec.departmentName) ?? readLabel(rec.department),
    stationName: readLabel(rec.stationName) ?? readLabel(rec.station),
    mfaEnabled: Boolean(
      rec.mfaEnabled ?? rec.totpEnabled ?? rec.hasMfa ?? base.mfaEnabled,
    ),
    lockedUntil: readLabel(rec.lockedUntil),
    failedLoginAttempts:
      typeof rec.failedLoginAttempts === "number" ? rec.failedLoginAttempts : 0,
    activeSessionCount:
      typeof rec.activeSessionCount === "number" ? rec.activeSessionCount : 0,
    allowedActions: Array.isArray(rec.allowedActions)
      ? rec.allowedActions.map((a) => String(a))
      : undefined,
    roleHistory: roleHistoryRaw.map((entry, idx) => {
      const e = (entry && typeof entry === "object" ? entry : {}) as Record<
        string,
        unknown
      >;
      return {
        id: String(e.id ?? idx),
        role: readLabel(e.role ?? e.roleCode) ?? "",
        assignedAt: readLabel(e.assignedAt ?? e.createdAt) ?? "",
        revokedAt: readLabel(e.revokedAt ?? e.endedAt),
        assignedBy: readLabel(e.assignedBy),
      };
    }),
  };
}

/**
 * Provisions a new user account and returns one-time credentials.
 */
export interface CreateAdminUserPayload {
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  rank: string | null;
  roleCodes: string[];
  staffId: string | null;
  departmentId: string | null;
  stationId: string | null;
  temporaryPassword: string;
}

/**
 * Provisions a new user account via `POST /api/v1/admin/users` using `roleCodes` and `temporaryPassword`.
 */
export async function createAdminUser(
  payload: CreateAdminUserPayload,
): Promise<{
  user: AdminUserDetail;
  credentials: ProvisionedCredentials;
}> {
  const cleanRoleCodes = Array.from(payload.roleCodes, (code) => String(code));

  const requestBody: CreateAdminUserPayload = {
    username: payload.username,
    fullName: payload.fullName,
    email: payload.email,
    phone: payload.phone,
    rank: payload.rank,
    roleCodes: cleanRoleCodes,
    staffId: payload.staffId,
    departmentId: payload.departmentId,
    stationId: payload.stationId,
    temporaryPassword: payload.temporaryPassword,
  };

  const res = await requestWithReauth<
    | {
        data?: {
          user?: Record<string, unknown>;
          credentials?: Partial<ProvisionedCredentials>;
          temporaryPassword?: string;
        };
        user?: Record<string, unknown>;
        credentials?: Partial<ProvisionedCredentials>;
        temporaryPassword?: string;
      }
    | Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/admin/users`,
    method: "POST",
    data: requestBody,
  });

  const envelope =
    res &&
    typeof res === "object" &&
    "data" in res &&
    res.data &&
    typeof res.data === "object"
      ? (res.data as Record<string, unknown>)
      : (res as Record<string, unknown>);

  const rawUser =
    envelope.user && typeof envelope.user === "object"
      ? (envelope.user as Record<string, unknown>)
      : envelope;

  const user = normalizeUserListItem(rawUser) as AdminUserDetail;
  const rawCreds =
    envelope.credentials && typeof envelope.credentials === "object"
      ? (envelope.credentials as Partial<ProvisionedCredentials>)
      : {};

  const temporaryPassword =
    typeof rawCreds.temporaryPassword === "string" && rawCreds.temporaryPassword
      ? rawCreds.temporaryPassword
      : typeof envelope.temporaryPassword === "string" &&
          envelope.temporaryPassword
        ? envelope.temporaryPassword
        : payload.temporaryPassword;

  return {
    user,
    credentials: {
      fullName: rawCreds.fullName ?? user.fullName ?? payload.fullName,
      username: rawCreds.username ?? user.username ?? payload.username,
      email: rawCreds.email ?? user.email ?? payload.email,
      roleCodes:
        Array.isArray(rawCreds.roleCodes) && rawCreds.roleCodes.length > 0
          ? rawCreds.roleCodes.map(String)
          : user.roles.length > 0
            ? user.roles
            : cleanRoleCodes,
      temporaryPassword,
    },
  };
}

/**
 * Updates user profile or department/station assignment.
 */
export async function updateAdminUser(
  userId: string,
  payload: {
    fullName?: string;
    email?: string;
    phone?: string;
    staffId?: string;
    rank?: string;
    departmentId?: string | null;
    stationId?: string | null;
  },
): Promise<AdminUserDetail> {
  const res = await requestWithReauth<
    { data?: Record<string, unknown> } | Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}`,
    method: "PATCH",
    data: payload,
  });
  const record =
    res &&
    typeof res === "object" &&
    "data" in res &&
    res.data &&
    typeof res.data === "object"
      ? (res.data as Record<string, unknown>)
      : (res as Record<string, unknown>);
  return normalizeUserListItem(record) as AdminUserDetail;
}

export async function replaceAdminUserRoles(
  userId: string,
  payload: {
    roles: string[];
    departmentId?: string | null;
    stationId?: string | null;
    reason?: string;
  },
): Promise<void> {
  console.log("[roles-submit] calling replaceAdminUserRoles", {
    userId,
    payload,
  });
  await requestWithReauth({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}/roles`,
    method: "PUT",
    data: payload,
  });
  console.log("[roles-submit] resolved", { userId });
}

export async function updateAdminUserStatus(
  userId: string,
  payload: { status: "ACTIVE" | "SUSPENDED"; reason?: string },
): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}/status`,
    method: "PATCH",
    data: payload,
  });
}

export interface ResetAdminUserPasswordPayload {
  temporaryPassword: string;
  reason?: string;
}

export async function resetAdminUserPassword(
  userId: string,
  payload: ResetAdminUserPasswordPayload,
): Promise<{
  temporaryPassword?: string;
  credentials?: ProvisionedCredentials;
}> {
  const trimmedPassword = payload.temporaryPassword.trim();
  const trimmedReason = payload.reason?.trim();

  const requestBody: ResetAdminUserPasswordPayload = {
    temporaryPassword: trimmedPassword,
    ...(trimmedReason ? { reason: trimmedReason } : {}),
  };

  const res = await requestWithReauth<
    | {
        data: {
          temporaryPassword?: string;
          credentials?: ProvisionedCredentials;
        };
      }
    | { temporaryPassword?: string; credentials?: ProvisionedCredentials }
  >({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}/password-reset`,
    method: "POST",
    data: requestBody,
  });

  return res && typeof res === "object" && "data" in res ? res.data : res;
}

export async function unlockAdminUser(userId: string): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}/unlock`,
    method: "POST",
  });
}

export async function resetAdminUserMfa(
  userId: string,
  payload?: { reason?: string },
): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}/mfa-reset`,
    method: "POST",
    data: payload ?? {},
  });
}

export async function revokeAllTargetUserSessions(
  userId: string,
): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}/sessions/revoke`,
    method: "POST",
  });
}
