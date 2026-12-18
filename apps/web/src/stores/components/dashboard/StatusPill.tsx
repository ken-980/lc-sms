import { cn } from "@/lib/utils";
import type { MovementStatus } from "../data/dashboard-kpis";

export type StatusTone =
  | "success"
  | "warning"
  | "destructive"
  | "neutral"
  | "info";

export interface StatusPillProps {
  status?: MovementStatus;
  label?: string;
  tone?: StatusTone;
  className?: string;
}

const STATUS_STYLES: Record<StatusTone, string> = {
  success: "bg-success/15 text-success border border-success/30",
  warning:
    "bg-warning/20 text-warning-foreground dark:text-warning border border-warning/40",
  destructive:
    "bg-destructive/15 text-destructive border border-destructive/35",
  info: "bg-accent text-accent-foreground border border-border",
  neutral: "bg-muted text-muted-foreground border border-border",
};

const MOVEMENT_TONES: Record<MovementStatus, StatusTone> = {
  Completed: "success",
  Verified: "info",
  Pending: "warning",
  Flagged: "destructive",
};

export const StatusPill = ({
  status,
  label,
  tone,
  className,
}: StatusPillProps) => {
  const displayLabel = label ?? status;
  if (displayLabel === undefined) return null;

  const resolvedTone =
    tone ?? (status ? MOVEMENT_TONES[status] : "neutral");

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-medium",
        STATUS_STYLES[resolvedTone],
        className,
      )}
    >
      {displayLabel}
    </span>
  );
};
