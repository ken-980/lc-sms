/**
 * Placeholder requisition status constant.
 * Replace with your backend Prisma/API enum when available.
 */
export const REQUISITION_STATUS = {
  DRAFT: "DRAFT",
  PENDING_APPROVAL: "PENDING_APPROVAL",
  APPROVED: "APPROVED",
  ISSUED: "ISSUED",
  REJECTED: "REJECTED",
} as const;

export type RequisitionStatus =
  (typeof REQUISITION_STATUS)[keyof typeof REQUISITION_STATUS];

export type DashboardRole = "HEAD" | "STAFF";

export type TrendDirection = "up" | "down" | "neutral";
export type TrendTone = "positive" | "negative" | "neutral";

export type DepartmentKpiIconKey =
  | "draft"
  | "pending"
  | "approved"
  | "issued"
  | "rejected"
  | "awaiting-approval"
  | "avg-time";

export interface DepartmentKpiTrend {
  value: string;
  direction: TrendDirection;
  tone: TrendTone;
}

export interface DepartmentKpiMetric {
  id: string;
  label: string;
  description: string;
  value: string | number;
  iconKey: DepartmentKpiIconKey;
  to: string;
  emphasized?: boolean;
  trend?: DepartmentKpiTrend;
  secondaryNote?: string;
  sparkline?: number[];
}

export interface RequisitionRow {
  id: string;
  reference: string;
  summary: string;
  itemCount: number;
  date: string;
  status: RequisitionStatus;
}

export interface StaffAttentionItem {
  id: string;
  reference: string;
  title: string;
  kind: "REJECTED" | "DRAFT";
  note: string;
  updatedAt: string;
  to: string;
}

export interface ApprovalQueueRow {
  id: string;
  reference: string;
  requester: {
    name: string;
    roleTitle: string;
    avatarUrl?: string;
  };
  summary: string;
  itemCount: number;
  submittedDate: string;
  ageLabel: string;
  /** Used to enforce oldest-first sorting */
  ageHours: number;
  to: string;
}

export interface ActivityChartPoint {
  label: string;
  count: number;
  isHighlighted?: boolean;
}

export interface TopRequesterRow {
  id: string;
  name: string;
  roleTitle: string;
  avatarUrl?: string;
  requisitionCount: number;
  issuedCount: number;
}
