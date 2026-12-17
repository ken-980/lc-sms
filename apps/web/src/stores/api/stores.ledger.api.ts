/**
 * @file stores.ledger.api.ts
 * @description Read-only GET API wrappers for `/api/v1/stores/ledger/*` endpoints.
 */
import { API_V1_PREFIX, apiRequest } from "@/lib/api";
import type {
  BalanceRow,
  BalanceSummaryMeta,
  BalanceSummaryResponse,
  FolioHeader,
  FolioListMeta,
  FolioListResponse,
  FolioRow,
  LedgerEntriesResponse,
  LedgerEntry,
  LedgerEntryType,
  LedgerPageMeta,
  LedgerSortField,
} from "../types/ledger.types";

import { unwrapPaginated } from "@/lib/api";

function extractCollectionAndMeta(
  rawData: unknown,
  outerMeta?: Record<string, unknown>,
  arrayKeys: string[] = ["items", "folios", "entries", "rows"],
): { rows: Record<string, unknown>[]; meta: Record<string, unknown> } {
  const mergedMeta: Record<string, unknown> = { ...(outerMeta ?? {}) };

  if (Array.isArray(rawData)) {
    return {
      rows: rawData.filter((r): r is Record<string, unknown> =>
        Boolean(r && typeof r === "object"),
      ),
      meta: mergedMeta,
    };
  }

  if (rawData && typeof rawData === "object") {
    const obj = rawData as Record<string, unknown>;

    if (obj.meta && typeof obj.meta === "object") {
      Object.assign(mergedMeta, obj.meta as Record<string, unknown>);
    }

    for (const key of ["data", ...arrayKeys]) {
      const candidate = obj[key];
      if (Array.isArray(candidate)) {
        return {
          rows: candidate.filter((r): r is Record<string, unknown> =>
            Boolean(r && typeof r === "object"),
          ),
          meta: mergedMeta,
        };
      }
    }
  }

  return { rows: [], meta: mergedMeta };
}

function unwrapEnvelope<T>(raw: unknown): {
  data: T;
  meta: Record<string, unknown>;
} {
  if (raw && typeof raw === "object") {
    const rec = raw as Record<string, unknown>;
    const meta =
      rec.meta && typeof rec.meta === "object"
        ? (rec.meta as Record<string, unknown>)
        : {};
    if ("data" in rec && rec.data !== undefined) {
      return { data: rec.data as T, meta };
    }
  }
  return { data: raw as T, meta: {} };
}

