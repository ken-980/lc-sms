/**
 * @file ledger-entry-details.types.ts
 * @description Quantities-only types for GET /api/v1/stores/ledger/entries/:id/details.
 */
import type { LedgerBookType, LedgerEntryType } from "./ledger-book.types";

export interface LedgerActorSignature {
  role: string;
  name: string;
  rank?: string | null;
  signedAt?: string | null;
  imageUrl?: string | null;
}

export interface LedgerEntryBreadcrumb {
  entryId: string;
  bookId: string;
  bookTitle: string;
  ledgerType: LedgerBookType;
  pageNumber: number;
  rowNumber: number;
  articleCode: string;
  articleName: string;
  unitOfQuantity: string;
  entryType: LedgerEntryType;
}

export interface IssueRequisitionLine {
  id: string;
  itemCode: string;
  itemName: string;
  unitSymbol: string;
  requestedQty: number;
}

export interface SivLineDetail {
  id: string;
  itemCode: string;
  itemName: string;
  unitSymbol: string;
  requestedQty: number;
  issuedQty: number;
  nilReason?: string | null;
}

export interface EntryTimelineEvent {
  id: string;
  action: string;
  actorName: string;
  actorRank?: string | null;
  occurredAt: string;
  note?: string | null;
}

export interface IssueEntryDetails {
  kind: "ISSUE";
  breadcrumb: LedgerEntryBreadcrumb;
  requisition: {
    number: string;
    department: string;
    requester: string;
    purpose: string;
    requiredDate?: string | null;
    lines: IssueRequisitionLine[];
    signatures: LedgerActorSignature[];
  };
  siv: {
    number: string;
    issuedAt?: string | null;
    countersignedAt?: string | null;
    lines: SivLineDetail[];
    issuingSignature?: LedgerActorSignature | null;
    countersigningSignature?: LedgerActorSignature | null;
  };
  collectionConfirmation?: {
    collectedBy: string;
    collectedAt: string;
    notes?: string | null;
    signature?: LedgerActorSignature | null;
  } | null;
  timeline: EntryTimelineEvent[];
}

export type IntakePhotoKind =
  | "CONTRACT"
  | "TAX_INVOICE"
  | "DELIVERY_NOTE"
  | "DONATION_LETTER"
  | "ITEM_PHOTO"
  | "OTHER";

export interface IntakePhotoItem {
  id: string;
  kind: IntakePhotoKind;
  pageNumber?: number | null;
  url: string;
  caption?: string | null;
}

export interface IntakeLineDetail {
  id: string;
  itemCode: string;
  itemName: string;
  receiptUnitSymbol: string;
  baseUnitSymbol: string;
  receivedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  rejectionReason?: string | null;
  convertedQty: number;
  batchNumber?: string | null;
  expiryDate?: string | null;
  creditGroup?: string | null;
  creditHead?: string | null;
  creditItem?: string | null;
}

export interface IntakeEntryDetails {
  kind: "INTAKE";
  breadcrumb: LedgerEntryBreadcrumb;
  srv: {
    srvNumber?: string | null;
    source: string;
    receivedFrom: string;
    supplierPhone?: string | null;
    supplierEmail?: string | null;
    supplierTin?: string | null;
    receiptVoucherNumber?: string | null;
    deliveryNoteNumber?: string | null;
    invoiceNumber?: string | null;
    invoiceDate?: string | null;
    onAccountOf?: string | null;
    remarks?: string | null;
    lines: IntakeLineDetail[];
    recorderSignature?: LedgerActorSignature | null;
    verifierSignature?: LedgerActorSignature | null;
    recordedAt?: string | null;
    verifiedAt?: string | null;
    photos: IntakePhotoItem[];
  };
  timeline: EntryTimelineEvent[];
}

export interface MarkerEntryDetails {
  kind: "MARKER";
  breadcrumb: LedgerEntryBreadcrumb;
  actorName: string;
  actorRank?: string | null;
  occurredAt: string;
  ledgerYear: number;
  previousPage: { bookId: string; pageNumber: number } | null;
  nextPage: { bookId: string; pageNumber: number } | null;
}

export type LedgerEntryDetails =
  | IssueEntryDetails
  | IntakeEntryDetails
  | MarkerEntryDetails;
