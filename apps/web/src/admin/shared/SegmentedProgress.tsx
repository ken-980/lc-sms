/**
 * @file SegmentedProgress.tsx
 * @description Horizontal bar of discrete rounded-md segments representing progress or proportion.
 */

import { cn } from "@/lib/utils";

export interface SegmentedProgressProps {
  current: number;
  total: number;
  segments?: number;
  label: string;
  className?: string;
}

/**
 * Renders a segmented progress indicator using rounded-md vertical bars.
 */
export function SegmentedProgress({
  current,
  total,
  segments = 12,
  label,
  className,
}: SegmentedProgressProps) {
  const safeTotal = total > 0 ? total : 1;
  const ratio = Math.max(0, Math.min(1, current / safeTotal));
  const filledCount = Math.round(ratio * segments);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={current}
      className={cn("grid grid-cols-12 gap-1", className)}
    >
      {Array.from({ length: segments }, (_, idx) => {
        const isFilled = idx < filledCount;
        return (
          <span
            key={idx}
            aria-hidden="true"
            className={cn(
              "h-2 rounded-md transition-colors",
              isFilled ? "bg-primary" : "bg-muted",
            )}
          />
        );
      })}
    </div>
  );
}
