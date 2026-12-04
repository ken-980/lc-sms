import { BarChart3 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FulfilmentDay } from "../data/dashboard-kpis";
import { DashboardSection } from "./DashboardSection";

export interface FulfilmentBarChartProps {
  days: FulfilmentDay[];
  average: number;
  className?: string;
}

export const FulfilmentBarChart = ({
  days,
  average,
  className,
}: FulfilmentBarChartProps) => {
  const maxCount = Math.max(...days.map((d) => d.count), average, 1);
  const averagePercent = Math.min(Math.round((average / maxCount) * 100), 100);

  return (
    <DashboardSection
      title="Requisition Fulfilment"
      icon={BarChart3}
      className={className}
      rightSlot={
        <span className="rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground">
          Last 7 days
        </span>
      }
    >
      <div
        role="img"
        aria-label={`Requisition fulfilment over the last 7 days, averaging ${average} per day`}
        className="pt-5"
      >
        <div className="relative flex h-40 items-end justify-between gap-2.5 border-b border-border pb-2">
          {/* Dotted horizontal average line + dark pill callout on the left (matching reference) */}
          <div
            style={{ bottom: `${averagePercent}%` }}
            className="pointer-events-none absolute inset-x-0 z-10 flex items-center border-t border-dashed border-foreground/40"
          >
            <span className="-mt-6 rounded-md bg-foreground px-2 py-0.5 text-[10px] font-semibold text-background">
              Avg {average}
            </span>
          </div>

          {days.map((item) => {
            const heightPercent = Math.max(
              Math.round((item.count / maxCount) * 100),
              12,
            );
            return (
              <div
                key={item.day}
                className="relative flex h-full flex-1 flex-col items-center justify-end"
              >
                {/* Floating dark badge above the highlighted yellow bar */}
                {item.isHighlighted && (
                  <span className="mb-1.5 rounded-md bg-foreground px-1.5 py-0.5 text-[10px] font-semibold text-background">
                    {item.count}
                  </span>
                )}

                <div
                  style={{ height: `${heightPercent}%` }}
                  className={cn(
                    "w-full max-w-[34px] rounded-md transition-colors",
                    item.isHighlighted
                      ? "bg-amber-300 dark:bg-amber-400"
                      : "bg-muted hover:bg-muted-foreground/25",
                  )}
                />
              </div>
            );
          })}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2.5">
          {days.map((item) => (
            <span
              key={item.day}
              className={cn(
                "flex-1 text-center text-xs",
                item.isHighlighted
                  ? "font-semibold text-foreground"
                  : "text-muted-foreground",
              )}
            >
              {item.day}
            </span>
          ))}
        </div>
      </div>
    </DashboardSection>
  );
};
