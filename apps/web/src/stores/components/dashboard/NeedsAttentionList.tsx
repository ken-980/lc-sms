import { Link } from "react-router";
import { AlertTriangle } from "lucide-react";
import type { LowStockAttentionItem } from "../data/dashboard-kpis";
import { DashboardSection } from "./DashboardSection";
import { StatusPill } from "./StatusPill";

export interface NeedsAttentionListProps {
  items: LowStockAttentionItem[];
  seeAllTo?: string;
  className?: string;
}

export const NeedsAttentionList = ({
  items,
  seeAllTo = "/storekeeper/inventory",
  className,
}: NeedsAttentionListProps) => {
  return (
    <DashboardSection
      title="Needs Attention"
      icon={AlertTriangle}
      className={className}
      rightSlot={
        <Link
          to={seeAllTo}
          className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          See all
        </Link>
      }
    >
      <ul className="divide-y divide-border">
        {items.map((item) => {
          const isCritical =
            item.quantityLeft <= Math.ceil(item.reorderLevel / 3);
          return (
            <li key={item.id} className="py-2.5 first:pt-0 last:pb-0">
              <Link
                to={item.to}
                className="flex items-center justify-between gap-3 rounded-md transition-colors hover:opacity-85"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-foreground">
                    {item.name}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {item.sku} · Reorder at {item.reorderLevel} {item.unit}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    {item.quantityLeft}/{item.reorderLevel}
                  </span>
                  <StatusPill status={isCritical ? "Flagged" : "Pending"} />
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </DashboardSection>
  );
};
