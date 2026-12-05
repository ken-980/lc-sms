import { cn } from "@/lib/utils";
import type { MovementStatus } from "../data/dashboard-kpis";

export interface StatusPillProps {
  status: MovementStatus;
  className?: string;
}

const STATUS_STYLES: Record<MovementStatus, string> = {
  Completed: " bg-success/15 text-success",
  Verified: "bg-sky-500/15 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300",
  Pending: "bg-warning/20 text-warning-foreground dark:text-warning",
  Flagged: "bg-destructive/15 text-destructive",
};

export const StatusPill = ({ status, className }: StatusPillProps) => {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium",
        STATUS_STYLES[status],
        className,
      )}
    >
      {status}
    </span>
  );
};
