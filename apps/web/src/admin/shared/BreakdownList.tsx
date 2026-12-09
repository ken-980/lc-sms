/**
 * @file BreakdownList.tsx
 * @description Plain-div breakdown list with proportional horizontal bars (no charting library).
 */

import { cn } from "@/lib/utils";
import type { BreakdownEntry } from "../types/admin-dashboard.types";

export interface BreakdownListProps {
  items: BreakdownEntry[];
  className?: string;
}

/**
 * Renders a ranked breakdown of counts and shares using plain HTML/Tailwind divs.
 */
export function BreakdownList({ items, className }: BreakdownListProps) {
  return (
    <div className={cn("space-y-3.5", className)}>
      {items.map((entry) => {
        const safeTotal = entry.total > 0 ? entry.total : 1;
        const pct = Math.max(
          0,
          Math.min(100, Math.round((entry.count / safeTotal) * 100)),
        );

        return (
          <div key={entry.id} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <div className="min-w-0">
                <span className="font-medium text-foreground">
                  {entry.label}
                </span>
                {entry.subtitle ? (
                  <span className="ml-2 text-muted-foreground">
                    {entry.subtitle}
                  </span>
                ) : null}
              </div>
              <span className="shrink-0 font-semibold text-foreground">
                {entry.count}{" "}
                <span className="font-normal text-muted-foreground">
                  ({pct}%)
                </span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-md bg-muted">
              <div
                style={{ width: `${pct}%` }}
                className="h-full rounded-md bg-primary transition-all"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
