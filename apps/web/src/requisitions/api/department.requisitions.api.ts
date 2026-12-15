/**
 * @file department.requisitions.api.ts
 * @description API integration for `/api/v1/department/staffs/*` and `/api/v1/department/heads/*`.
 */
import { API_V1_PREFIX, unwrapData } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";

export interface ActiveCatalogueItem {
  id: string;
  code: string;
  name: string;
  unitOfMeasure: string;
  category?: string | null;
}

export interface RequisitionLineInput {
  itemId: string;
  quantityRequested: number;
  remarks?: string | null;
}

export interface RequisitionLineItem {
  id?: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  unitOfMeasure: string;
  quantityRequested: number;
  remarks?: string | null;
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

export type RequisitionStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "PENDING_HEAD_APPROVAL"
  | "APPROVED"
  | "POSTED_TO_STORE"
  | "RETURNED"
  | "REJECTED"
  | "RECALLED"
  | "ISSUED"
  | string;

export interface DepartmentRequisition {
  id: string;
  requisitionNumber?: string | null;
  status: RequisitionStatus;
  purpose: string;
  priority?: "NORMAL" | "URGENT" | string;
  neededBy?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
  requesterId?: string;
  requesterName?: string;
  createdAt: string;
  updatedAt?: string;
  submittedAt?: string | null;
  returnNote?: string | null;
  rejectionReason?: string | null;
  recallNote?: string | null;
  lines: RequisitionLineItem[];
  signatures: RequisitionSignatureRecord[];
}

function pickFirstString(...values: unknown[]): string {
  for (const val of values) {
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
    if (val && typeof val === "object") {
      const rec = val as Record<string, unknown>;
      const nested = pickFirstString(
        rec.name,
        rec.description,
        rec.label,
        rec.code,
        rec.symbol,
      );
      if (nested) return nested;
    }
  }
  return "";
}

function normalizeCatalogueItem(
  raw: Record<string, unknown>,
): ActiveCatalogueItem {
  const code = pickFirstString(raw.code, raw.itemCode, raw.sku);
  const name = pickFirstString(
    raw.name,
    raw.itemName,
    raw.description,
    raw.itemDescription,
    raw.title,
    code,
  );
  const unitOfMeasure =
    pickFirstString(
      raw.unitOfMeasure,
      raw.unit,
      raw.unitName,
      raw.unitCode,
      raw.measurementUnit,
      raw.uom,
    ) || "Unit";

  return {
    id: String(raw.id ?? raw.itemId ?? ""),
    code,
    name,
    unitOfMeasure,
    category: pickFirstString(raw.category, raw.categoryName) || null,
  };
}

function normalizeLine(
  raw: Record<string, unknown>,
  index = 0,
): RequisitionLineItem {
  const itemObj =
    raw.item && typeof raw.item === "object"
      ? (raw.item as Record<string, unknown>)
      : raw.catalogueItem && typeof raw.catalogueItem === "object"
        ? (raw.catalogueItem as Record<string, unknown>)
        : {};

  const itemCode = pickFirstString(
    raw.itemCode,
    raw.code,
    itemObj.code,
    itemObj.itemCode,
  );

  const itemName =
    pickFirstString(
      raw.itemName,
      raw.itemDescription,
      raw.description,
      raw.name,
      itemObj.name,
      itemObj.itemName,
      itemObj.description,
      itemObj.itemDescription,
      itemCode,
    ) || `Item #${index + 1}`;

  const unitOfMeasure =
    pickFirstString(
      raw.unitOfMeasure,
      raw.unit,
      raw.unitName,
      raw.unitCode,
      raw.measurementUnit,
      raw.uom,
      itemObj.unitOfMeasure,
      itemObj.unit,
      itemObj.unitName,
      itemObj.unitCode,
      itemObj.measurementUnit,
      itemObj.uom,
    ) || "Unit";

  return {
    id: typeof raw.id === "string" ? raw.id : undefined,
    itemId: String(raw.itemId ?? itemObj.id ?? ""),
    itemCode,
    itemName,
    unitOfMeasure,
    quantityRequested: Number(raw.quantityRequested ?? raw.quantity ?? 1),
    remarks: pickFirstString(raw.remarks, raw.note) || null,
  };
}

function normalizeRequisition(
  raw: Record<string, unknown>,
): DepartmentRequisition {
  const rec =
    raw.requisition && typeof raw.requisition === "object"
      ? (raw.requisition as Record<string, unknown>)
      : raw;

  const rawLines = Array.isArray(rec.lines)
    ? rec.lines
    : Array.isArray(rec.items)
      ? rec.items
      : [];
  const rawSigs = Array.isArray(rec.signatures) ? rec.signatures : [];

  return {
    id: String(rec.id ?? ""),
    requisitionNumber:
      typeof rec.requisitionNumber === "string" ? rec.requisitionNumber : null,
    status: String(rec.status ?? "DRAFT"),
    purpose: String(rec.purpose ?? ""),
    priority: typeof rec.priority === "string" ? rec.priority : "NORMAL",
    neededBy: typeof rec.neededBy === "string" ? rec.neededBy : null,
    departmentId:
      typeof rec.departmentId === "string" ? rec.departmentId : null,
    departmentName:
      typeof rec.departmentName === "string" ? rec.departmentName : null,
    requesterId:
      typeof rec.requesterId === "string" ? rec.requesterId : undefined,
    requesterName:
      typeof rec.requesterName === "string" ? rec.requesterName : undefined,
    createdAt: String(rec.createdAt ?? ""),
    updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : undefined,
    submittedAt: typeof rec.submittedAt === "string" ? rec.submittedAt : null,
    returnNote: typeof rec.returnNote === "string" ? rec.returnNote : null,
    rejectionReason:
      typeof rec.rejectionReason === "string" ? rec.rejectionReason : null,
    recallNote: typeof rec.recallNote === "string" ? rec.recallNote : null,
    lines: rawLines
      .filter((l): l is Record<string, unknown> =>
        Boolean(l && typeof l === "object"),
      )
      .map((line, idx) => normalizeLine(line, idx)),

    // <-- REPLACE THE OLD `signatures: rawSigs...` BLOCK HERE:
    signatures: rawSigs
      .filter((s): s is Record<string, unknown> =>
        Boolean(s && typeof s === "object"),
      )
      .map((s) => {
        const nestedSig =
          s.signature && typeof s.signature === "object"
            ? (s.signature as Record<string, unknown>)
            : {};
        const signer =
          s.signer && typeof s.signer === "object"
            ? (s.signer as Record<string, unknown>)
            : {};

        const signatureImageId =
          pickFirstString(
            s.signatureImageId,
            s.signatureId,
            nestedSig.id,
            nestedSig.signatureImageId,
          ) || null;

        const signatureId = pickFirstString(
          s.signatureId,
          s.id,
          signatureImageId,
        );

        const capacity =
          pickFirstString(s.capacity, s.role, s.roleLabel) || "REQUESTER";

        const signedByName =
          pickFirstString(
            s.signerNameSnapshot,
            s.signedByName,
            s.signerName,
            signer.fullName,
            signer.name,
          ) || "Authorized Signatory";

        return {
          id: String(s.id ?? signatureId),
          signatureId,
          signatureImageId,
          signatureImageUrl:
            pickFirstString(
              s.signatureImageUrl,
              s.imageUrl,
              nestedSig.imageUrl,
            ) || null,
          capacity,
          roleLabel: pickFirstString(s.roleLabel, capacity) || "Signer",
          signedByName,
          signerRankSnapshot:
            pickFirstString(
              s.signerRankSnapshot,
              s.rankSnapshot,
              s.signerRank,
              signer.rank,
            ) || null,
          signedAt: pickFirstString(s.signedAt, s.createdAt),
          contentHash:
            pickFirstString(s.contentHash, s.documentHash, s.hash) || null,
        };
      }),
  };
}

function extractArray(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is Record<string, unknown> =>
      Boolean(x && typeof x === "object"),
    );
  }
  if (raw && typeof raw === "object") {
    const rec = raw as Record<string, unknown>;
    const list = rec.items ?? rec.requisitions ?? rec.data;
    if (Array.isArray(list)) {
      return list.filter((x): x is Record<string, unknown> =>
        Boolean(x && typeof x === "object"),
      );
    }
  }
  return [];
}

