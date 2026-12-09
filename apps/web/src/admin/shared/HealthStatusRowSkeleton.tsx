/**
 * @file HealthStatusRowSkeleton.tsx
 * @description Dimension-matched loading skeleton for HealthStatusRow.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface HealthStatusRowSkeletonProps {
  rows?: number;
  className?: string;
}

/**
 * Renders a skeleton matching HealthStatusRow items.
 */
export function HealthStatusRowSkeleton({
  rows = 4,
  className,
}: HealthStatusRowSkeletonProps) {
  return (
    <div aria-hidden="true" className={cn("divide-y divide-border", className)}>
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
        >
          <div className="space-y-1">
            <Skeleton className="h-3.5 w-24 rounded-md" />
            <Skeleton className="h-3 w-36 rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-3.5 w-12 rounded-md" />
            <Skeleton className="h-6 w-20 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}