function toNum(val: unknown, fallback = 0): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toNullableNum(val: unknown): number | null {
  if (val === null || val === undefined || val === "") return null;
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const parsed = Number(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toNullableStr(val: unknown): string | null {
  if (typeof val === "string" && val.trim().length > 0) return val.trim();
  return null;
}

function normalizeFolioRow(raw: Record<string, unknown>): FolioRow {
  return {
    folioId: String(raw.folioId ?? raw.id ?? ""),
    folioNumber: String(raw.folioNumber ?? ""),
    itemCode: String(raw.itemCode ?? ""),
    itemName: String(raw.itemName ?? ""),
    categoryName: String(raw.categoryName ?? "General"),
    unitSymbol: String(raw.unitSymbol ?? "UNIT"),
    balance: toNum(raw.balance, 0),
    averageUnitCost: toNum(raw.averageUnitCost ?? raw.avgUnitCost, 0),
    stockValue: toNum(raw.stockValue, 0),
    lastMovementAt: toNullableStr(raw.lastMovementAt),
    reorderLevel: toNullableNum(raw.reorderLevel),
    status: String(raw.status ?? "in_stock"),
  };
}

function normalizeFolioHeader(raw: Record<string, unknown>): FolioHeader {
  const itemRec =
    raw.item && typeof raw.item === "object"
      ? (raw.item as Record<string, unknown>)
      : {};
  const stationRec =
    raw.station && typeof raw.station === "object"
      ? (raw.station as Record<string, unknown>)
      : {};

  return {
    folioId: String(raw.folioId ?? raw.id ?? ""),
    folioNumber: String(raw.folioNumber ?? ""),
    item: {
      id: String(itemRec.id ?? raw.itemId ?? ""),
      code: String(itemRec.code ?? raw.itemCode ?? ""),
      name: String(itemRec.name ?? raw.itemName ?? ""),
      categoryName: String(
        itemRec.categoryName ?? raw.categoryName ?? "General",
      ),
    },
    unitSymbol: String(raw.unitSymbol ?? "UNIT"),
    station: {
      id: String(stationRec.id ?? raw.stationId ?? ""),
      code: String(stationRec.code ?? raw.stationCode ?? ""),
      name: String(stationRec.name ?? raw.stationName ?? "Stores Station"),
    },
    balance: toNum(raw.balance, 0),
    averageUnitCost: toNum(raw.averageUnitCost ?? raw.avgUnitCost, 0),
    stockValue: toNum(raw.stockValue, 0),
    maximumStock: toNullableNum(raw.maximumStock),
    minimumStock: toNullableNum(raw.minimumStock),
    reorderLevel: toNullableNum(raw.reorderLevel),
  };
}

function normalizeLedgerEntry(raw: Record<string, unknown>): LedgerEntry {
  const quantityIn = toNum(raw.quantityIn, 0);
  const quantityOut = toNum(raw.quantityOut, 0);
  const rawQty = toNullableNum(raw.quantity);
  const quantity =
    rawQty !== null
      ? Math.abs(rawQty)
      : Math.abs(quantityIn > 0 ? quantityIn : quantityOut);

  return {
    id: String(raw.id ?? ""),
    date: String(raw.date ?? raw.createdAt ?? ""),
    type: String(raw.type ?? "ADJUSTMENT"),
    reference: String(raw.reference ?? ""),
    particulars: String(raw.particulars ?? ""),
    purpose: String(raw.purpose ?? ""),
    quantityIn,
    quantityOut,
    quantity,
    direction: toNullableStr(raw.direction) ?? undefined,
    balanceAfter: toNum(raw.balanceAfter, 0),
    unitCost: toNullableNum(raw.unitCost),
    totalValue: toNullableNum(raw.totalValue),
    signatureInitials: toNullableStr(raw.signatureInitials),
    sivId: toNullableStr(raw.sivId),
    srvId: toNullableStr(raw.srvId),
    createdById: toNullableStr(raw.createdById),
    createdAt: String(raw.createdAt ?? raw.date ?? ""),
    isReversed: Boolean(raw.isReversed),
  };
}

function normalizeBalanceRow(raw: Record<string, unknown>): BalanceRow {
  return {
    folioId: toNullableStr(raw.folioId ?? raw.id),
    itemCode: String(raw.itemCode ?? ""),
    itemName: String(raw.itemName ?? ""),
    categoryName: String(raw.categoryName ?? "General"),
    unitSymbol: String(raw.unitSymbol ?? "UNIT"),
    balance: toNum(raw.balance, 0),
    reorderLevel: toNullableNum(raw.reorderLevel),
    status: String(raw.status ?? "ok"),
    averageUnitCost: toNum(raw.averageUnitCost ?? raw.avgUnitCost, 0),
    stockValue: toNum(raw.stockValue, 0),
  };
}

/**
 * Fetches folio header and item metadata (`GET /api/v1/stores/ledger/folios/:id`).
 */
export async function fetchLedgerFolioDetail(
  folioId: string,
): Promise<FolioHeader> {
  const raw = await apiRequest<unknown>({
    url: `${API_V1_PREFIX}/stores/ledger/folios/${encodeURIComponent(folioId)}`,
    method: "GET",
  });

  const { data } = unwrapEnvelope<Record<string, unknown>>(raw);
  return normalizeFolioHeader(data ?? {});
}

/**
 * Fetches paginated ledger folios for the authenticated user's station (`GET /api/v1/stores/ledger/folios`).
 */
export async function fetchLedgerFolios(params?: {
  q?: string;
  categoryId?: string;
  status?: "in_stock" | "zero" | "below_reorder" | string;
  sort?: LedgerSortField | string;
  page?: number;
  pageSize?: number;
}): Promise<FolioListResponse> {
  const { data, meta: outerMeta } = await unwrapPaginated<
    unknown,
    Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/stores/ledger/folios`,
    method: "GET",
    params: {
      ...(params?.q ? { q: params.q } : {}),
      ...(params?.categoryId ? { categoryId: params.categoryId } : {}),
      ...(params?.status ? { status: params.status } : {}),
      ...(params?.sort ? { sort: params.sort } : {}),
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 25,
    },
  });

  const { rows, meta } = extractCollectionAndMeta(data, outerMeta, [
    "items",
    "folios",
  ]);
  const items = rows.map(normalizeFolioRow);

  const page = toNum(meta.page, params?.page ?? 1);
  const pageSize = toNum(meta.pageSize, params?.pageSize ?? 25);
  const total = toNum(meta.total, items.length);
  const totalPages = Math.max(
    1,
    toNum(meta.totalPages, Math.ceil(total / Math.max(1, pageSize))),
  );
  const totalStockValue = toNum(
    meta.totalStockValue,
    items.reduce((acc, r) => acc + r.stockValue, 0),
  );

  const parsedMeta: FolioListMeta = {
    page,
    pageSize,
    total,
    totalPages,
    totalStockValue,
  };

  return { items, meta: parsedMeta };
}

/**
 * Fetches cursor-paginated ledger entries for a folio (`GET /api/v1/stores/ledger/folios/:id/entries`).
 */
export async function fetchLedgerFolioEntries(
  folioId: string,
  params?: {
    from?: string;
    to?: string;
    type?: LedgerEntryType | string;
    q?: string;
    cursor?: string;
    limit?: number;
  },
): Promise<LedgerEntriesResponse> {
  const { data, meta: outerMeta } = await unwrapPaginated<
    unknown,
    Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/stores/ledger/folios/${encodeURIComponent(folioId)}/entries`,
    method: "GET",
    params: {
      ...(params?.from ? { from: params.from } : {}),
      ...(params?.to ? { to: params.to } : {}),
      ...(params?.type ? { type: params.type } : {}),
      ...(params?.q ? { q: params.q } : {}),
      ...(params?.cursor ? { cursor: params.cursor } : {}),
      limit: params?.limit ?? 50,
    },
  });

  const { rows, meta } = extractCollectionAndMeta(data, outerMeta, [
    "entries",
    "items",
  ]);
  const entries = rows.map(normalizeLedgerEntry);

  const parsedMeta: LedgerPageMeta = {
    nextCursor: toNullableStr(meta.nextCursor),
    hasMore: Boolean(meta.hasMore ?? Boolean(meta.nextCursor)),
    openingBalance: toNullableNum(meta.openingBalance),
    totalReceipts: toNum(meta.totalReceipts, 0),
    totalIssues: toNum(meta.totalIssues, 0),
    closingBalance: toNullableNum(meta.closingBalance),
    sequenceVerified:
      meta.sequenceVerified === undefined
        ? true
        : Boolean(meta.sequenceVerified),
    unverifiedCount: toNullableNum(meta.unverifiedCount) ?? undefined,
  };

  return { entries, meta: parsedMeta };
}