function unwrapRequisitionResponse(res: unknown): DepartmentRequisition {
  const envelope =
    res &&
    typeof res === "object" &&
    "data" in res &&
    (res as { data?: unknown }).data
      ? (res as { data: Record<string, unknown> }).data
      : (res as Record<string, unknown>);
  return normalizeRequisition(envelope ?? {});
}

// ============================================================================
// STAFF / HEAD SHARED ROUTES (`/api/v1/department/staffs/*`)
// ============================================================================

/**
 * Searches active catalogue items (`GET /api/v1/department/staffs/items/search?q=...`).
 * Intentionally excludes stock/ledger quantities.
 */

export async function searchActiveDepartmentItems(
  query: string,
): Promise<ActiveCatalogueItem[]> {
  const raw = await unwrapData<unknown>({
    url: `${API_V1_PREFIX}/department/staffs/items/search`,
    method: "GET",
    params: { q: query },
  });
  return extractArray(raw).map(normalizeCatalogueItem);
}

/**
 * Lists requisitions for the department user (`GET /api/v1/department/staffs/requisitions`).
 */
export async function fetchStaffRequisitions(params?: {
  status?: string;
}): Promise<DepartmentRequisition[]> {
  const raw = await unwrapData<unknown>({
    url: `${API_V1_PREFIX}/department/staffs/requisitions`,
    method: "GET",
    params,
  });
  return extractArray(raw).map(normalizeRequisition);
}

