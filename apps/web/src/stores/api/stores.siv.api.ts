/**
 * @file stores.siv.api.ts
 * @description API calls for Store Issue Vouchers (SIV detail, line updates, submit, and countersign).
 */

import { API_V1_PREFIX, unwrapData, apiRequest } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import type {
  IntakePhotoItem,
  IntakePhotoKind,
  LedgerPostPreview,
  SrvDetail,
  SrvHeaderPayload,
  SrvLineInput,
  SrvStatus,
} from "../types/srv.types";

export type SivStatus =
  | "DRAFT"
  | "PENDING_COUNTERSIGNATURE"
  | "ISSUED_AWAITING_COLLECTION"
  | "COLLECTED"
  | "REJECTED_INSUFFICIENT_STOCK"
  | "CANCELLED"
  | (string & {});

export type SivLineOutcome = "ISSUED_IN_FULL" | "ISSUED_IN_PART" | "NIL";

export type SivShortfallReason =
  | "NOT_IN_STOCK"
  | "INSUFFICIENT_STOCK"
  | "CANNOT_FULFIL"
  | "OTHER";

export interface StoreSivLineItem {
  id: string;
  lineNo: number;
  itemId: string;
  itemCode: string;
  itemName: string;
  unitOfMeasure: string;
  folioNumberPrint: string | null;
  quantityRequested: number;
  quantityIssued: number;
  lineOutcome: SivLineOutcome;
  shortfallReason: SivShortfallReason | null;
  notes: string | null;
}

export async function fetchSrvs(params?: {
  status?: SrvStatus;
  source?: string;
  q?: string;
  scope?: "mine" | "station";
  page?: number;
  pageSize?: number;
}): Promise<{ items: SrvDetail[]; meta: { total: number } }> {
  return unwrapData<{ items: SrvDetail[]; meta: { total: number } }>({
    url: `${API_V1_PREFIX}/stores/srvs`,
    method: "GET",
    params,
  });
}

// export async function fetchSrvDetail(srvId: string): Promise<SrvDetail> {
//   return unwrapData<SrvDetail>({
//     url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}`,
//     method: "GET",
//   });
// }

export interface StoreSivDetail {
  id: string;
  sivNumber: string | null;
  status: SivStatus;
  issueDate: string | null;
  createdAt: string | null;
  stationId: string | null;
  stationName: string | null;
  departmentName: string | null;
  requisitionId: string | null;
  requisitionNumber: string | null;
  issuedById: string | null;
  issuedByName: string | null;
  countersignedById: string | null;
  countersignedByName: string | null;
  items: StoreSivLineItem[];
}

