import { Skeleton } from "@/components/ui/skeleton";
import { DashboardSectionSkeleton } from "../shared/DashboardSectionSkeleton";
import { UserAvatarSkeleton } from "../shared/UserAvatarSkeleton";

export function TopRequestersListSkeleton() {
  return (
    <DashboardSectionSkeleton>
      <div className="space-y-3">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 border-b border-border pb-2.5 last:border-b-0 last:pb-0"
          >
            <div className="flex items-center gap-2.5">
              <UserAvatarSkeleton />
              <div className="space-y-1">
                <Skeleton className="h-3.5 w-28 rounded-md" />
                <Skeleton className="h-3 w-20 rounded-md" />
              </div>
            </div>
            <Skeleton className="h-4 w-14 rounded-md" />
          </div>
        ))}
      </div>
    </DashboardSectionSkeleton>
  );
}
