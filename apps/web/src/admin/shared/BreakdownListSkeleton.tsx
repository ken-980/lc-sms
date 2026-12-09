/**
 * @file BreakdownListSkeleton.tsx
 * @description Dimension-matched loading skeleton for BreakdownList.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface BreakdownListSkeletonProps {
  rows?: number;
  className?: string;
}

/**
 * Renders a skeleton matching BreakdownList rows.
 */
export function BreakdownListSkeleton({
  rows = 4,
  className,
}: BreakdownListSkeletonProps) {
  return (
    <div aria-hidden="true" className={cn("space-y-3.5", className)}>
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Skeleton className="h-3.5 w-28 rounded-md" />
            <Skeleton className="h-3.5 w-14 rounded-md" />
          </div>
          <Skeleton className="h-2 w-full rounded-md" />
        </div>
      ))}
    </div>
  );
}
