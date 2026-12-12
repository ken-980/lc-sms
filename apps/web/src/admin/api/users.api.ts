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
  return rawRoles
    .map((r) => {
      if (typeof r === "string") return r;
      if (r && typeof r === "object") {
        const ref = r as NamedRef;
        return ref.code ?? ref.name ?? ref.label ?? null;
      }
      return null;
    })
    .filter((r): r is string => Boolean(r));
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

  const base = normalizeUserListItem(raw);
  const roleHistoryRaw = Array.isArray(raw.roleHistory) ? raw.roleHistory : [];

  return {
    ...base,
    lockedUntil: readLabel(raw.lockedUntil),
    failedLoginAttempts:
      typeof raw.failedLoginAttempts === "number" ? raw.failedLoginAttempts : 0,
    activeSessionCount:
      typeof raw.activeSessionCount === "number" ? raw.activeSessionCount : 0,
    allowedActions: Array.isArray(raw.allowedActions)
      ? raw.allowedActions.map((a) => String(a))
      : undefined,
    roleHistory: roleHistoryRaw.map((entry, idx) => {
      const e = (entry && typeof entry === "object" ? entry : {}) as Record<
        string,
        unknown
      >;
      return {
        id: String(e.id ?? idx),
        role: readLabel(e.role) ?? "",
        assignedAt: String(e.assignedAt ?? ""),
        revokedAt: readLabel(e.revokedAt),
        assignedBy: readLabel(e.assignedBy),
      };
    }),
  };
}

/**
 * Provisions a new user account and returns one-time credentials.
 */
export async function createAdminUser(payload: {
  username: string;
  fullName: string;
  email: string;
  phone?: string;
  staffId?: string;
  rank?: string;
  roles: string[];
  departmentId?: string | null;
  stationId?: string | null;
}): Promise<{
  user: AdminUserDetail;
  credentials?: ProvisionedCredentials;
  temporaryPassword?: string;
}> {
  const res = await requestWithReauth<
    | {
        data: {
          user: Record<string, unknown>;
          credentials?: ProvisionedCredentials;
          temporaryPassword?: string;
        };
      }
    | {
        user: Record<string, unknown>;
        credentials?: ProvisionedCredentials;
        temporaryPassword?: string;
      }
  >({
    url: `${API_V1_PREFIX}/admin/users`,
    method: "POST",
    data: payload,
  });

  const body = res && typeof res === "object" && "data" in res ? res.data : res;
  return {
    user: normalizeUserListItem(body.user ?? {}),
    credentials: body.credentials,
    temporaryPassword: body.temporaryPassword,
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
  await requestWithReauth({
    url: `${API_V1_PREFIX}/admin/users/${encodeURIComponent(userId)}/roles`,
    method: "PUT",
    data: payload,
  });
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

export async function resetAdminUserPassword(
  userId: string,
  payload?: { reason?: string },
): Promise<{
  temporaryPassword?: string;
  credentials?: ProvisionedCredentials;
}> {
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
    data: payload ?? {},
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
