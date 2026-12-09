/**
 * @file SessionsTableSkeleton.tsx
 * @description Dimension-matched loading skeleton for SessionsTable.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { UserAvatarSkeleton } from "../shared/UserAvatarSkeleton";

export interface SessionsTableSkeletonProps {
  rows?: number;
  className?: string;
}

/**
 * Renders a skeleton matching SessionsTable rows and circular avatars.
 */
export function SessionsTableSkeleton({
  rows = 4,
  className,
}: SessionsTableSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "overflow-hidden rounded-md border border-border bg-card",
        className,
      )}
    >
      <div className="border-b border-border bg-muted/50 px-3.5 py-2.5">
        <div className="grid grid-cols-5 gap-4">
          {Array.from({ length: 5 }, (_, idx) => (
            <Skeleton key={idx} className="h-3.5 w-20 rounded-md" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }, (_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-4 px-3.5 py-3"
          >
            <div className="flex items-center gap-2.5">
              <UserAvatarSkeleton size="sm" />
              <div className="space-y-1">
                <Skeleton className="h-3.5 w-24 rounded-md" />
                <Skeleton className="h-3 w-16 rounded-md" />
              </div>
            </div>
            <Skeleton className="h-4 w-24 rounded-md" />
            <Skeleton className="h-4 w-20 rounded-md" />
            <Skeleton className="h-4 w-16 rounded-md" />
            <Skeleton className="h-7 w-16 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}
