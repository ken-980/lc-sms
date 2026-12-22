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

export interface AdminStationOption {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

interface NamedRef {
  id?: string;
  code?: string;
  name?: string;
  fullName?: string;
  username?: string;
}

export type DocumentSignatureCapacity =
  | "REQUESTER"
  | "DEPARTMENT_HEAD_APPROVER"
  | "STORE_KEEPER"
  | "SUPERVISING_OFFICER"
  | "COLLECTOR"
  | (string & {});

export interface RequisitionSignatureRecord {
  id: string;
  signatureId: string;
  signatureImageId: string | null;
  signatureImageUrl?: string | null;
  capacity: DocumentSignatureCapacity;
  roleLabel: string;
  signedByName: string;
  signerRankSnapshot?: string | null;
  signedAt: string;
  contentHash?: string | null;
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

function formatStationLabel(
  rawStation: unknown,
  fallbackName: unknown,
): string | null {
  if (rawStation && typeof rawStation === "object") {
    const st = rawStation as NamedRef;
    const name =
      typeof st.name === "string" && st.name.trim() ? st.name.trim() : null;
    const code =
      typeof st.code === "string" && st.code.trim() ? st.code.trim() : null;
    if (name && code) return `${name} (${code})`;
    if (name || code) return name ?? code;
  }
  return readLabel(fallbackName) ?? readLabel(rawStation);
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
    shortName: readLabel(raw.shortName) ?? "",
    stationName: formatStationLabel(raw.station, raw.stationName),
    stationId: readId(raw.stationId) ?? readId(raw.station),
    parentId: readId(raw.parentId) ?? readId(raw.parent),
    parentName: readLabel(raw.parentName) ?? readLabel(raw.parent),
    headUserId:
      readId(raw.headId) ?? readId(raw.headUserId) ?? readId(raw.head),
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
 * Fetches stations for station assignment dropdowns (`GET /api/v1/admin/departments/stations`).
 */
export async function fetchAdminDepartmentStations(): Promise<
  AdminStationOption[]
> {
  const raw = await unwrapData<unknown>({
    url: `${API_V1_PREFIX}/admin/departments/stations`,
    method: "GET",
  });

  const list = Array.isArray(raw)
    ? raw
    : raw && typeof raw === "object"
      ? Array.isArray((raw as { stations?: unknown[] }).stations)
        ? (raw as { stations: unknown[] }).stations
        : Array.isArray((raw as { items?: unknown[] }).items)
          ? (raw as { items: unknown[] }).items
          : Array.isArray((raw as { data?: unknown[] }).data)
            ? (raw as { data: unknown[] }).data
            : []
      : [];

  return list
    .filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object"),
    )
    .map((s) => ({
      id: String(s.id ?? ""),
      code: readLabel(s.code) ?? "",
      name: readLabel(s.name) ?? "",
      isActive: typeof s.isActive === "boolean" ? s.isActive : true,
    }));
}

/**
 * Fetches single department details and active staff members.
 */
function unwrapDepartmentPayload(
  raw: unknown,
  fallbackId: string,
): Record<string, unknown> {
  const rec =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const inner =
    rec.department && typeof rec.department === "object"
      ? (rec.department as Record<string, unknown>)
      : rec;

  const resolvedId =
    typeof inner.id === "string" && inner.id.trim().length > 0
      ? inner.id
      : typeof rec.id === "string" && rec.id.trim().length > 0
        ? rec.id
        : fallbackId;

  return {
    ...inner,
    id: resolvedId,
  };
}

/**
 * Fetches single department details and active staff members.
 */
export async function fetchAdminDepartmentDetail(
  id: string,
): Promise<DepartmentDetail> {
  const raw = await unwrapData<unknown>({
    url: `${API_V1_PREFIX}/admin/departments/${encodeURIComponent(id)}`,
    method: "GET",
  });

  const deptObj = unwrapDepartmentPayload(raw, id);
  const base = normalizeDepartmentItem(deptObj);
  const rawMembers = Array.isArray(deptObj.members)
    ? deptObj.members
    : Array.isArray(deptObj.staff)
      ? deptObj.staff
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
  shortName?: string | null;
  description?: string | null;
  stationId?: string | null;
  parentId?: string | null;
  headId?: string | null;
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
 * Updates department metadata, station/head assignment, or active status.
 */
/**
 * Updates department metadata, station/head assignment, or active status.
 */
export async function updateAdminDepartment(
  id: string,
  payload: {
    name?: string;
    shortName?: string | null;
    description?: string | null;
    stationId?: string | null;
    parentId?: string | null;
    headId?: string | null;
    headUserId?: string | null;
    isActive?: boolean;
  },
): Promise<DepartmentDetail> {
  const trimmedId = id?.trim();
  if (!trimmedId) {
    throw new Error("Department ID is required to update a department.");
  }

  const body = {
    ...payload,
    ...(payload.headId !== undefined
      ? { headId: payload.headId, headUserId: payload.headId }
      : {}),
  };

  const res = await requestWithReauth<
    { data?: Record<string, unknown> } | Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/admin/departments/${encodeURIComponent(trimmedId)}`,
    method: "PATCH",
    data: body,
  });

  const deptObj = unwrapDepartmentPayload(res, trimmedId);
  const base = normalizeDepartmentItem(deptObj);
  const rawMembers = Array.isArray(deptObj.members)
    ? deptObj.members
    : Array.isArray(deptObj.staff)
      ? deptObj.staff
      : [];

  return {
    ...base,
    members: rawMembers.map(normalizeMember),
  };
}