/**
 * Fetches balance summary rows and stock totals (`GET /api/v1/stores/ledger/balances`).
 */
export async function fetchLedgerBalances(params?: {
  q?: string;
  categoryId?: string;
  status?: "ok" | "reorder" | "zero" | string;
  page?: number;
  pageSize?: number;
}): Promise<BalanceSummaryResponse> {
  const { data, meta: outerMeta } = await unwrapPaginated<
    unknown,
    Record<string, unknown>
  >({
    url: `${API_V1_PREFIX}/stores/ledger/balances`,
    method: "GET",
    params: {
      ...(params?.q ? { q: params.q } : {}),
      ...(params?.categoryId ? { categoryId: params.categoryId } : {}),
      ...(params?.status ? { status: params.status } : {}),
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 25,
    },
  });

  const { rows, meta } = extractCollectionAndMeta(data, outerMeta, [
    "items",
    "balances",
  ]);
  const items = rows.map(normalizeBalanceRow);

  const parsedMeta: BalanceSummaryMeta = {
    total: toNum(meta.total, items.length),
    totalStockValue: toNum(
      meta.totalStockValue,
      items.reduce((acc, r) => acc + r.stockValue, 0),
    ),
    belowReorder: toNum(
      meta.belowReorder,
      items.filter((r) => r.status === "reorder").length,
    ),
    atZero: toNum(
      meta.atZero,
      items.filter((r) => r.status === "zero" || r.balance === 0).length,
    ),
  };

  return { items, meta: parsedMeta };
}
