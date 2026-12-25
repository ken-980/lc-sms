/**
 * @file stores.srv.api.ts
 * @description API wrappers for SRV drafts, lines, workflow transitions, and raw-body document uploads.
 */
import {
  API_V1_PREFIX,
  apiRequest,
  unwrapData,
  unwrapPaginated,
} from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import { resizeImageForUpload } from "./stores.stock.api";
import type { DocumentKind, StoredDocument } from "../types/stock.types";
import type {
  SrvDetail,
  SrvInvoiceDetails,
  SrvLineInput,
  SrvListMeta,
  SrvSource,
  SrvSummary,
} from "../types/srv.types";

/**
 * Fetches paginated Stores Receipt Vouchers (`GET /api/v1/stores/srvs`).
 */
export async function fetchSrvs(params?: {
  q?: string;
  status?: string;
  source?: SrvSource | string;
  from?: string;
  to?: string;
  scope?: "mine" | "station";
  page?: number;
  pageSize?: number;
}): Promise<{ items: SrvSummary[]; meta: SrvListMeta }> {
  const { data, meta } = await unwrapPaginated<
    SrvSummary[],
    Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/stores/srvs`,
    method: "GET",
    params: {
      ...(params?.q ? { q: params.q } : {}),
      ...(params?.status ? { status: params.status } : {}),
      ...(params?.source ? { source: params.source } : {}),
      ...(params?.from ? { from: params.from } : {}),
      ...(params?.to ? { to: params.to } : {}),
      ...(params?.scope ? { scope: params.scope } : {}),
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 25,
    },
  });

  const items = Array.isArray(data) ? data : [];
  const page = Number(meta?.page ?? params?.page ?? 1);
  const pageSize = Number(meta?.pageSize ?? params?.pageSize ?? 25);
  const total = Number(meta?.total ?? items.length);
  const totalPages = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));

  return { items, meta: { page, pageSize, total, totalPages } };
}

/**
 * Fetches full SRV detail (`GET /api/v1/stores/srvs/:id`).
 */
type RawSrvDetail = SrvDetail & {
  entrySource?: SrvDetail["source"];
  items?: SrvDetail["lines"];
  documents?: SrvDetail["photos"];
  signatures?: Array<Record<string, unknown>>;
  timeline?: Array<Record<string, unknown>>;
  history?: Array<Record<string, unknown>>;
  auditTrail?: Array<Record<string, unknown>>;
};

export async function fetchSrvDetail(srvId: string): Promise<SrvDetail> {
  const raw = await unwrapData<RawSrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}`,
    method: "GET",
  });

  const source = raw.source ?? raw.entrySource;
  const lines = Array.isArray(raw.lines)
    ? raw.lines
    : Array.isArray(raw.items)
      ? raw.items
      : [];
  const photos = Array.isArray(raw.photos)
    ? raw.photos
    : Array.isArray(raw.documents)
      ? raw.documents
      : [];
  const timeline = Array.isArray(raw.timeline)
    ? raw.timeline
    : Array.isArray(raw.history)
      ? raw.history
      : Array.isArray(raw.auditTrail)
        ? raw.auditTrail
        : [];

  return {
    ...raw,
    ...(source !== undefined ? { source } : {}),
    lines,
    photos,
    ...(Array.isArray(raw.signatures) ? { signatures: raw.signatures } : {}),
    ...(timeline.length > 0 ? { timeline } : {}),
  } as SrvDetail;
}

/**
 * Creates a draft SRV (`POST /api/v1/stores/srvs`).
 */
export async function createSrvDraft(payload: {
  source: SrvSource;
  receiptDate: string;
  receivedFrom: string;
  onAccountOf: string;
  contractId?: string;
  deliveryNoteNumber?: string;
  returnVoucherNumber?: string;
  invoice?: SrvInvoiceDetails;
}): Promise<SrvDetail> {
  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs`,
    method: "POST",
    data: payload,
  });
}

/**
 * Replaces SRV lines on a draft (`PUT /api/v1/stores/srvs/:id/lines`).
 */
export async function replaceSrvLines(
  srvId: string,
  lines: SrvLineInput[],
): Promise<SrvDetail> {
  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/lines`,
    method: "PUT",
    data: { lines },
  });
}

/**
 * Uploads an SRV document photo as raw binary after resizing to ~2400 px (`POST /api/v1/stores/srvs/:id/documents`).
 */
export async function uploadSrvDocumentPhoto(
  srvId: string,
  file: File,
  options: { kind: DocumentKind; page?: number; description?: string },
): Promise<StoredDocument> {
  const { blob, contentType } = await resizeImageForUpload(file, 2400);
  const raw = await apiRequest<{ data?: StoredDocument } | StoredDocument>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/documents`,
    method: "POST",
    params: {
      kind: options.kind,
      ...(options.page ? { page: options.page } : {}),
      ...(options.description ? { description: options.description } : {}),
    },
    headers: {
      "Content-Type": contentType,
      "x-file-name": file.name,
    },
    data: blob,
  });
  return raw && typeof raw === "object" && "data" in raw && raw.data
    ? raw.data
    : (raw as StoredDocument);
}

/**
 * Submits an SRV for verification using `requestWithReauth` (`POST /api/v1/stores/srvs/:id/submit`).
 */
export async function submitSrvForVerification(
  srvId: string,
): Promise<SrvDetail> {
  return requestWithReauth<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/submit`,
    method: "POST",
  });
}

/**
 * Cancels an SRV with a required reason (`POST /api/v1/stores/srvs/:id/cancel`).
 */
export async function cancelSrv(
  srvId: string,
  reason: string,
): Promise<SrvDetail> {
  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/cancel`,
    method: "POST",
    data: { reason },
  });
}

/**
 * Returns an SRV to the storekeeper with a required note (`POST /api/v1/stores/srvs/:id/return`).
 */
export async function returnSrvToStorekeeper(
  srvId: string,
  reason: string,
): Promise<SrvDetail> {
  return unwrapData<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/return`,
    method: "POST",
    data: { reason },
  });
}

/**
 * Posts a verified SRV to the ledger using `requestWithReauth` (`POST /api/v1/stores/srvs/:id/post`).
 */
export async function postSrvToLedger(srvId: string): Promise<SrvDetail> {
  return requestWithReauth<SrvDetail>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/post`,
    method: "POST",
  });
}

/**
 * Fetches the printable Store Form 3 payload (`GET /api/v1/stores/srvs/:id/print`).
 */
export async function fetchSrvPrintView(
  srvId: string,
): Promise<{ printView: SrvDetail; generatedAt: string }> {
  return unwrapData<{ printView: SrvDetail; generatedAt: string }>({
    url: `${API_V1_PREFIX}/stores/srvs/${encodeURIComponent(srvId)}/print`,
    method: "GET",
  });
}

/**
 * Countersigns an SIV using `requestWithReauth` (`POST /api/v1/stores/sivs/:id/countersign`).
 */
export async function countersignSiv(sivId: string): Promise<void> {
  await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/stores/sivs/${encodeURIComponent(sivId)}/countersign`,
    method: "POST",
  });
}

/**
 * Issues an SIV to the ledger using `requestWithReauth` (`POST /api/v1/stores/sivs/:id/issue`).
 */
export async function issueSivToLedger(sivId: string): Promise<void> {
  await requestWithReauth<unknown>({
    url: `${API_V1_PREFIX}/stores/sivs/${encodeURIComponent(sivId)}/issue`,
    method: "POST",
  });
}
