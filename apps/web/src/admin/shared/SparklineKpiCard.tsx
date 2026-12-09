/**
 * @file SparklineKpiCard.tsx
 * @description KPI card featuring an inline div-based sparkline for Variation C.
 */

import { Link } from "react-router";
import { cn } from "@/lib/utils";
import type { KpiMetricItem } from "../types/admin-dashboard.types";
import { KpiIconBadge } from "./KpiIconBadge";
import { TrendIndicator } from "./TrendIndicator";

export interface SparklineKpiCardProps {
  metric: KpiMetricItem;
  className?: string;
}

/**
 * Renders a KPI card with a mini sparkline made from rounded-md div bars.
 */
export function SparklineKpiCard({ metric, className }: SparklineKpiCardProps) {
  const points =
    metric.sparkline && metric.sparkline.length > 0
      ? metric.sparkline
      : [2, 4, 3, 6, 5, 7];
  const maxVal = Math.max(...points, 1);

  return (
    <Link
      to={metric.to}
      className={cn(
        "group flex flex-col justify-between rounded-md border border-border bg-card p-4 text-card-foreground shadow-xs transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <KpiIconBadge iconKey={metric.iconKey} size="sm" />
          <span className="truncate text-xs font-medium text-muted-foreground group-hover:text-foreground">
            {metric.label}
          </span>
        </div>
        {metric.trend ? <TrendIndicator trend={metric.trend} /> : null}
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <div className="text-2xl font-bold tracking-tight text-foreground">
            {metric.value}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {metric.secondaryNote}
          </div>
        </div>

        <div aria-hidden="true" className="flex h-9 items-end gap-1">
          {points.map((pt, index) => {
            const pct = Math.max(20, Math.round((pt / maxVal) * 100));
            const isLast = index === points.length - 1;
            return (
              <span
                key={index}
                style={{ height: `${pct}%` }}
                className={cn(
                  "w-1.5 rounded-md transition-colors",
                  isLast ? "bg-primary" : "bg-muted",
                )}
              />
            );
          })}
        </div>
      </div>
    </Link>
  );
}
