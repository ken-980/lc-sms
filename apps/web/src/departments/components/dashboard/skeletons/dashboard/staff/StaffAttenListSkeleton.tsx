import { Skeleton } from "@/components/ui/skeleton";
import { DashboardSectionSkeleton } from "../shared/DashboardSectionSkeleton";

export function StaffAttentionListSkeleton() {
  return (
    <DashboardSectionSkeleton>
      <div className="space-y-2.5">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2 rounded-md border border-border p-3"
          >
            <div className="flex items-center justify-between">
              <Skeleton className="h-4 w-32 rounded-md" />
              <Skeleton className="h-4 w-16 rounded-md" />
            </div>
            <Skeleton className="h-3.5 w-48 rounded-md" />
            <Skeleton className="h-3 w-full rounded-md" />
          </div>
        ))}
      </div>
    </DashboardSectionSkeleton>
  );
}
