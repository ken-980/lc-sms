import {
  STOREKEEPER_KPIS,
  RECENT_STOCK_MOVEMENTS,
  FULFILMENT_LAST_7_DAYS,
  FULFILMENT_DAILY_AVERAGE,
  STOREKEEPER_QUICK_ACTIONS,
  type KpiMetric,
  type StockMovement,
  type FulfilmentDay,
  type QuickActionItem,
} from "../components/data/dashboard-kpis";
import { PriorityKpiCard } from "../components/dashboard/PriorityKpiCard";
import { PriorityKpiCardSkeleton } from "../components/dashboard/PriorityKpiCardSkeleton";
import { KpiCard } from "../components/dashboard/KpiCard";
import { KpiCardSkeleton } from "../components/dashboard/KpiCardSkeleton";
import { RecentMovementsTable } from "../components/dashboard/RecentMovementsTable";
import { RecentMovementsTableSkeleton } from "../components/dashboard/RecentMovementsTableSkeleton";
import { FulfilmentBarChart } from "../components/dashboard/FulfilmentBarChart";
import { FulfilmentBarChartSkeleton } from "../components/dashboard/FulfilmentBarChartSkeleton";
import { QuickActions } from "../components/dashboard/QuickActions";

export interface StorekeeperDashboardVariationBProps {
  kpis?: KpiMetric[];
  movements?: StockMovement[];
  fulfilmentDays?: FulfilmentDay[];
  fulfilmentAverage?: number;
  quickActions?: QuickActionItem[];
  isLoading?: boolean;
}

export const StorekeeperDashboardVariationB = ({
  kpis = STOREKEEPER_KPIS,
  movements = RECENT_STOCK_MOVEMENTS,
  fulfilmentDays = FULFILMENT_LAST_7_DAYS,
  fulfilmentAverage = FULFILMENT_DAILY_AVERAGE,
  quickActions = STOREKEEPER_QUICK_ACTIONS,
  isLoading = false,
}: StorekeeperDashboardVariationBProps) => {
  const priorityKpis = kpis.slice(0, 2);
  const secondaryKpis = kpis.slice(2, 6);

  return (
    <div aria-busy={isLoading} className="space-y-6">
      <section aria-label="Priority requisition queues" className="space-y-4">
        {/* Top Row: Two priority hero KPI tiles */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {isLoading
            ? Array.from({ length: 2 }).map((_, index) => (
                <PriorityKpiCardSkeleton key={index} />
              ))
            : priorityKpis.map((metric) => (
                <PriorityKpiCard key={metric.id} metric={metric} />
              ))}
        </div>

        {/* Second Row: 4-column grid of remaining KPI tiles */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isLoading
            ? Array.from({ length: 4 }).map((_, index) => (
                <KpiCardSkeleton key={index} />
              ))
            : secondaryKpis.map((metric) => (
                <KpiCard key={metric.id} metric={metric} />
              ))}
        </div>
      </section>

      {/* Lower Two-Column Grid: Wide Recent Stock Movements on left, Stacked Chart + Quick Actions on right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          {isLoading ? (
            <RecentMovementsTableSkeleton rows={6} />
          ) : (
            <RecentMovementsTable movements={movements} />
          )}
        </div>

        <div className="space-y-6 lg:col-span-4">
          {isLoading ? (
            <FulfilmentBarChartSkeleton />
          ) : (
            <FulfilmentBarChart
              days={fulfilmentDays}
              average={fulfilmentAverage}
            />
          )}

          <QuickActions actions={quickActions} columns={2} />
        </div>
      </div>
    </div>
  );
};
