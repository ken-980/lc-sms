/**
 * @file HealthStatusRow.tsx
 * @description Renders system service health with explicit status text, icon, and latency.
 */

import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  HealthState,
  SystemHealthEntry,
} from "../types/admin-dashboard.types";

const HEALTH_MAP: Record<
  HealthState,
  { label: string; badgeClass: string; icon: typeof CheckCircle2 }
> = {
  up: {
    label: "Operational",
    badgeClass: "bg-success/15 text-success border border-success/30",
    icon: CheckCircle2,
  },
  degraded: {
    label: "Degraded",
    badgeClass:
      "bg-warning/20 text-warning-foreground dark:text-warning border border-warning/40",
    icon: AlertTriangle,
  },
  down: {
    label: "Down",
    badgeClass:
      "bg-destructive/15 text-destructive border border-destructive/35",
    icon: XCircle,
  },
};

export interface HealthStatusRowProps {
  entries: SystemHealthEntry[];
  className?: string;
}

/**
 * Displays core infrastructure health states using text labels, icons, and latency metrics.
 */
export function HealthStatusRow({ entries, className }: HealthStatusRowProps) {
  return (
    <div className={cn("divide-y divide-border", className)}>
      {entries.map((item) => {
        const cfg = HEALTH_MAP[item.state];
        const Icon = cfg.icon;

        return (
          <div
            key={item.id}
            className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground">
                {item.service}
              </div>
              <div className="truncate text-[11px] text-muted-foreground">
                {item.note}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">
                {item.latencyMs}ms
              </span>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium",
                  cfg.badgeClass,
                )}
              >
                <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{cfg.label}</span>
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
