import { Skeleton } from "@/components/ui/skeleton";
import { UserAvatarSkeleton } from "./UserAvatarSkeleton";
import { DashboardSectionSkeleton } from "./DashboardSectionSkeleton";

export interface RecentMovementsTableSkeletonProps {
  rows?: number;
  className?: string;
}

export const RecentMovementsTableSkeleton = ({
  rows = 6,
  className,
}: RecentMovementsTableSkeletonProps) => {
  return (
    <DashboardSectionSkeleton className={className}>
      <div className="space-y-3">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-b-0 last:pb-0"
          >
            <Skeleton className="h-4 w-24 rounded-md" />
            <div className="flex items-center gap-2.5">
              <UserAvatarSkeleton />
              <div className="space-y-1">
                <Skeleton className="h-3.5 w-24 rounded-md" />
                <Skeleton className="h-3 w-20 rounded-md" />
              </div>
            </div>
            <Skeleton className="hidden h-3.5 w-32 rounded-md sm:block" />
            <Skeleton className="hidden h-3.5 w-14 rounded-md md:block" />
            <Skeleton className="h-5 w-16 rounded-md" />
          </div>
        ))}
      </div>
    </DashboardSectionSkeleton>
  );
};
