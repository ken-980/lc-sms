/**
 * @file BarChart.tsx
 * @description Pure CSS/Tailwind vertical bar chart with one highlighted yellow bar and dotted average line.
 */

import { cn } from "@/lib/utils";
import type { BarChartPoint } from "../types/admin-dashboard.types";

export interface BarChartProps {
  points: BarChartPoint[];
  average: number;
  unitLabel?: string;
  className?: string;
}

/**
 * Renders a vertical bar chart using rounded-md bars, yellow highlight on the key column, and a dotted average reference.
 */
export function BarChart({
  points,
  average,
  unitLabel = "",
  className,
}: BarChartProps) {
  const maxPoint = Math.max(...points.map((p) => p.value), average, 1);
  const avgTopPercent = Math.max(
    8,
    Math.min(92, 100 - (average / maxPoint) * 100),
  );

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>7-day window{unitLabel ? ` (${unitLabel})` : ""}</span>
        <span className="font-medium text-foreground">
          Avg: {average} {unitLabel}
        </span>
      </div>

      <div className="relative flex h-44 items-end justify-between gap-2 rounded-md border border-border bg-background/60 px-3 pt-6 pb-2">
        {/* Dotted average line */}
        <div
          style={{ top: `${avgTopPercent}%` }}
          className="pointer-events-none absolute right-2 left-2 z-10 flex items-center border-t border-dotted border-foreground/50"
        >
          <span className="-mt-5 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-foreground">
            Avg {average}
          </span>
        </div>

        {points.map((point) => {
          const heightPercent = Math.max(
            6,
            Math.round((point.value / maxPoint) * 100),
          );
          return (
            <div
              key={point.id}
              className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
            >
              <span className="text-[11px] font-medium text-foreground">
                {point.value}
              </span>
              <div className="flex h-28 w-full items-end justify-center">
                <div
                  style={{ height: `${heightPercent}%` }}
                  title={`${point.label}: ${point.value}`}
                  className={cn(
                    "w-full max-w-7 rounded-md transition-all",
                    point.highlighted
                      ? "bg-highlight text-highlight-foreground"
                      : "bg-primary/80",
                  )}
                />
              </div>
              <span className="text-[11px] text-muted-foreground">
                {point.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
