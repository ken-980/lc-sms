import {
  ClipboardCheck,
  PackageCheck,
  PackageOpen,
  AlertTriangle,
  Undo2,
  Trash2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type TrendDirection = "up" | "down" | "neutral";
export type TrendTone = "positive" | "negative" | "neutral";

export type KpiId =
  | "pending-verifications"
  | "ready-to-issue"
  | "issues-today"
  | "low-stock-items"
  | "pending-returns"
  | "pending-disposals";

export const KPI_ICON_MAP: Record<KpiId, LucideIcon> = {
  "pending-verifications": ClipboardCheck,
  "ready-to-issue": PackageCheck,
  "issues-today": PackageOpen,
  "low-stock-items": AlertTriangle,
  "pending-returns": Undo2,
  "pending-disposals": Trash2,
};

export interface KpiMetric {
  id: KpiId;
  label: string;
  description: string;
  value: number;
  to: string;
  trend?: {
    value: string;
    direction: TrendDirection;
    tone: TrendTone;
  };
  secondaryNote?: string;
  progress?: {
    completed: number;
    total: number;
    caption: string;
  };
  sparkline?: number[];
}

export type MovementType =
  | "Receipt"
  | "Issue"
  | "Return"
  | "Transfer"
  | "Disposal";

export type MovementStatus = "Completed" | "Verified" | "Pending" | "Flagged";

export interface StockMovement {
  id: string;
  reference: string;
  requestedBy: {
    name: string;
    department: string;
    avatarUrl?: string;
  };
  item: string;
  type: MovementType;
  quantity: string;
  date: string;
  status: MovementStatus;
}

export interface FulfilmentDay {
  day: string;
  count: number;
  isHighlighted?: boolean;
}

export interface LowStockAttentionItem {
  id: string;
  sku: string;
  name: string;
  quantityLeft: number;
  reorderLevel: number;
  unit: string;
  to: string;
}

export interface QuickActionItem {
  id: QuickActionId;
  label: string;
  to: string;
  variant?: "default" | "outline";
}

export type QuickActionId =
  | "qa-verify"
  | "qa-issue"
  | "qa-return"
  | "qa-disposal";

export const QUICK_ACTION_ICON_MAP: Record<QuickActionId, LucideIcon> = {
  "qa-verify": ClipboardCheck,
  "qa-issue": PackageOpen,
  "qa-return": Undo2,
  "qa-disposal": Trash2,
};

export const STOREKEEPER_KPIS: KpiMetric[] = [
  {
    id: "pending-verifications",
    label: "Pending Verifications",
    description: "Requisitions awaiting store verification",
    value: 14,
    to: "/storekeeper/requisitions/verification",
    trend: {
      value: "16%",
      direction: "up",
      tone: "negative",
    },
    secondaryNote: "+4 added today",
    progress: {
      completed: 18,
      total: 32,
      caption: "18 of 32 verified today",
    },
    sparkline: [7, 9, 8, 11, 10, 12, 14],
  },
  {
    id: "ready-to-issue",
    label: "Ready to Issue",
    description: "Verified requisitions awaiting issue",
    value: 9,
    to: "/storekeeper/requisitions/issues",
    trend: {
      value: "8%",
      direction: "down",
      tone: "positive",
    },
    secondaryNote: "3 urgent",
    progress: {
      completed: 21,
      total: 30,
      caption: "21 of 30 dispatched today",
    },
    sparkline: [14, 13, 12, 11, 12, 10, 9],
  },
  {
    id: "issues-today",
    label: "Issues Today",
    description: "Items or vouchers issued today",
    value: 27,
    to: "/storekeeper/requisitions/issues",
    trend: {
      value: "12%",
      direction: "up",
      tone: "positive",
    },
    secondaryNote: "+6 vs avg",
    sparkline: [16, 19, 18, 22, 21, 24, 27],
  },
  {
    id: "low-stock-items",
    label: "Low-Stock Items",
    description: "Items at or below reorder level",
    value: 11,
    to: "/storekeeper/inventory",
    trend: {
      value: "2%",
      direction: "up",
      tone: "negative",
    },
    secondaryNote: "4 critical",
    sparkline: [8, 7, 9, 8, 10, 10, 11],
  },
  {
    id: "pending-returns",
    label: "Pending Returns",
    description: "Returns awaiting inspection or processing",
    value: 5,
    to: "/storekeeper/stock",
    trend: {
      value: "0%",
      direction: "neutral",
      tone: "neutral",
    },
    secondaryNote: "+1 today",
    sparkline: [4, 5, 4, 6, 5, 5, 5],
  },
  {
    id: "pending-disposals",
    label: "Pending Disposals",
    description: "Disposal requests awaiting action",
    value: 3,
    to: "/storekeeper/disposal",
    trend: {
      value: "25%",
      direction: "down",
      tone: "positive",
    },
    secondaryNote: "1 scheduled",
    sparkline: [6, 5, 7, 5, 4, 4, 3],
  },
];

export const RECENT_STOCK_MOVEMENTS: StockMovement[] = [
  {
    id: "mov-1",
    reference: "REQ-2026-0418",
    requestedBy: {
      name: "Kwame Mensah",
      department: "Survey & Mapping",
    },
    item: "A4 Bond Paper (80gsm)",
    type: "Issue",
    quantity: "20 Reams",
    date: "04 Dec 2026",
    status: "Completed",
  },
  {
    id: "mov-2",
    reference: "REQ-2026-0419",
    requestedBy: {
      name: "Abena Osei",
      department: "Land Valuation",
    },
    item: "HP 85A Black Toner Cartridge",
    type: "Issue",
    quantity: "4 Units",
    date: "04 Dec 2026",
    status: "Verified",
  },
  {
    id: "mov-3",
    reference: "RET-2026-0092",
    requestedBy: {
      name: "Kofi Boateng",
      department: "Public & Vested Lands",
    },
    item: "Garmin Handheld GPS Unit",
    type: "Return",
    quantity: "2 Units",
    date: "04 Dec 2026",
    status: "Pending",
  },
  {
    id: "mov-4",
    reference: "REC-2026-0154",
    requestedBy: {
      name: "Efua Darko",
      department: "Central Stores",
    },
    item: "Archival File Folders (Heavy Duty)",
    type: "Receipt",
    quantity: "150 Packs",
    date: "03 Dec 2026",
    status: "Completed",
  },
  {
    id: "mov-5",
    reference: "DSP-2026-0031",
    requestedBy: {
      name: "Yaw Asante",
      department: "IT & Records",
    },
    item: "Damaged Flatbed Scanners",
    type: "Disposal",
    quantity: "3 Units",
    date: "03 Dec 2026",
    status: "Flagged",
  },
  {
    id: "mov-6",
    reference: "TRF-2026-0077",
    requestedBy: {
      name: "Ama Serwaa",
      department: "Regional Annex Store",
    },
    item: "Security Hologram Seals",
    type: "Transfer",
    quantity: "500 Strips",
    date: "02 Dec 2026",
    status: "Completed",
  },
];

export const FULFILMENT_LAST_7_DAYS: FulfilmentDay[] = [
  { day: "Sat", count: 14 },
  { day: "Sun", count: 10 },
  { day: "Mon", count: 22 },
  { day: "Tue", count: 26 },
  { day: "Wed", count: 21 },
  { day: "Thu", count: 34, isHighlighted: true },
  { day: "Fri", count: 27 },
];

export const FULFILMENT_DAILY_AVERAGE = 22;

export const NEEDS_ATTENTION_ITEMS: LowStockAttentionItem[] = [
  {
    id: "att-1",
    sku: "STN-014",
    name: "HP 85A Toner Cartridge",
    quantityLeft: 3,
    reorderLevel: 10,
    unit: "units",
    to: "/storekeeper/inventory",
  },
  {
    id: "att-2",
    sku: "STN-002",
    name: "A4 Bond Paper (80gsm)",
    quantityLeft: 12,
    reorderLevel: 30,
    unit: "reams",
    to: "/storekeeper/inventory",
  },
  {
    id: "att-3",
    sku: "FLD-089",
    name: "Surveyor Field Notebooks",
    quantityLeft: 6,
    reorderLevel: 15,
    unit: "pcs",
    to: "/storekeeper/inventory",
  },
  {
    id: "att-4",
    sku: "ARC-041",
    name: "Official Seal Embossing Labels",
    quantityLeft: 40,
    reorderLevel: 100,
    unit: "sheets",
    to: "/storekeeper/inventory",
  },
];

export const STOREKEEPER_QUICK_ACTIONS: QuickActionItem[] = [
  {
    id: "qa-verify",
    label: "Verify requisition",
    to: "/storekeeper/requisitions/verification",
    variant: "default",
  },
  {
    id: "qa-issue",
    label: "Issue stock",
    to: "/storekeeper/requisitions/issues",
    variant: "outline",
  },
  {
    id: "qa-return",
    label: "Record return",
    to: "/storekeeper/stock",
    variant: "outline",
  },
  {
    id: "qa-disposal",
    label: "Initiate disposal",
    to: "/storekeeper/disposal",
    variant: "outline",
  },
];
