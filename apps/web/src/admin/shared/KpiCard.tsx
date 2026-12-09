/**
 * @file KpiCard.tsx
 * @description Compact KPI tile with circular yellow icon badge, metric figure, trend, and secondary note.
 */

import { Link } from "react-router";
import { cn } from "@/lib/utils";
import type { KpiMetricItem } from "../types/admin-dashboard.types";
import { KpiIconBadge } from "./KpiIconBadge";
import { TrendIndicator } from "./TrendIndicator";

export interface KpiCardProps {
  metric: KpiMetricItem;
  className?: string;
}

/**
 * Renders a standard KPI card linking to its corresponding administrative view.
 */
export function KpiCard({ metric, className }: KpiCardProps) {
  return (
    <Link
      to={metric.to}
      className={cn(
        "group flex flex-col justify-between rounded-md border border-border bg-card p-4 text-card-foreground shadow-xs transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <div className="flex items-center gap-2.5">
        <KpiIconBadge iconKey={metric.iconKey} size="sm" />
        <span className="line-clamp-1 text-xs font-medium text-muted-foreground group-hover:text-foreground">
          {metric.label}
        </span>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold tracking-tight text-foreground">
          {metric.value}
        </span>
        {metric.trend ? <TrendIndicator trend={metric.trend} /> : null}
      </div>

      <div className="mt-2 flex justify-end">
        <span className="text-right text-xs text-muted-foreground">
          {metric.secondaryNote}
        </span>
      </div>
    </Link>
  );
}
