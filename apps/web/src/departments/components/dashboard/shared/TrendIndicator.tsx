import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "@/lib/utils";

import type {
  TrendDirection,
  TrendTone,
} from "@/departments/types/department-dashboard.types";

export interface TrendIndicatorProps {
  value: string;
  direction: TrendDirection;
  tone: TrendTone;
  className?: string;
}

const TONE_CLASSES: Record<TrendTone, string> = {
  positive: "text-success",
  negative: "text-destructive",
  neutral: "text-muted-foreground",
};

export function TrendIndicator({
  value,
  direction,
  tone,
  className,
}: TrendIndicatorProps) {
  const Icon =
    direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : Minus;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-semibold",
        TONE_CLASSES[tone],
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{value}</span>
    </span>
  );
}
