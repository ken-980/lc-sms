import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { KPI_ICON_MAP, type KpiMetric } from "../data/dashboard-kpis";
import { KpiIconBadge } from "./KpiIconBadge";
import { TrendIndicator } from "./TrendIndicator";
import { SegmentedProgress } from "./SegmentedProgress";

export interface PriorityKpiCardProps {
  metric: KpiMetric;
  className?: string;
}

export const PriorityKpiCard = ({
  metric,
  className,
}: PriorityKpiCardProps) => {
  const Icon = KPI_ICON_MAP[metric.id];

  return (
    <div
      className={cn(
        "flex flex-col justify-between rounded-md border border-border bg-card p-5",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <KpiIconBadge icon={Icon} size="md" />
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {metric.label}
            </h3>
            <p className="text-xs text-muted-foreground">
              {metric.description}
            </p>
          </div>
        </div>

        <Link
          to={metric.to}
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>Review now</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <span className="text-3xl font-bold tracking-tight text-foreground">
            {metric.value}
          </span>
          {metric.trend && (
            <TrendIndicator
              value={metric.trend.value}
              direction={metric.trend.direction}
              tone={metric.trend.tone}
            />
          )}
        </div>

        {metric.secondaryNote && (
          <span className="text-xs text-muted-foreground">
            {metric.secondaryNote}
          </span>
        )}
      </div>

      {metric.progress && (
        <div className="mt-4 space-y-1.5">
          <SegmentedProgress
            completed={metric.progress.completed}
            total={metric.progress.total}
            label={metric.progress.caption}
          />
          <p className="text-xs text-muted-foreground">
            {metric.progress.caption}
          </p>
        </div>
      )}
    </div>
  );
};
