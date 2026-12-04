import { cn } from "@/lib/utils";

export interface SegmentedProgressProps {
  completed: number;
  total: number;
  segments?: number;
  label: string;
  className?: string;
}

export const SegmentedProgress = ({
  completed,
  total,
  segments = 24,
  label,
  className,
}: SegmentedProgressProps) => {
  const ratio = total > 0 ? Math.min(Math.max(completed / total, 0), 1) : 0;
  const filledCount = Math.round(ratio * segments);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={completed}
      aria-valuemin={0}
      aria-valuemax={total}
      className={cn("flex items-center gap-1", className)}
    >
      {Array.from({ length: segments }).map((_, index) => {
        const isFilled = index < filledCount;
        return (
          <span
            key={index}
            className={cn(
              "h-3.5 w-1 flex-1 rounded-md transition-colors",
              isFilled ? "bg-emerald-500 dark:bg-emerald-400" : "bg-muted",
            )}
          />
        );
      })}
    </div>
  );
};
