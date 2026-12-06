import { Link } from "react-router";
import type { LucideIcon } from "lucide-react";
import {
  FileEdit,
  Clock,
  CheckCircle2,
  PackageCheck,
  XCircle,
  ClipboardCheck,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/utils";

import type {
  DepartmentKpiIconKey,
  DepartmentKpiMetric,
} from "@/departments/types/department-dashboard.types";
import { KpiIconBadge } from "./KpiIconBadge";
import { TrendIndicator } from "./TrendIndicator";

const KPI_ICONS: Record<DepartmentKpiIconKey, LucideIcon> = {
  draft: FileEdit,
  pending: Clock,
  approved: CheckCircle2,
  issued: PackageCheck,
  rejected: XCircle,
  "awaiting-approval": ClipboardCheck,
  "avg-time": Timer,
};

export interface KpiCardProps {
  metric: DepartmentKpiMetric;
  variant?: "compact" | "prominent";
  showSparkline?: boolean;
  className?: string;
}

export function KpiCard({
  metric,
  variant = "compact",
  showSparkline = false,
  className,
}: KpiCardProps) {
  const Icon = KPI_ICONS[metric.iconKey];
  const isProminent = variant === "prominent";
  const points = showSparkline ? (metric.sparkline ?? []) : [];
  const maxVal = points.length > 0 ? Math.max(...points, 1) : 1;

  return (
    <Link
      to={metric.to}
      aria-label={`${metric.label}: ${metric.value}. ${metric.description}`}
      className={cn(
        "group flex flex-col justify-between rounded-md border bg-card transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isProminent ? "p-5" : "p-4",
        metric.emphasized
          ? "border-destructive/45 bg-destructive/3 hover:border-destructive/75"
          : "border-border hover:border-foreground/25",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <KpiIconBadge icon={Icon} size={isProminent ? "md" : "sm"} />
          <span
            className={cn(
              "line-clamp-1 font-medium transition-colors",
              isProminent
                ? "text-sm text-foreground"
                : "text-xs text-muted-foreground group-hover:text-foreground",
            )}
          >
            {metric.label}
          </span>
        </div>

        {metric.emphasized && (
          <span className="shrink-0 rounded-md bg-destructive/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-destructive">
            Priority
          </span>
        )}
      </div>

      {isProminent && (
        <p className="mt-2 line-clamp-1 text-xs text-muted-foreground">
          {metric.description}
        </p>
      )}

      <div
        className={cn(
          "flex items-end justify-between gap-2",
          isProminent ? "mt-5" : "mt-4",
        )}
      >
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              "font-bold tracking-tight text-foreground",
              isProminent ? "text-3xl" : "text-2xl",
            )}
          >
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

        {points.length > 0 ? (
          <div aria-hidden="true" className="flex h-7 items-end gap-1">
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
                      ? "bg-highlight"
                      : "bg-muted group-hover:bg-muted-foreground/30",
                  )}
                />
              );
            })}
          </div>
        ) : (
          metric.secondaryNote && (
            <span className="truncate text-xs text-muted-foreground">
              {metric.secondaryNote}
            </span>
          )
        )}
      </div>
    </Link>
  );
}
