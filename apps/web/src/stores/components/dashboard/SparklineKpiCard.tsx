import { Link } from "react-router";
import { cn } from "@/lib/utils";
import { KPI_ICON_MAP, type KpiMetric } from "../data/dashboard-kpis";
import { KpiIconBadge } from "./KpiIconBadge";
import { TrendIndicator } from "./TrendIndicator";

export interface SparklineKpiCardProps {
  metric: KpiMetric;
  className?: string;
}

export const SparklineKpiCard = ({
  metric,
  className,
}: SparklineKpiCardProps) => {
  const points = metric.sparkline ?? [];
  const maxVal = points.length > 0 ? Math.max(...points, 1) : 1;
  const Icon = KPI_ICON_MAP[metric.id];

  return (
    <Link
      to={metric.to}
      aria-label={`${metric.label}: ${metric.value}. ${metric.description}`}
      className={cn(
        "group flex flex-col justify-between rounded-md border border-border bg-card p-4 transition-colors hover:border-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <KpiIconBadge icon={Icon} size="sm" />
          <span className="line-clamp-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
            {metric.label}
          </span>
        </div>

        {metric.trend && (
          <TrendIndicator
            value={metric.trend.value}
            direction={metric.trend.direction}
            tone={metric.trend.tone}
          />
        )}
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <span className="block text-2xl font-bold tracking-tight text-foreground">
            {metric.value}
          </span>
          {metric.secondaryNote && (
            <span className="text-xs text-muted-foreground">
              {metric.secondaryNote}
            </span>
          )}
        </div>

        {/* Inline div sparkline with final day highlighted in yellow */}
        {points.length > 0 && (
          <div aria-hidden="true" className="flex h-8 items-end gap-1">
            {points.map((val, idx) => {
              const heightPercent = Math.max(
                Math.round((val / maxVal) * 100),
                18,
              );
              const isLast = idx === points.length - 1;
              return (
                <span
                  key={idx}
                  style={{ height: `${heightPercent}%` }}
                  className={cn(
                    "w-1.5 rounded-md transition-colors",
                    isLast
                      ? "bg-amber-300 dark:bg-amber-400"
                      : "bg-muted group-hover:bg-muted-foreground/30",
                  )}
                />
              );
            })}
          </div>
        )}
      </div>
    </Link>
  );
};
