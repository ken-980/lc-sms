import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TrendDirection, TrendTone } from "../data/dashboard-kpis";

export interface TrendIndicatorProps {
  value: string;
  direction: TrendDirection;
  tone: TrendTone;
  className?: string;
}

const TONE_CLASSES: Record<TrendTone, string> = {
  positive: "text-emerald-600 dark:text-emerald-400",
  negative: "text-destructive",
  neutral: "text-muted-foreground",
};

export const TrendIndicator = ({
  value,
  direction,
  tone,
  className,
}: TrendIndicatorProps) => {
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
};
