import { cn } from "@/lib/utils";
// import {
//   REQUISITION_STATUS,
//   type RequisitionStatus,
// } from "@/departments/dashboard/types/department-dashboard.types";

import {
  REQUISITION_STATUS,
  type RequisitionStatus,
} from "@/departments/types/department-dashboard.types";

export interface StatusPillProps {
  status: RequisitionStatus;
  className?: string;
}

/** Single mapping between requisition status constant and pill appearance */
export const REQUISITION_STATUS_DISPLAY: Record<
  RequisitionStatus,
  { label: string; className: string }
> = {
  [REQUISITION_STATUS.DRAFT]: {
    label: "Draft",
    className: "bg-muted text-muted-foreground",
  },
  [REQUISITION_STATUS.PENDING_APPROVAL]: {
    label: "Pending Approval",
    className: "bg-warning/20 text-warning-foreground dark:text-warning",
  },
  [REQUISITION_STATUS.APPROVED]: {
    label: "Approved",
    className:
      "bg-sky-500/15 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  },
  [REQUISITION_STATUS.ISSUED]: {
    label: "Issued",
    className: "bg-success/15 text-success",
  },
  [REQUISITION_STATUS.REJECTED]: {
    label: "Rejected",
    className: "bg-destructive/15 text-destructive",
  },
};

export function StatusPill({ status, className }: StatusPillProps) {
  const config = REQUISITION_STATUS_DISPLAY[status];

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium",
        config.className,
        className,
      )}
    >
      {config.label}
    </span>
  );
}