/**
 * Fetches a single requisition with lines and attached signatures (`GET /api/v1/department/staffs/requisitions/:id`).
 */
export async function fetchStaffRequisitionDetail(
  id: string,
): Promise<DepartmentRequisition> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: `${API_V1_PREFIX}/department/staffs/requisitions/${encodeURIComponent(id)}`,
    method: "GET",
  });
  return normalizeRequisition(raw);
}

/**
 * Creates a new draft requisition (`POST /api/v1/department/staffs/requisitions`).
 */
export async function createStaffRequisitionDraft(payload: {
  purpose: string;
  priority?: "NORMAL" | "URGENT";
  neededBy?: string | null;
}): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/staffs/requisitions`,
    method: "POST",
    data: payload,
  });
  return unwrapRequisitionResponse(res);
}

/**
 * Updates draft header fields (`PATCH /api/v1/department/staffs/requisitions/:id`).
 */
export async function updateStaffRequisitionHeader(
  id: string,
  payload: {
    purpose?: string;
    priority?: "NORMAL" | "URGENT";
    neededBy?: string | null;
  },
): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/staffs/requisitions/${encodeURIComponent(id)}`,
    method: "PATCH",
    data: payload,
  });
  return unwrapRequisitionResponse(res);
}

/**
 * Replaces all item lines on a draft requisition (`PUT /api/v1/department/staffs/requisitions/:id/items`).
 */
export async function replaceStaffRequisitionItems(
  id: string,
  items: RequisitionLineInput[],
): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/staffs/requisitions/${encodeURIComponent(id)}/items`,
    method: "PUT",
    data: { items },
  });
  return unwrapRequisitionResponse(res);
}

/**
 * Copies a past requisition into a new draft (`POST /api/v1/department/staffs/requisitions/:id/copy`).
 */
export async function copyStaffRequisition(
  id: string,
): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/staffs/requisitions/${encodeURIComponent(id)}/copy`,
    method: "POST",
  });
  return unwrapRequisitionResponse(res);
}

/**
 * Discards an un-numbered draft requisition (`DELETE /api/v1/department/staffs/requisitions/:id`).
 */
