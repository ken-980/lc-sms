/**
 * @file stock.types.ts
 * @description Types for Item Master, unit conversions, categories, UoMs, Contracts, and StoredDocuments.
 */

export interface ItemCategory {
  id: string;
  name: string;
  code?: string | null;
}

export interface UnitOfMeasure {
  id: string;
  name: string;
  symbol: string;
  code?: string;
  allowsDecimals?: boolean;
  isActive?: boolean;
}

export interface ItemConversion {
  id?: string;
  fromUnitId: string;
  fromUnitSymbol?: string;
  fromUnitName?: string;
  toBaseFactor: number; // e.g., 1 box = 5 reams -> 5
}

export interface StoreItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  categoryId: string;
  categoryName?: string;
  baseUnitId: string;
  baseUnitSymbol?: string;
  baseUnitName?: string;
  isActive?: boolean;
  conversions?: ItemConversion[];
}

export type ContractStatus =
  | "ACTIVE"
  | "CLOSED"
  | "CANCELLED"
  | "COMPLETED"
  | string;

export interface ContractLine {
  id?: string;
  itemId: string;
  itemCode?: string;
  itemName?: string;
  unitId?: string;
  unitSymbol?: string;
  orderedQuantity: number;
  receivedQuantity?: number;
  remainingQuantity?: number;
  unitPrice: number;
  lineTotal?: number;
}

export type DocumentKind =
  | "CONTRACT"
  | "AWARD_LETTER"
  | "TAX_INVOICE"
  | "DELIVERY_NOTE"
  | "OTHER"
  | string;

export interface StoredDocument {
  id: string;
  kind: DocumentKind;
  pageNumber?: number;
  description?: string | null;
  fileName?: string | null;
  mimeType: string;
  sizeBytes?: number;
  createdAt: string;
}

export interface ContractReceiptSummary {
  id: string;
  srvNumber: string;
  receiptDate: string;
  status: string;
  totalValue?: number;
}

export interface ContractSummary {
  id: string;
  contractNumber: string;
  supplierName: string;
  awardDate?: string | null;
  expiryDate?: string | null;
  status: ContractStatus;
  totalValue?: number;
  hasPhoto?: boolean;
  documentCount?: number;
  createdAt: string;
}

export interface ContractDetail extends ContractSummary {
  notes?: string | null;
  lines: ContractLine[];
  documents: StoredDocument[];
  receipts: ContractReceiptSummary[];
  cancelReason?: string | null;
}

export interface ListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: ListMeta;
}