function readString(
  rec: Record<string, unknown>,
  ...keys: string[]
): string | null {
  for (const k of keys) {
    const val = rec[k];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  return null;
}

function readNumber(rec: Record<string, unknown>, ...keys: string[]): number {
  for (const k of keys) {
    const val = rec[k];
    if (typeof val === "number" && Number.isFinite(val)) return val;
    if (
      typeof val === "string" &&
      val.trim() !== "" &&
      !Number.isNaN(Number(val))
    ) {
      return Number(val);
    }
  }
  return 0;
}

function deriveOutcome(requested: number, issued: number): SivLineOutcome {
  if (issued <= 0) return "NIL";
  if (issued < requested) return "ISSUED_IN_PART";
  return "ISSUED_IN_FULL";
}

function normalizeSivLine(
  raw: Record<string, unknown>,
  index: number,
): StoreSivLineItem {
  const itemObj =
    raw.item && typeof raw.item === "object"
      ? (raw.item as Record<string, unknown>)
      : {};
  const uomObj =
    itemObj.unitOfMeasure && typeof itemObj.unitOfMeasure === "object"
      ? (itemObj.unitOfMeasure as Record<string, unknown>)
      : raw.unitOfMeasure && typeof raw.unitOfMeasure === "object"
        ? (raw.unitOfMeasure as Record<string, unknown>)
        : {};

  const quantityRequested = readNumber(
    raw,
    "quantityRequested",
    "requestedQuantity",
    "qtyRequested",
  );
  const quantityIssued = readNumber(
    raw,
    "quantityIssued",
    "issuedQuantity",
    "qtyIssued",
  );

  const rawOutcome = readString(raw, "lineOutcome", "outcome");
  const lineOutcome: SivLineOutcome =
    rawOutcome === "ISSUED_IN_FULL" ||
    rawOutcome === "ISSUED_IN_PART" ||
    rawOutcome === "NIL"
      ? rawOutcome
      : deriveOutcome(quantityRequested, quantityIssued);

  const rawShortfall = readString(raw, "shortfallReason");
  const shortfallReason: SivShortfallReason | null =
    rawShortfall === "NOT_IN_STOCK" ||
    rawShortfall === "INSUFFICIENT_STOCK" ||
    rawShortfall === "CANNOT_FULFIL" ||
    rawShortfall === "OTHER"
      ? rawShortfall
      : null;

  return {
    id: String(raw.id ?? ""),
    lineNo: readNumber(raw, "lineNo", "lineNumber") || index + 1,
    itemId: String(raw.itemId ?? itemObj.id ?? ""),
    itemCode:
      readString(raw, "itemCode", "code") ??
      readString(itemObj, "code", "itemCode") ??
      "—",
    itemName:
      readString(raw, "itemName", "description", "itemDescription") ??
      readString(itemObj, "name", "description") ??
      "Store Item",
    unitOfMeasure:
      readString(raw, "unitOfMeasure", "unit", "uom") ??
      readString(uomObj, "code", "name", "symbol") ??
      (typeof itemObj.unitOfMeasure === "string"
        ? itemObj.unitOfMeasure
        : null) ??
      "Unit",
    folioNumberPrint: readString(
      raw,
      "folioNumberPrint",
      "folioNumber",
      "folio",
    ),
    quantityRequested,
    quantityIssued,
    lineOutcome,
    shortfallReason,
    notes: readString(raw, "notes", "remarks"),
  };
}

export function normalizeStoreSivDetail(rawInput: unknown): StoreSivDetail {
  const envelope =
    rawInput && typeof rawInput === "object"
      ? (rawInput as Record<string, unknown>)
      : {};
  const inner =
    envelope.siv && typeof envelope.siv === "object"
      ? (envelope.siv as Record<string, unknown>)
      : envelope.data && typeof envelope.data === "object"
        ? (((envelope.data as Record<string, unknown>).siv as
            | Record<string, unknown>
            | undefined) ?? (envelope.data as Record<string, unknown>))
        : envelope;

  const station =
    inner.station && typeof inner.station === "object"
      ? (inner.station as Record<string, unknown>)
      : {};
  const requisition =
    inner.requisition && typeof inner.requisition === "object"
      ? (inner.requisition as Record<string, unknown>)
      : {};
  const department =
    requisition.department && typeof requisition.department === "object"
      ? (requisition.department as Record<string, unknown>)
      : inner.department && typeof inner.department === "object"
        ? (inner.department as Record<string, unknown>)
        : {};
  const issuedBy =
    inner.issuedBy && typeof inner.issuedBy === "object"
      ? (inner.issuedBy as Record<string, unknown>)
      : {};
  const countersignedBy =
    inner.countersignedBy && typeof inner.countersignedBy === "object"
      ? (inner.countersignedBy as Record<string, unknown>)
      : {};

  const rawLines = Array.isArray(inner.items)
    ? inner.items
    : Array.isArray(inner.lines)
      ? inner.lines
      : Array.isArray(inner.sivItems)
        ? inner.sivItems
        : [];

  return {
    id: String(inner.id ?? ""),
    sivNumber: readString(inner, "sivNumber", "sivNo", "referenceNo"),
    status: (readString(inner, "status") ?? "DRAFT") as SivStatus,
    issueDate: readString(inner, "issueDate", "issuedAt"),
    createdAt: readString(inner, "createdAt"),
    stationId: readString(inner, "stationId") ?? readString(station, "id"),
    stationName:
      readString(inner, "stationName") ?? readString(station, "name"),
    departmentName:
      readString(inner, "departmentName") ??
      readString(requisition, "departmentName") ??
      readString(department, "name"),
    requisitionId:
      readString(inner, "requisitionId") ?? readString(requisition, "id"),
    requisitionNumber:
      readString(inner, "requisitionNumber", "reqNo") ??
      readString(requisition, "requisitionNumber", "reqNo", "referenceNo"),
    issuedById:
      readString(inner, "issuedById", "issuerId") ?? readString(issuedBy, "id"),
    issuedByName:
      readString(inner, "issuedByName", "issuerName") ??
      readString(issuedBy, "fullName", "name", "username"),
    countersignedById:
      readString(inner, "countersignedById") ??
      readString(countersignedBy, "id"),
    countersignedByName:
      readString(inner, "countersignedByName") ??
      readString(countersignedBy, "fullName", "name", "username"),
    items: rawLines
      .filter((l): l is Record<string, unknown> =>
        Boolean(l && typeof l === "object"),
      )
      .map(normalizeSivLine),
  };
}

/** Fetches SIV details via `GET /api/v1/stores/sivs/:id`. */
export async function fetchStoreSivById(
  sivId: string,
): Promise<StoreSivDetail> {
  const raw = await unwrapData<unknown>({
    url: `/stores/sivs/${encodeURIComponent(sivId)}`,
    method: "GET",
  });
  return normalizeStoreSivDetail(raw);
}

/** Updates an SIV line item while SIV is in `DRAFT` via `PUT /api/v1/stores/siv-items/:id`. */
export async function updateStoreSivLine(
  sivItemId: string,
  payload: {
    quantityIssued: number;
    shortfallReason?: SivShortfallReason | null;
    notes?: string | null;
  },
): Promise<StoreSivLineItem | StoreSivDetail> {
  const raw = await unwrapData<unknown>({
    url: `/stores/siv-items/${encodeURIComponent(sivItemId)}`,
    method: "PUT",
    data: {
      quantityIssued: payload.quantityIssued,
      shortfallReason: payload.shortfallReason ?? null,
      notes: payload.notes?.trim() ? payload.notes.trim() : null,
    },
  });

  if (
    raw &&
    typeof raw === "object" &&
    ("siv" in raw || "items" in raw || "lines" in raw)
  ) {
    return normalizeStoreSivDetail(raw);
  }

  const inner =
    raw && typeof raw === "object" && "sivItem" in raw
      ? ((raw as Record<string, unknown>).sivItem as Record<string, unknown>)
      : ((raw ?? {}) as Record<string, unknown>);

  return normalizeSivLine(inner, 0);
}

/** Submits a `DRAFT` SIV via `POST /api/v1/stores/sivs/:id/submit`. */
export async function submitStoreSiv(sivId: string): Promise<StoreSivDetail> {
  const raw = await unwrapData<unknown>({
    url: `/stores/sivs/${encodeURIComponent(sivId)}/submit`,
    method: "POST",
  });
  return normalizeStoreSivDetail(raw);
}

/** Countersigns and issues a `PENDING_COUNTERSIGNATURE` SIV via `POST /api/v1/stores/sivs/:id/countersign`. */
export async function countersignStoreSiv(
  sivId: string,
): Promise<StoreSivDetail> {
  const raw = await unwrapData<unknown>({
    url: `/stores/sivs/${encodeURIComponent(sivId)}/countersign`,
    method: "POST",
  });
  return normalizeStoreSivDetail(raw);
}

/** Satisfies step-up re-authentication via `POST /api/v1/reauth/reauthenticate`. */
export async function reauthenticateStepUp(credentials: {
  password: string;
  otp?: string;
}): Promise<void> {
  await apiRequest({
    url: "/reauth/reauthenticate",
    method: "POST",
    data: {
      password: credentials.password,
      ...(credentials.otp ? { otp: credentials.otp } : {}),
    },
  });
}

export async function fetchSrvDetail(srvId: string): Promise<SrvDetail> {
  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}`,
    method: "GET",
  });
}

export async function createSrvDraft(
  payload: SrvHeaderPayload,
): Promise<SrvDetail> {
  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs`,
    method: "POST",
    data: payload,
  });
}

