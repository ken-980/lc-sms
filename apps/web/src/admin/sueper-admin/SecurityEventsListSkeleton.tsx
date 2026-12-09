/**
 * @file SecurityEventsListSkeleton.tsx
 * @description Dimension-matched loading skeleton for SecurityEventsList.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface SecurityEventsListSkeletonProps {
  rows?: number;
  className?: string;
}

/**
 * Renders a skeleton matching SecurityEventsList items.
 */
export function SecurityEventsListSkeleton({
  rows = 3,
  className,
}: SecurityEventsListSkeletonProps) {
  return (
    <div aria-hidden="true" className={cn("divide-y divide-border", className)}>
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Skeleton className="h-5 w-16 rounded-md" />
              <Skeleton className="h-3.5 w-40 rounded-md" />
            </div>
            <Skeleton className="h-3 w-56 rounded-md" />
            <Skeleton className="h-3 w-24 rounded-md" />
          </div>
          <Skeleton className="h-3.5 w-14 rounded-md" />
        </div>
      ))}
    </div>
  );
}
