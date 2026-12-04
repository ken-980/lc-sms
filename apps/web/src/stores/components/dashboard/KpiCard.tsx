import { Link } from "react-router";
import { cn } from "@/lib/utils";
import { KpiIconBadge } from "./KpiIconBadge";
import { TrendIndicator } from "./TrendIndicator";
import { KPI_ICON_MAP, type KpiMetric } from "../data/dashboard-kpis";

export interface KpiCardProps {
  metric: KpiMetric;
  className?: string;
}
export const KpiCard = ({ metric, className }: KpiCardProps) => {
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
      {/* Top Row: Circular yellow icon badge + muted label */}
      <div className="flex items-center gap-2.5">
        <KpiIconBadge icon={Icon} size="sm" />
        <span className="line-clamp-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
          {metric.label}
        </span>
      </div>

      {/* Bottom Row: Large bold number + inline trend on left, muted note on right */}
      <div className="mt-4 flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold tracking-tight text-foreground">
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
          <span className="truncate text-xs text-muted-foreground">
            {metric.secondaryNote}
          </span>
        )}
      </div>
    </Link>
  );
};
