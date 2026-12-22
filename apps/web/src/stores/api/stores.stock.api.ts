/**
 * @file stores.stock.api.ts
 * @description API wrappers for Item Master, Conversions, Categories, UoMs, Folios, Contracts, and Document photos.
 */
import {
  API_V1_PREFIX,
  apiRequest,
  unwrapData,
  unwrapPaginated,
} from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import type {
  ContractDetail,
  ContractLine,
  ContractSummary,
  DocumentKind,
  ItemCategory,
  ItemConversion,
  PaginatedResult,
  StoreItem,
  StoredDocument,
  UnitOfMeasure,
} from "../types/stock.types";

/**
 * Resizes an image file in the browser so its longest edge is at most `maxDimension` px (default 2400).
 */
export async function resizeImageForUpload(
  file: File,
  maxDimension = 2400,
): Promise<{ blob: Blob; contentType: string }> {
  const mime =
    file.type === "image/png" || file.type === "image/webp"
      ? file.type
      : "image/jpeg";

  if (!file.type.startsWith("image/")) {
    return { blob: file, contentType: mime };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const { width, height } = img;
      const longest = Math.max(width, height);

      if (longest <= maxDimension) {
        resolve({ blob: file, contentType: mime });
        return;
      }

      const scale = maxDimension / longest;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve({ blob: file, contentType: mime });
        return;
      }

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          resolve({ blob: blob ?? file, contentType: mime });
        },
        mime,
        0.88,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, contentType: mime });
    };

    img.src = objectUrl;
  });
}

// ---------------------------------------------------------------------------
// Item Master, Categories, Units of Measure & Conversions
// ---------------------------------------------------------------------------

export async function searchStoreItems(q?: string): Promise<StoreItem[]> {
  const data = await unwrapData<StoreItem[]>({
    url: `${API_V1_PREFIX}/stores/items/search`,
    method: "GET",
    params: q ? { q } : undefined,
  });
  return Array.isArray(data) ? data : [];
}

export async function createStoreItem(payload: {
  code: string;
  name: string;
  description?: string;
  categoryId: string;
  baseUnitId: string;
}): Promise<StoreItem> {
  return unwrapData<StoreItem>({
    url: `${API_V1_PREFIX}/stores/items`,
    method: "POST",
    data: payload,
  });
}

export async function updateStoreItem(
  itemId: string,
  payload: Partial<{
    code: string;
    name: string;
    description: string;
    categoryId: string;
    baseUnitId: string;
    isActive: boolean;
  }>,
): Promise<StoreItem> {
  return unwrapData<StoreItem>({
    url: `${API_V1_PREFIX}/stores/items/${encodeURIComponent(itemId)}`,
    method: "PATCH",
    data: payload,
  });
}

export async function fetchItemConversions(
  itemId: string,
): Promise<ItemConversion[]> {
  const data = await unwrapData<
    ItemConversion[] | { conversions: ItemConversion[] }
  >({
    url: `${API_V1_PREFIX}/stores/items/${encodeURIComponent(itemId)}/conversions`,
    method: "GET",
  });
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.conversions)) return data.conversions;
  return [];
}

export async function saveItemConversions(
  itemId: string,
  conversions: { fromUnitId: string; toBaseFactor: number }[],
): Promise<ItemConversion[]> {
  const data = await unwrapData<
    ItemConversion[] | { conversions: ItemConversion[] }
  >({
    url: `${API_V1_PREFIX}/stores/items/${encodeURIComponent(itemId)}/conversions`,
    method: "PUT",
    data: { conversions },
  });
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.conversions)) return data.conversions;
  return [];
}

export async function fetchItemCategories(): Promise<ItemCategory[]> {
  const data = await unwrapData<ItemCategory[]>({
    url: `${API_V1_PREFIX}/stores/item-categories`,
    method: "GET",
  });
  return Array.isArray(data) ? data : [];
}

export async function createItemCategory(payload: {
  name: string;
  code?: string;
}): Promise<ItemCategory> {
  return unwrapData<ItemCategory>({
    url: `${API_V1_PREFIX}/stores/item-categories`,
    method: "POST",
    data: payload,
  });
}

export async function fetchUnitsOfMeasure(): Promise<UnitOfMeasure[]> {
  const data = await unwrapData<UnitOfMeasure[]>({
    url: `${API_V1_PREFIX}/stores/units-of-measure`,
    method: "GET",
  });
  return Array.isArray(data) ? data : [];
}

//

