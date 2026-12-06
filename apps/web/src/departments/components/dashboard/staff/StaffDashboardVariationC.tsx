import {
  STAFF_KPIS,
  STAFF_ATTENTION_ITEMS,
  STAFF_RECENT_REQUISITIONS,
  STAFF_ACTIVITY_POINTS,
  STAFF_ACTIVITY_AVERAGE,
} from "@/departments/data/department-dashboard.placeholder";
import type { StaffDashboardProps } from "./StaffDashboardVariationA";
import { KpiCard } from "../shared/KpiCard";

import { RequisitionsTable } from "../shared/RequisitionTable";
import { ActivityBarChart } from "../shared/ActivityBarChart";
import { StaffAttentionList } from "./StaffAttentionList";

import { KpiCardSkeleton } from "../skeletons/dashboard/shared/KpiCardSkeleton";
import { RequisitionsTableSkeleton } from "../skeletons/dashboard/shared/RequistionTableSkeleton";
import { ActivityBarChartSkeleton } from "../skeletons/dashboard/shared/ActivityBarSkeleton";
import { StaffAttentionListSkeleton } from "../skeletons/dashboard/staff/StaffAttenListSkeleton";

export function StaffDashboardVariationC({
  kpis = STAFF_KPIS,
  attentionItems = STAFF_ATTENTION_ITEMS,
  recentRequisitions = STAFF_RECENT_REQUISITIONS,
  activityPoints = STAFF_ACTIVITY_POINTS,
  activityAverage = STAFF_ACTIVITY_AVERAGE,
  isLoading = false,
}: StaffDashboardProps) {
  return (
    <div aria-busy={isLoading} className="space-y-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-8">
          <section aria-label="My requisition metrics">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {isLoading
                ? Array.from({ length: 5 }).map((_, idx) => (
                    <KpiCardSkeleton key={idx} showSparkline />
                  ))
                : kpis.map((metric) => (
                    <KpiCard key={metric.id} metric={metric} showSparkline />
                  ))}
            </div>
          </section>

          {isLoading ? (
            <RequisitionsTableSkeleton rows={5} />
          ) : (
            <RequisitionsTable requisitions={recentRequisitions} />
          )}
        </div>

        <aside className="space-y-6 xl:col-span-4">
          {isLoading ? (
            <StaffAttentionListSkeleton />
          ) : (
            <StaffAttentionList items={attentionItems} />
          )}

          {isLoading ? (
            <ActivityBarChartSkeleton />
          ) : (
            <ActivityBarChart
              title="Requisition Activity"
              periodLabel="Last 6 months"
              points={activityPoints}
              average={activityAverage}
            />
          )}
        </aside>
      </div>
    </div>
  );
}
