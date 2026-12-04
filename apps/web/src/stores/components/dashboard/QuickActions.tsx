import { Link } from "react-router";
import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import {
  QUICK_ACTION_ICON_MAP,
  type QuickActionItem,
} from "../data/dashboard-kpis";
import { DashboardSection } from "./DashboardSection";

export interface QuickActionsProps {
  actions: QuickActionItem[];
  columns?: 1 | 2;
  className?: string;
}

export const QuickActions = ({
  actions,
  columns = 2,
  className,
}: QuickActionsProps) => {
  return (
    <DashboardSection title="Quick Actions" icon={Zap} className={className}>
      <div
        className={cn(
          "grid gap-2.5",
          columns === 2 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1",
        )}
      >
        {actions.map((action) => {
          const Icon = QUICK_ACTION_ICON_MAP[action.id];
          return (
            <Link
              key={action.id}
              to={action.to}
              className={cn(
                buttonVariants({
                  variant: action.variant ?? "outline",
                  size: "default",
                }),
                "h-auto justify-start gap-2.5 rounded-md px-3 py-2.5 text-left",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate text-xs font-medium">
                {action.label}
              </span>
            </Link>
          );
        })}
      </div>
    </DashboardSection>
  );
};
