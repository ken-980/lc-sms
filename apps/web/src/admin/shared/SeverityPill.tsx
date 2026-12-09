/**
 * @file SeverityPill.tsx
 * @description Displays security event severity with icon + explicit text + tone.
 */

import { AlertOctagon, AlertTriangle, Info, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SeverityLevel } from "../types/admin-dashboard.types";

const SEVERITY_CONFIG: Record<
  SeverityLevel,
  { label: string; classes: string; icon: typeof Info }
> = {
  critical: {
    label: "Critical",
    classes: "bg-destructive/15 text-destructive border border-destructive/40",
    icon: AlertOctagon,
  },
  high: {
    label: "High",
    classes: "bg-destructive/10 text-destructive border border-destructive/25",
    icon: ShieldAlert,
  },
  medium: {
    label: "Medium",
    classes:
      "bg-warning/20 text-warning-foreground dark:text-warning border border-warning/40",
    icon: AlertTriangle,
  },
  low: {
    label: "Low",
    classes: "bg-muted text-muted-foreground border border-border",
    icon: Info,
  },
};

export interface SeverityPillProps {
  severity: SeverityLevel;
  className?: string;
}

/**
 * Renders a security severity pill with an explicit label and icon.
 */
export function SeverityPill({ severity, className }: SeverityPillProps) {
  const cfg = SEVERITY_CONFIG[severity];
  const Icon = cfg.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        cfg.classes,
        className,
      )}
    >
      <Icon aria-hidden="true" className="h-3.5 w-3.5" />
      <span>{cfg.label}</span>
    </span>
  );
}
