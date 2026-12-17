/**
 * @file LedgerTableSkeleton.tsx
 * @description Loading skeleton placeholder for ledger and balance tables.
 */
import { Skeleton } from "@/components/ui/skeleton";

export interface LedgerTableSkeletonProps {
  rows?: number;
  columns?: number;
}

/**
 * Renders a skeleton table layout while ledger data is loading or navigating.
 */
export function LedgerTableSkeleton({
  rows = 6,
  columns = 7,
}: LedgerTableSkeletonProps) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading ledger records"
      className="space-y-3 rounded-md border border-border bg-card p-4"
    >
      <Skeleton className="h-8 w-full rounded-md" />
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div
          key={rowIdx}
          className="grid gap-3"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: columns }).map((__, colIdx) => (
            <Skeleton key={colIdx} className="h-6 w-full rounded-md" />
          ))}
        </div>
      ))}
    </div>
  );
}