export async function updateSrvHeader(
  srvId: string,
  payload: Partial<SrvHeaderPayload>,
): Promise<SrvDetail> {
  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}`,
    method: "PATCH",
    data: payload,
  });
}

export interface ReplaceSrvLinePayload {
  itemId: string;
  receiptUnitId: string;
  quantityReceived: number;
  quantityAccepted: number;
  quantityRejected: number;
  rejectionReason?: string;
  batchNumber?: string;
  expiryDate?: string;
  creditGroup?: string;
  creditHead?: string;
  creditItem?: string;
  targetLedgerType?: SrvLineInput["targetLedgerType"];
}

function toFiniteQty(value: unknown, fallback = 0): number {
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
}

export async function replaceSrvLines(
  srvId: string,
  lines: Array<SrvLineInput | ReplaceSrvLinePayload>,
): Promise<SrvDetail> {
  const normalizedLines: ReplaceSrvLinePayload[] = lines.map((line) => {
    const rec = line as unknown as Record<string, unknown>;
    const quantityReceived = toFiniteQty(
      rec.quantityReceived ?? rec.receivedQty,
      0,
    );
    const quantityAccepted = toFiniteQty(
      rec.quantityAccepted ?? rec.acceptedQty,
      quantityReceived,
    );
    const quantityRejected = Math.max(
      0,
      toFiniteQty(rec.quantityRejected ?? rec.rejectedQty, 0),
    );

    const payload: ReplaceSrvLinePayload = {
      itemId: line.itemId,
      receiptUnitId: (
        rec.receiptUnitId ??
        rec.unitId ??
        ""
      ).toString().trim(),
      quantityReceived,
      quantityAccepted,
      quantityRejected,
    };

    const rejectionReason =
      quantityRejected > 0 ? line.rejectionReason?.trim() : undefined;
    const batchNumber = line.batchNumber?.trim() || undefined;
    const expiryDate = line.expiryDate?.trim() || undefined;
    const accounting =
      rec.accounting && typeof rec.accounting === "object"
        ? (rec.accounting as Record<string, unknown>)
        : {};
    const creditGroup =
      readString(rec, "creditGroup") ??
      readString(accounting, "creditGroup") ??
      undefined;
    const creditHead =
      readString(rec, "creditHead") ??
      readString(accounting, "creditHead") ??
      undefined;
    const creditItem =
      readString(rec, "creditItem") ??
      readString(accounting, "creditItem") ??
      undefined;
    const targetLedgerType = line.targetLedgerType ?? undefined;

    if (rejectionReason) payload.rejectionReason = rejectionReason;
    if (batchNumber) payload.batchNumber = batchNumber;
    if (expiryDate) payload.expiryDate = expiryDate;
    if (creditGroup) payload.creditGroup = creditGroup;
    if (creditHead) payload.creditHead = creditHead;
    if (creditItem) payload.creditItem = creditItem;
    if (targetLedgerType) payload.targetLedgerType = targetLedgerType;

    return payload;
  });

  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/lines`,
    method: "PUT",
    data: { lines: normalizedLines },
  });
}

