/**
 * @file BarChartSkeleton.tsx
 * @description Dimension-matched loading skeleton for BarChart.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface BarChartSkeletonProps {
  className?: string;
}

/**
 * Renders a skeleton matching BarChart dimensions.
 */
export function BarChartSkeleton({ className }: BarChartSkeletonProps) {
  return (
    <div aria-hidden="true" className={cn("space-y-3", className)}>
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-24 rounded-md" />
        <Skeleton className="h-3.5 w-20 rounded-md" />
      </div>
      <div className="flex h-44 items-end justify-between gap-2 rounded-md border border-border bg-background/60 px-3 pt-6 pb-2">
        {Array.from({ length: 7 }, (_, idx) => (
          <div
            key={idx}
            className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
          >
            <Skeleton className="h-3 w-5 rounded-md" />
            <Skeleton className="h-24 w-full max-w-7 rounded-md" />
            <Skeleton className="h-3 w-7 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}