export async function createLedgerFolio(payload: {
  itemId: string;
  folioNumber: string;
  maximumStock?: number;
  minimumStock?: number;
  reorderLevel?: number;
}): Promise<Record<string, unknown>> {
  return unwrapData<Record<string, unknown>>({
    url: `${API_V1_PREFIX}/stores/ledger/folios`,
    method: "POST",
    data: payload,
  });
}

// ---------------------------------------------------------------------------
// Contracts & Document Photos
// ---------------------------------------------------------------------------

export async function fetchContracts(params?: {
  q?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<ContractSummary>> {
  const { data, meta } = await unwrapPaginated<
    ContractSummary[],
    Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/stores/contracts`,
    method: "GET",
    params: {
      ...(params?.q ? { q: params.q } : {}),
      ...(params?.status ? { status: params.status } : {}),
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

export async function fetchContractDetail(
  contractId: string,
): Promise<ContractDetail> {
  return unwrapData<ContractDetail>({
    url: `${API_V1_PREFIX}/stores/contracts/${encodeURIComponent(contractId)}`,
    method: "GET",
  });
}

export async function fetchContractOutstandingLines(
  contractId: string,
): Promise<ContractLine[]> {
  const data = await unwrapData<ContractLine[]>({
    url: `${API_V1_PREFIX}/stores/contracts/${encodeURIComponent(contractId)}/outstanding-lines`,
    method: "GET",
  });
  return Array.isArray(data) ? data : [];
}

export async function createContract(payload: {
  contractNumber: string;
  supplierName: string;
  awardDate?: string;
  expiryDate?: string;
  notes?: string;
  lines: {
    itemId: string;
    orderedQuantity: number;
    unitPrice: number;
  }[];
}): Promise<ContractDetail> {
  return unwrapData<ContractDetail>({
    url: `${API_V1_PREFIX}/stores/contracts`,
    method: "POST",
    data: payload,
  });
}

export async function closeContract(
  contractId: string,
): Promise<ContractDetail> {
  return unwrapData<ContractDetail>({
    url: `${API_V1_PREFIX}/stores/contracts/${encodeURIComponent(contractId)}/close`,
    method: "POST",
  });
}

export type CreateUnitOfMeasurePayload = {
  name: string;
  allowsDecimals?: boolean;
} & ({ code: string; symbol?: string } | { code?: string; symbol: string });

export async function createUnitOfMeasure(
  payload: CreateUnitOfMeasurePayload,
): Promise<UnitOfMeasure> {
  const code = payload.code ?? payload.symbol;
  if (!code?.trim()) {
    throw new Error("A unit code or symbol is required.");
  }
  const normalizedCode = code.trim().toUpperCase().slice(0, 16);
  const normalizedName = payload.name.trim().slice(0, 50);

  return unwrapData<UnitOfMeasure>({
    url: `${API_V1_PREFIX}/stores/units-of-measure`,
    method: "POST",
    data: {
      code: normalizedCode,
      symbol: normalizedCode,
      name: normalizedName,
      allowsDecimals: Boolean(payload.allowsDecimals),
    },
  });
}

export async function cancelContract(
  contractId: string,
  reason: string,
): Promise<ContractDetail> {
  return unwrapData<ContractDetail>({
    url: `${API_V1_PREFIX}/stores/contracts/${encodeURIComponent(contractId)}/cancel`,
    method: "POST",
    data: { reason },
  });
}

/**
 * Uploads a contract document photo as a raw binary body (`image/jpeg | image/png | image/webp`).
 */
export async function uploadContractDocumentPhoto(
  contractId: string,
  file: File,
  options: { kind: DocumentKind; page?: number; description?: string },
): Promise<StoredDocument> {
  const { blob, contentType } = await resizeImageForUpload(file, 2400);
  const raw = await apiRequest<{ data?: StoredDocument } | StoredDocument>({
    url: `${API_V1_PREFIX}/stores/contracts/${encodeURIComponent(contractId)}/documents`,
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
 * Deletes a stored document photo (protected by `requireRecentReauth`).
 */
export async function removeStoredDocument(
  documentId: string,
  reason: string,
): Promise<StoredDocument> {
  return requestWithReauth<StoredDocument>({
    url: `${API_V1_PREFIX}/stores/documents/${encodeURIComponent(documentId)}`,
    method: "DELETE",
    data: { reason },
  });
}

export function getDocumentFileUrl(documentId: string): string {
  return `${API_V1_PREFIX}/stores/documents/${encodeURIComponent(documentId)}/file`;
}
