/**
 * @file DataTableSkeleton.tsx
 * @description Dimension-matched loading skeleton for DataTable.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface DataTableSkeletonProps {
  columns?: number;
  rows?: number;
  className?: string;
}

/**
 * Renders a table skeleton matching DataTable structure and row density.
 */
export function DataTableSkeleton({
  columns = 5,
  rows = 5,
  className,
}: DataTableSkeletonProps) {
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
          {Array.from({ length: columns }, (_, idx) => (
            <Skeleton key={idx} className="h-3.5 w-20 rounded-md" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }, (_, rIdx) => (
          <div
            key={rIdx}
            className="grid grid-cols-5 items-center gap-4 px-3.5 py-3"
          >
            {Array.from({ length: columns }, (_, cIdx) => (
              <Skeleton key={cIdx} className="h-4 w-full max-w-28 rounded-md" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
