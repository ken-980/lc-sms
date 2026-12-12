/**
 * @file departments.api.ts
 * @description API calls for `/api/v1/admin/departments/*` with safe DTO normalization.
 */
import { API_V1_PREFIX, unwrapData } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import type {
  DepartmentDetail,
  DepartmentListItem,
  DepartmentMember,
} from "../types/departments.types";

interface NamedRef {
  id?: string;
  code?: string;
  name?: string;
  fullName?: string;
  username?: string;
}

function readLabel(val: unknown): string | null {
  if (typeof val === "string") return val;
  if (val && typeof val === "object") {
    const ref = val as NamedRef;
    return (
      ref.name ?? ref.fullName ?? ref.code ?? ref.username ?? ref.id ?? null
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

function normalizeDepartmentItem(
  raw: Record<string, unknown>,
): DepartmentListItem {
  const membersArr = Array.isArray(raw.members) ? raw.members : [];
  const memberCount =
    typeof raw.memberCount === "number"
      ? raw.memberCount
      : typeof raw._count === "object" &&
          raw._count !== null &&
          typeof (raw._count as { members?: unknown }).members === "number"
        ? (raw._count as { members: number }).members
        : membersArr.length;

  return {
    id: String(raw.id ?? ""),
    code: String(raw.code ?? ""),
    name: readLabel(raw.name) ?? "",
    stationName: readLabel(raw.stationName) ?? readLabel(raw.station),
    stationId: readId(raw.stationId) ?? readId(raw.station),
    parentId: readId(raw.parentId) ?? readId(raw.parent),
    parentName: readLabel(raw.parentName) ?? readLabel(raw.parent),
    headUserId: readId(raw.headUserId) ?? readId(raw.head),
    headName: readLabel(raw.headName) ?? readLabel(raw.head),
    memberCount,
    isActive: typeof raw.isActive === "boolean" ? raw.isActive : true,
  };
}

function normalizeMember(raw: unknown): DepartmentMember {
  const rec = (raw && typeof raw === "object" ? raw : {}) as Record<
    string,
    unknown
  >;
  const nestedUser =
    rec.user && typeof rec.user === "object"
      ? (rec.user as Record<string, unknown>)
      : rec;

  const rolesRaw = Array.isArray(nestedUser.roles)
    ? nestedUser.roles
    : Array.isArray(rec.roles)
      ? rec.roles
      : [];

  return {
    id: String(nestedUser.id ?? rec.id ?? ""),
    username: String(nestedUser.username ?? ""),
    fullName: String(
      nestedUser.fullName ?? nestedUser.name ?? nestedUser.username ?? "",
    ),
    email: String(nestedUser.email ?? ""),
    staffId: typeof nestedUser.staffId === "string" ? nestedUser.staffId : null,
    rank: readLabel(nestedUser.rank),
    roles: rolesRaw.map((r) => readLabel(r) ?? String(r)).filter(Boolean),
    isHead: Boolean(rec.isHead),
  };
}

type DepartmentsListPayload =
  | Record<string, unknown>[]
  | {
      items?: Record<string, unknown>[];
      departments?: Record<string, unknown>[];
      data?: Record<string, unknown>[];
    }
  | null
  | undefined;

function extractDepartmentArray(
  raw: DepartmentsListPayload,
): DepartmentListItem[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === "object") {
    if (Array.isArray(raw.items)) list = raw.items;
    else if (Array.isArray(raw.departments)) list = raw.departments;
    else if (Array.isArray(raw.data)) list = raw.data;
  }
  return list
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object"),
    )
    .map(normalizeDepartmentItem);
}

/**
 * Lists departments (optionally including inactive departments).
 */
export async function fetchAdminDepartments(
  includeInactive = false,
): Promise<DepartmentListItem[]> {
  const raw = await unwrapData<DepartmentsListPayload>({
    url: `${API_V1_PREFIX}/admin/departments`,
    method: "GET",
    params: includeInactive ? { includeInactive: "true" } : undefined,
  });
  return extractDepartmentArray(raw);
}

/**
 * Fetches single department details and active staff members.
 */
export async function fetchAdminDepartmentDetail(
  id: string,
): Promise<DepartmentDetail> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: `${API_V1_PREFIX}/admin/departments/${encodeURIComponent(id)}`,
    method: "GET",
  });
  const base = normalizeDepartmentItem(raw);
  const rawMembers = Array.isArray(raw.members)
    ? raw.members
    : Array.isArray(raw.staff)
      ? raw.staff
      : [];

  return {
    ...base,
    members: rawMembers.map(normalizeMember),
  };
}

/**
 * Creates a new department (201 Created).
 */
export async function createAdminDepartment(payload: {
  code: string;
  name: string;
  stationId?: string | null;
  parentId?: string | null;
  isActive?: boolean;
}): Promise<DepartmentListItem> {
  const res = await requestWithReauth<
    { data?: Record<string, unknown> } | Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/admin/departments`,
    method: "POST",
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
  return normalizeDepartmentItem(record);
}

/**
 * Updates department metadata, head assignment, or active status.
 */
export async function updateAdminDepartment(
  id: string,
  payload: {
    name?: string;
    stationId?: string | null;
    parentId?: string | null;
    headUserId?: string | null;
    isActive?: boolean;
  },
): Promise<DepartmentDetail> {
  const res = await requestWithReauth<
    { data?: Record<string, unknown> } | Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/admin/departments/${encodeURIComponent(id)}`,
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
  const base = normalizeDepartmentItem(record);
  const rawMembers = Array.isArray(record.members) ? record.members : [];
  return {
    ...base,
    members: rawMembers.map(normalizeMember),
  };
}
