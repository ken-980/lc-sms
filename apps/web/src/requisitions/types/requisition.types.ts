/**
 * @file requisition.types.ts
 * @description TypeScript interfaces and types for departmental requisitions, items, and workflow states.
 */

export type RequisitionStatus =
  | "DRAFT"
  | "PENDING_HEAD_APPROVAL"
  | "RETURNED_BY_HEAD"
  | "REJECTED_BY_HEAD"
  | "APPROVED"
  | "PENDING_STORES_VERIFICATION"
  | "PROCESSING"
  | "PARTIALLY_ISSUED"
  | "FULLY_ISSUED"
  | "AWAITING_COLLECTION"
  | "COLLECTED"
  | "CANCELLED";

export interface ItemMaster {
  id: string;
  code: string;
  name: string;
  description: string;
  category: {
    id: string;
    code: string;
    name: string;
  };
  unitOfMeasure: {
    id: string;
    code: string;
    name: string;
    allowsDecimals: boolean;
  };
}

export interface RequisitionItemInput {
  itemId: string;
  quantity: number;
  worksOrderNo?: string;
  remarks?: string;
}

export interface RequisitionItemDetail extends RequisitionItemInput {
  id: string;
  item: ItemMaster;
  quantitySupplied?: number;
  shortfallReason?: string;
  notes?: string;
  ledgerFolio?: string;
}

export interface RequisitionHistoryEvent {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  note?: string;
  createdAt: string;
}

export interface RequisitionSignature {
  signerName: string;
  signerRank: string;
  signedAt: string;
  signatureUrl?: string;
}

export interface Requisition {
  id: string;
  referenceNo: string;
  departmentId: string;
  departmentName: string;
  stationName: string;
  purpose: string;
  requiredDate: string;
  status: RequisitionStatus;
  requesterId: string;
  requesterName: string;
  requesterRank: string;
  headApprovalNote?: string;
  items: RequisitionItemDetail[];
  history: RequisitionHistoryEvent[];
  signatures: {
    requester?: RequisitionSignature;
    head?: RequisitionSignature;
    storekeeper?: RequisitionSignature;
  };
  createdAt: string;
  updatedAt: string;
}
