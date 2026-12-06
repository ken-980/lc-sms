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

export function StaffDashboardVariationB({
  kpis = STAFF_KPIS,
  attentionItems = STAFF_ATTENTION_ITEMS,
  recentRequisitions = STAFF_RECENT_REQUISITIONS,
  activityPoints = STAFF_ACTIVITY_POINTS,
  activityAverage = STAFF_ACTIVITY_AVERAGE,
  isLoading = false,
}: StaffDashboardProps) {
  return (
    <div aria-busy={isLoading} className="space-y-6">
      <section aria-label="My requisition status overview">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
          {isLoading
            ? Array.from({ length: 5 }).map((_, idx) => (
                <KpiCardSkeleton key={idx} />
              ))
            : kpis.map((metric) => <KpiCard key={metric.id} metric={metric} />)}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {isLoading ? (
            <StaffAttentionListSkeleton />
          ) : (
            <StaffAttentionList items={attentionItems} />
          )}
        </div>

        <div className="lg:col-span-5">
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
        </div>
      </div>

      {isLoading ? (
        <RequisitionsTableSkeleton rows={5} />
      ) : (
        <RequisitionsTable requisitions={recentRequisitions} />
      )}
    </div>
  );
}
