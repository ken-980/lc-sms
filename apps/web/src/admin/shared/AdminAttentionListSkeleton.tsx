/**
 * @file AdminAttentionListSkeleton.tsx
 * @description Dimension-matched loading skeleton for AdminAttentionList.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { UserAvatarSkeleton } from "../shared/UserAvatarSkeleton";

export interface AdminAttentionListSkeletonProps {
  rows?: number;
  className?: string;
}

/**
 * Renders a skeleton matching AdminAttentionList rows.
 */
export function AdminAttentionListSkeleton({
  rows = 3,
  className,
}: AdminAttentionListSkeletonProps) {
  return (
    <div aria-hidden="true" className={cn("divide-y divide-border", className)}>
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
        >
          <div className="flex items-center gap-3">
            <UserAvatarSkeleton size="sm" />
            <div className="space-y-1.5">
              <Skeleton className="h-3.5 w-28 rounded-md" />
              <Skeleton className="h-3 w-44 rounded-md" />
              <Skeleton className="h-5 w-24 rounded-md" />
            </div>
          </div>
          <Skeleton className="h-7 w-16 rounded-md" />
        </div>
      ))}
    </div>
  );
}