export async function discardStaffRequisitionDraft(id: string): Promise<void> {
  await requestWithReauth({
    url: `${API_V1_PREFIX}/department/staffs/requisitions/${encodeURIComponent(id)}`,
    method: "DELETE",
  });
}

/**
 * Signs and submits a staff requisition (`POST /api/v1/department/staffs/requisitions/:id/submit`).
 * May throw `ApiError(422, ..., { code: "SIGNATURE_IMAGE_REQUIRED" })` or `401 REAUTH_REQUIRED`.
 */
export async function submitStaffRequisition(
  id: string,
): Promise<DepartmentRequisition> {
  const raw = await unwrapData<unknown>({
    url: `${API_V1_PREFIX}/department/staffs/requisitions/${encodeURIComponent(id)}/submit`,
    method: "POST",
  });
  return unwrapRequisitionResponse(raw);
}

// ============================================================================
// DEPARTMENT HEAD ROUTES (`/api/v1/department/heads/*`)
// ============================================================================

/**
 * Lists requisitions in the Department Head queue (`GET /api/v1/department/heads/requisitions`).
 */
export async function fetchHeadRequisitions(params?: {
  status?: string;
}): Promise<DepartmentRequisition[]> {
  const raw = await unwrapData<unknown>({
    url: `${API_V1_PREFIX}/department/heads/requisitions`,
    method: "GET",
    params,
  });
  return extractArray(raw).map(normalizeRequisition);
}

/**
 * Primary one-step action: approves a pending requisition and posts it to Stores
 * (`POST /api/v1/department/heads/requisitions/:id/approve-and-post`).
 * Handles `409` if content changed after requester signed, and `422 SIGNATURE_IMAGE_REQUIRED`.
 */
export async function approveAndPostHeadRequisition(
  id: string,
): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/heads/requisitions/${encodeURIComponent(id)}/approve-and-post`,
    method: "POST",
  });
  return unwrapRequisitionResponse(res);
}

/**
 * Standalone approval (`POST /api/v1/department/heads/requisitions/:id/approve`).
 */
export async function approveHeadRequisition(
  id: string,
): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/heads/requisitions/${encodeURIComponent(id)}/approve`,
    method: "POST",
  });
  return unwrapRequisitionResponse(res);
}

/**
 * Posts an approved requisition (or the Head's own draft requisition) directly to Stores
 * (`POST /api/v1/department/heads/requisitions/:id/post-to-store`).
 */
/** Sign and post a Department Head's requisition directly to Stores. */
export async function postHeadRequisitionToStore(
  id: string,
): Promise<DepartmentRequisition> {
  const raw = await unwrapData<unknown>({
    url: `${API_V1_PREFIX}/department/heads/requisitions/${encodeURIComponent(id)}/post-to-store`,
    method: "POST",
  });
  return unwrapRequisitionResponse(raw);
}

/**
 * Returns a requisition to the requester with a required note (`POST /api/v1/department/heads/requisitions/:id/return`).
 */
export async function returnHeadRequisition(
  id: string,
  note: string,
): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/heads/requisitions/${encodeURIComponent(id)}/return`,
    method: "POST",
    data: { note },
  });
  return unwrapRequisitionResponse(res);
}

/**
 * Rejects a requisition with a required reason (`POST /api/v1/department/heads/requisitions/:id/reject`).
 */
export async function rejectHeadRequisition(
  id: string,
  reason: string,
): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/heads/requisitions/${encodeURIComponent(id)}/reject`,
    method: "POST",
    data: { reason },
  });
  return unwrapRequisitionResponse(res);
}

/**
 * Recalls a posted requisition before Stores starts processing (`POST /api/v1/department/heads/requisitions/:id/recall`).
 */
export async function recallHeadRequisition(
  id: string,
  note: string,
): Promise<DepartmentRequisition> {
  const res = await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/department/heads/requisitions/${encodeURIComponent(id)}/recall`,
    method: "POST",
    data: { note },
  });
  return unwrapRequisitionResponse(res);
}
