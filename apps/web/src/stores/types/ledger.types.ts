/**
 * @file ledger.types.ts
 * @description TypeScript types for Stores Ledger folios, entries, balances, and pagination metadata.
 */

export type FolioStockStatus = "in_stock" | "zero" | "below_reorder" | string;

export type BalanceRowStatus = "ok" | "reorder" | "zero" | string;

export type LedgerEntryType =
  | "RECEIPT"
  | "ISSUE"
  | "RETURN"
  | "ADJUSTMENT"
  | "OPENING_BALANCE"
  | string;

export type LedgerSortField = "folio" | "name" | "balance" | "lastMovement";

export interface FolioRow {
  folioId: string;
  folioNumber: string;
  itemCode: string;
  itemName: string;
  categoryName: string;
  unitSymbol: string;
  balance: number;
  averageUnitCost: number;
  stockValue: number;
  lastMovementAt: string | null;
  reorderLevel?: number | null;
  status: FolioStockStatus;
}

export interface FolioListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  totalStockValue: number;
}

export interface FolioListResponse {
  items: FolioRow[];
  meta: FolioListMeta;
}

export interface FolioStationInfo {
  id: string;
  code: string;
  name: string;
}

export interface FolioItemInfo {
  id: string;
  code: string;
  name: string;
  categoryName: string;
}

export interface FolioHeader {
  folioId: string;
  folioNumber: string;
  item: FolioItemInfo;
  unitSymbol: string;
  station: FolioStationInfo;
  balance: number;
  averageUnitCost: number;
  stockValue: number;
  maximumStock?: number | null;
  minimumStock?: number | null;
  reorderLevel?: number | null;
}

export interface LedgerEntry {
  id: string;
  date: string;
  type: LedgerEntryType;
  reference: string;
  particulars: string;
  purpose: string;
  quantityIn: number;
  quantityOut: number;
  quantity: number;
  direction?:
    | "receipt"
    | "issue"
    | "return"
    | "adjustment"
    | "opening"
    | string;
  balanceAfter: number;
  unitCost: number | null;
  totalValue: number | null;
  signatureInitials: string | null;
  sivId: string | null;
  srvId: string | null;
  createdById?: string | null;
  createdAt: string;
  isReversed: boolean;
}

export interface LedgerPageMeta {
  nextCursor: string | null;
  hasMore: boolean;
  openingBalance: number | null;
  totalReceipts: number;
  totalIssues: number;
  closingBalance: number | null;
  sequenceVerified: boolean;
  unverifiedCount?: number;
}

export interface LedgerEntriesResponse {
  entries: LedgerEntry[];
  meta: LedgerPageMeta;
}

export interface BalanceRow {
  folioId?: string | null;
  itemCode: string;
  itemName: string;
  categoryName: string;
  unitSymbol: string;
  balance: number;
  reorderLevel: number | null;
  status: BalanceRowStatus;
  averageUnitCost: number;
  stockValue: number;
}

export interface BalanceSummaryMeta {
  total: number;
  totalStockValue: number;
  belowReorder: number;
  atZero: number;
}

export interface BalanceSummaryResponse {
  items: BalanceRow[];
  meta: BalanceSummaryMeta;
}
