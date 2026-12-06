import { Skeleton } from "@/components/ui/skeleton";
import { DashboardSectionSkeleton } from "../shared/DashboardSectionSkeleton";
import { UserAvatarSkeleton } from "../shared/UserAvatarSkeleton";

export interface ApprovalQueueTableSkeletonProps {
  rows?: number;
  className?: string;
}

export function ApprovalQueueTableSkeleton({
  rows = 5,
  className,
}: ApprovalQueueTableSkeletonProps) {
  return (
    <DashboardSectionSkeleton className={className}>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-b-0 last:pb-0"
          >
            <div className="flex items-center gap-2.5">
              <UserAvatarSkeleton />
              <div className="space-y-1">
                <Skeleton className="h-3.5 w-28 rounded-md" />
                <Skeleton className="h-3 w-20 rounded-md" />
              </div>
            </div>
            <Skeleton className="hidden h-4 w-28 rounded-md sm:block" />
            <Skeleton className="h-3.5 w-14 rounded-md" />
            <Skeleton className="h-7 w-16 rounded-md" />
          </div>
        ))}
      </div>
    </DashboardSectionSkeleton>
  );
}
