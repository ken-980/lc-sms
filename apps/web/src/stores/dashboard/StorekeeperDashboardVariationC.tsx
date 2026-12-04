import {
  STOREKEEPER_KPIS,
  RECENT_STOCK_MOVEMENTS,
  FULFILMENT_LAST_7_DAYS,
  FULFILMENT_DAILY_AVERAGE,
  STOREKEEPER_QUICK_ACTIONS,
  NEEDS_ATTENTION_ITEMS,
  type KpiMetric,
  type StockMovement,
  type FulfilmentDay,
  type QuickActionItem,
  type LowStockAttentionItem,
} from "../components/data/dashboard-kpis";
import { SparklineKpiCard } from "../components/dashboard/SparklineKpiCard";

import { SparklineKpiCardSkeleton } from "../components/dashboard/SparklineKpiCardSkeleton";
import { QuickActions } from "../components/dashboard/QuickActions";
import { NeedsAttentionList } from "../components/dashboard/NeedsAttentionList";
import { NeedsAttentionListSkeleton } from "../components/dashboard/NeedsAttentionListSkeleton";
import { FulfilmentBarChart } from "../components/dashboard/FulfilmentBarChart";
import { FulfilmentBarChartSkeleton } from "../components/dashboard/FulfilmentBarChartSkeleton";
import { RecentMovementsTable } from "../components/dashboard/RecentMovementsTable";
import { RecentMovementsTableSkeleton } from "../components/dashboard/RecentMovementsTableSkeleton";

export interface StorekeeperDashboardVariationCProps {
  kpis?: KpiMetric[];
  movements?: StockMovement[];
  fulfilmentDays?: FulfilmentDay[];
  fulfilmentAverage?: number;
  quickActions?: QuickActionItem[];
  attentionItems?: LowStockAttentionItem[];
  isLoading?: boolean;
}

export const StorekeeperDashboardVariationC = ({
  kpis = STOREKEEPER_KPIS,
  movements = RECENT_STOCK_MOVEMENTS,
  fulfilmentDays = FULFILMENT_LAST_7_DAYS,
  fulfilmentAverage = FULFILMENT_DAILY_AVERAGE,
  quickActions = STOREKEEPER_QUICK_ACTIONS,
  attentionItems = NEEDS_ATTENTION_ITEMS,
  isLoading = false,
}: StorekeeperDashboardVariationCProps) => {
  return (
    <div aria-busy={isLoading} className="space-y-6">
      {/* Left 3x2 Sparkline KPI Grid + Right Sidebar Panel */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section
          aria-label="Store operational metrics with trends"
          className="xl:col-span-8"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {isLoading
              ? Array.from({ length: 6 }).map((_, index) => (
                  <SparklineKpiCardSkeleton key={index} />
                ))
              : kpis.map((metric) => (
                  <SparklineKpiCard key={metric.id} metric={metric} />
                ))}
          </div>
        </section>

        <aside className="space-y-6 xl:col-span-4">
          <QuickActions actions={quickActions} columns={2} />

          {isLoading ? (
            <NeedsAttentionListSkeleton rows={4} />
          ) : (
            <NeedsAttentionList items={attentionItems} />
          )}

          {isLoading ? (
            <FulfilmentBarChartSkeleton />
          ) : (
            <FulfilmentBarChart
              days={fulfilmentDays}
              average={fulfilmentAverage}
            />
          )}
        </aside>
      </div>

      {/* Full-width Recent Stock Movements below */}
      {isLoading ? (
        <RecentMovementsTableSkeleton rows={6} />
      ) : (
        <RecentMovementsTable movements={movements} />
      )}
    </div>
  );
};
