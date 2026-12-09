/**
 * @file PriorityKpiCard.tsx
 * @description Prominent KPI tile with segmented progress bar and review link for Variation B.
 */

import { ArrowUpRight } from "lucide-react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";
import type { PriorityKpiMetricItem } from "../types/admin-dashboard.types";
import { KpiIconBadge } from "./KpiIconBadge";
import { SegmentedProgress } from "./SegmentedProgress";
import { TrendIndicator } from "./TrendIndicator";

export interface PriorityKpiCardProps {
  metric: PriorityKpiMetricItem;
  className?: string;
}

/**
 * Renders a high-emphasis KPI card with a segmented progress bar and review action link.
 */
export function PriorityKpiCard({ metric, className }: PriorityKpiCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-card p-5 text-card-foreground shadow-xs",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <KpiIconBadge iconKey={metric.iconKey} size="md" />
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {metric.label}
            </h3>
            <p className="text-xs text-muted-foreground">
              {metric.secondaryNote}
            </p>
          </div>
        </div>

        <Link
          to={metric.to}
          className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>{metric.actionLabel}</span>
          <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <span className="text-3xl font-bold tracking-tight text-foreground">
          {metric.value}
        </span>
        {metric.trend ? <TrendIndicator trend={metric.trend} /> : null}
      </div>

      <div className="mt-4 space-y-1.5">
        <SegmentedProgress
          current={metric.progressCurrent}
          total={metric.progressTotal}
          label={`${metric.label} progress`}
        />
        <div className="flex justify-end text-xs text-muted-foreground">
          <span>
            {metric.progressCurrent} of {metric.progressTotal}
          </span>
        </div>
      </div>
    </div>
  );
}
