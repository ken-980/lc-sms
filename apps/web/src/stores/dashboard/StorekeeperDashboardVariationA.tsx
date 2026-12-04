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
import { KpiCard } from "../components/dashboard/KpiCard";
import { KpiCardSkeleton } from "../components/dashboard/KpiCardSkeleton";
import { RecentMovementsTable } from "../components/dashboard/RecentMovementsTable";
import { RecentMovementsTableSkeleton } from "../components/dashboard/RecentMovementsTableSkeleton";
import { FulfilmentBarChartSkeleton } from "../components/dashboard/FulfilmentBarChartSkeleton";
import { QuickActions } from "../components/dashboard/QuickActions";
import { FulfilmentBarChart } from "../components/dashboard/FulfilmentBarChart";

export interface StorekeeperDashboardVariationAProps {
  kpis?: KpiMetric[];
  movements?: StockMovement[];
  fulfilmentDays?: FulfilmentDay[];
  fulfilmentAverage?: number;
  quickActions?: QuickActionItem[];
  isLoading?: boolean;
}

export const StorekeeperDashboardVariationA = ({
  kpis = STOREKEEPER_KPIS,
  movements = RECENT_STOCK_MOVEMENTS,
  fulfilmentDays = FULFILMENT_LAST_7_DAYS,
  fulfilmentAverage = FULFILMENT_DAILY_AVERAGE,
  quickActions = STOREKEEPER_QUICK_ACTIONS,
  isLoading = false,
}: StorekeeperDashboardVariationAProps) => {
  return (
    <div aria-busy={isLoading} className="space-y-6">
      {/* Row of 6 compact KPI tiles (6 on xl, 3 on md, 2 on sm, 1 on mobile) */}
      <section aria-label="Store operational metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
          {isLoading
            ? Array.from({ length: 6 }).map((_, index) => (
                <KpiCardSkeleton key={index} />
              ))
            : kpis.map((metric) => <KpiCard key={metric.id} metric={metric} />)}
        </div>
      </section>

      {/* Two-column lower grid: Left wide table, Right chart + quick actions */}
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
