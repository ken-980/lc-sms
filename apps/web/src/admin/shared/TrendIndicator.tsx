/**
 * @file TrendIndicator.tsx
 * @description Renders trend direction and value with decoupled semantic tone.
 */

import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TrendInfo, TrendTone } from "../types/admin-dashboard.types";

const TONE_CLASSES: Record<TrendTone, string> = {
  positive: "text-success",
  negative: "text-destructive",
  neutral: "text-muted-foreground",
};

export interface TrendIndicatorProps {
  trend: TrendInfo;
  className?: string;
}

/**
 * Displays a trend delta with an arrow and semantic tone independent of arrow direction.
 */
export function TrendIndicator({ trend, className }: TrendIndicatorProps) {
  const ArrowIcon =
    trend.direction === "up"
      ? ArrowUp
      : trend.direction === "down"
        ? ArrowDown
        : ArrowRight;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium",
        TONE_CLASSES[trend.tone],
        className,
      )}
    >
      <ArrowIcon aria-hidden="true" className="h-3.5 w-3.5" />
      <span>{trend.value}</span>
    </span>
  );
}
