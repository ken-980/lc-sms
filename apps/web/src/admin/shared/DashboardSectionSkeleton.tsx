/**
 * @file DashboardSectionSkeleton.tsx
 * @description Dimension-matched loading skeleton for DashboardSection.
 */

import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export interface DashboardSectionSkeletonProps {
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
}

import type { ReactNode } from "react";

/**
 * Renders a section skeleton with header placeholders and a body slot.
 */
export function DashboardSectionSkeleton({
  children,
  className,
  bodyClassName,
}: DashboardSectionSkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex flex-col rounded-md border border-border bg-card shadow-xs",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Skeleton className="h-4 w-4 rounded-md" />
          <Skeleton className="h-4 w-32 rounded-md" />
        </div>
        <Skeleton className="h-5 w-16 rounded-md" />
      </div>
      <div className={cn("p-4", bodyClassName)}>
        {children ?? <Skeleton className="h-40 w-full rounded-md" />}
      </div>
    </div>
  );
}
