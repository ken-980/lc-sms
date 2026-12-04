import { Link } from "react-router";
import { ArrowLeftRight } from "lucide-react";
import type { StockMovement } from "../data/dashboard-kpis";
import { DashboardSection } from "./DashboardSection";
import { UserAvatar } from "./UserAvatar";
import { StatusPill } from "./StatusPill";

export interface RecentMovementsTableProps {
  movements: StockMovement[];
  seeAllTo?: string;
  className?: string;
}

export const RecentMovementsTable = ({
  movements,
  seeAllTo = "/storekeeper/activity-log",
  className,
}: RecentMovementsTableProps) => {
  return (
    <DashboardSection
      title="Recent Stock Movements"
      icon={ArrowLeftRight}
      className={className}
      contentClassName="p-0"
      rightSlot={
        <Link
          to={seeAllTo}
          className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          See all
        </Link>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <th scope="col" className="px-4 py-2.5">
                Reference
              </th>
              <th scope="col" className="px-4 py-2.5">
                Requested By
              </th>
              <th scope="col" className="px-4 py-2.5">
                Item
              </th>
              <th scope="col" className="px-4 py-2.5">
                Type
              </th>
              <th scope="col" className="px-4 py-2.5">
                Quantity
              </th>
              <th scope="col" className="px-4 py-2.5">
                Date
              </th>
              <th scope="col" className="px-4 py-2.5 text-right">
                Status
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {movements.map((mov) => (
              <tr key={mov.id} className="transition-colors hover:bg-muted/30">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-foreground">
                  {mov.reference}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    <UserAvatar
                      name={mov.requestedBy.name}
                      avatarUrl={mov.requestedBy.avatarUrl}
                    />
                    <div className="leading-tight">
                      <span className="block text-xs font-medium text-foreground">
                        {mov.requestedBy.name}
                      </span>
                      <span className="block text-[11px] text-muted-foreground">
                        {mov.requestedBy.department}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="max-w-[210px] truncate px-4 py-3 text-xs text-foreground">
                  {mov.item}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                  {mov.type}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-foreground">
                  {mov.quantity}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                  {mov.date}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  <StatusPill status={mov.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </DashboardSection>
  );
};