/**
 * Uploads a single photo file as the raw request body with its own Content-Type.
 */
export async function uploadSrvPhoto(
  srvId: string,
  file: Blob,
  contentType: string,
  kind: IntakePhotoKind,
  page: number,
): Promise<IntakePhotoItem> {
  return unwrapData<IntakePhotoItem>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/documents`,
    method: "POST",
    params: { kind, page },
    data: file,
    headers: {
      "Content-Type": contentType || "image/jpeg",
    },
  });
}

export async function deleteSrvPhoto(
  srvId: string,
  docId: string,
): Promise<void> {
  await unwrapData<unknown>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/documents/${encodeURIComponent(docId)}`,
    method: "DELETE",
  });
}

export async function submitSrvForVerification(
  srvId: string,
): Promise<SrvDetail> {
  return requestWithReauth<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/submit`,
    method: "POST",
  });
}

export async function returnSrvToStorekeeper(
  srvId: string,
  note: string,
): Promise<SrvDetail> {
  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/return`,
    method: "POST",
    data: { note },
  });
}

export async function fetchSrvPostPreview(
  srvId: string,
): Promise<LedgerPostPreview> {
  return unwrapData<LedgerPostPreview>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/post-preview`,
    method: "GET",
  });
}

export async function postSrvToLedger(srvId: string): Promise<SrvDetail> {
  return requestWithReauth<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/post`,
    method: "POST",
  });
}

export async function fetchSivPostPreview(
  sivId: string,
): Promise<LedgerPostPreview> {
  return unwrapData<LedgerPostPreview>({
    url: `${API_V1_PREFIX}/stores/sivs/${encodeURIComponent(sivId)}/post-preview`,
    method: "GET",
  });
}
