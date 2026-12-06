import { BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";

import type { ActivityChartPoint } from "@/departments/types/department-dashboard.types";

import { DashboardSection } from "./DashboardSection";

export interface ActivityBarChartProps {
  title: string;
  periodLabel: string;
  points: ActivityChartPoint[];
  average: number;
  className?: string;
}

export function ActivityBarChart({
  title,
  periodLabel,
  points,
  average,
  className,
}: ActivityBarChartProps) {
  const maxCount = Math.max(...points.map((p) => p.count), average, 1);
  const averagePercent = Math.min(Math.round((average / maxCount) * 100), 100);

  return (
    <DashboardSection
      title={title}
      icon={BarChart3}
      className={className}
      rightSlot={
        <span className="rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground">
          {periodLabel}
        </span>
      }
    >
      <div
        role="img"
        aria-label={`${title} (${periodLabel}), averaging ${average} requisitions`}
        className="pt-5"
      >
        <div className="relative flex h-40 items-end justify-between gap-2.5 border-b border-border pb-2">
          <div
            style={{ bottom: `${averagePercent}%` }}
            className="pointer-events-none absolute inset-x-0 z-10 flex items-center border-t border-dashed border-foreground/40"
          >
            <span className="-mt-6 rounded-md bg-foreground px-2 py-0.5 text-[10px] font-semibold text-background">
              Avg {average}
            </span>
          </div>

          {points.map((item) => {
            const heightPercent = Math.max(
              Math.round((item.count / maxCount) * 100),
              12,
            );
            return (
              <div
                key={item.label}
                className="relative flex h-full flex-1 flex-col items-center justify-end"
              >
                {item.isHighlighted && (
                  <span className="mb-1.5 rounded-md bg-foreground px-1.5 py-0.5 text-[10px] font-semibold text-background">
                    {item.count}
                  </span>
                )}

                <div
                  style={{ height: `${heightPercent}%` }}
                  className={cn(
                    "w-full max-w-8.5 rounded-md transition-colors",
                    item.isHighlighted
                      ? "bg-highlight"
                      : "bg-muted hover:bg-muted-foreground/25",
                  )}
                />
              </div>
            );
          })}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2.5">
          {points.map((item) => (
            <span
              key={item.label}
              className={cn(
                "flex-1 text-center text-xs",
                item.isHighlighted
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {item.label}
            </span>
          ))}
        </div>
      </div>
    </DashboardSection>
  );
}
