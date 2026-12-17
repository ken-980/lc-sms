/**
 * @file StatusPill.tsx
 * @description Status badge pairing semantic tinting with explicit text labels.
 */

import { cn } from "@/lib/utils";
import type { StatusTone } from "../types/admin-dashboard.types";

const STATUS_STYLES: Record<StatusTone, string> = {
  success: "bg-success/15 text-success border border-success/30",
  warning:
    "bg-warning/20 text-warning-foreground dark:text-warning border border-warning/40",
  destructive:
    "bg-destructive/15 text-destructive border border-destructive/35",
  info: "bg-accent text-accent-foreground border border-border",
  neutral: "bg-muted text-muted-foreground border border-border",
};

export interface StatusPillProps {
  label?: string;
  tone?: StatusTone;
  className?: string;
}

/**
 * Renders a rounded-md status label with accessible text and non-color-only styling.
 */
export function StatusPill({
  label,
  tone = "neutral",
  className,
}: StatusPillProps) {
  if (label === undefined) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        STATUS_STYLES[tone],
        className,
      )}
    >
      {label}
    </span>
  );
}
