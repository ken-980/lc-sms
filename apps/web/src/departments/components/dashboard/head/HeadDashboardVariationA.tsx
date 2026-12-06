import {
  HEAD_APPROVAL_KPIS,
  HEAD_PERSONAL_KPIS,
  HEAD_APPROVAL_QUEUE,
  HEAD_DEPT_ACTIVITY_POINTS,
  HEAD_DEPT_ACTIVITY_AVERAGE,
  HEAD_TOP_REQUESTERS,
  HEAD_RECENT_OWN_REQUISITIONS,
} from "@/departments/data/department-dashboard.placeholder";
import type {
  ActivityChartPoint,
  ApprovalQueueRow,
  DepartmentKpiMetric,
  RequisitionRow,
  TopRequesterRow,
} from "@/departments/types/department-dashboard.types";
import { KpiCard } from "../shared/KpiCard";
import { ActivityBarChart } from "../shared/ActivityBarChart";
import { RequisitionsTable } from "../shared/RequisitionTable";
import { ApprovalQueueTable } from "./ApprovalQueueTable";
import { TopRequestersList } from "./TopRequesterList";
import { KpiCardSkeleton } from "../skeletons/dashboard/shared/KpiCardSkeleton";
import { ActivityBarChartSkeleton } from "../skeletons/dashboard/shared/ActivityBarSkeleton";
import { RequisitionsTableSkeleton } from "../skeletons/dashboard/shared/RequistionTableSkeleton";
import { ApprovalQueueTableSkeleton } from "../skeletons/dashboard/head/ApprovalQueueTableSkeleton";
import { TopRequestersListSkeleton } from "../skeletons/dashboard/head/TopRequestersListSkeleton";

export interface HeadDashboardProps {
  approvalKpis?: DepartmentKpiMetric[];
  personalKpis?: DepartmentKpiMetric[];
  approvalQueue?: ApprovalQueueRow[];
  deptActivityPoints?: ActivityChartPoint[];
  deptActivityAverage?: number;
  topRequesters?: TopRequesterRow[];
  ownRequisitions?: RequisitionRow[];
  isLoading?: boolean;
}

export function HeadDashboardVariationA({
  approvalKpis = HEAD_APPROVAL_KPIS,
  personalKpis = HEAD_PERSONAL_KPIS,
  approvalQueue = HEAD_APPROVAL_QUEUE,
  deptActivityPoints = HEAD_DEPT_ACTIVITY_POINTS,
  deptActivityAverage = HEAD_DEPT_ACTIVITY_AVERAGE,
  topRequesters = HEAD_TOP_REQUESTERS,
  ownRequisitions = HEAD_RECENT_OWN_REQUISITIONS,
  isLoading = false,
}: HeadDashboardProps) {
  return (
    <div aria-busy={isLoading} className="space-y-6">
      {/* 1. Prominent Approval KPI Row (4 cards) */}
      <section aria-label="Department approval metrics">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {isLoading
            ? Array.from({ length: 4 }).map((_, idx) => (
                <KpiCardSkeleton key={idx} variant="prominent" />
              ))
            : approvalKpis.map((metric) => (
                <KpiCard key={metric.id} metric={metric} variant="prominent" />
              ))}
        </div>
      </section>

      {/* 2. Secondary Personal KPI Row */}
      <section aria-label="My personal requisitions" className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          My requisitions
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {isLoading
            ? Array.from({ length: 4 }).map((_, idx) => (
                <KpiCardSkeleton key={idx} variant="compact" />
              ))
            : personalKpis.map((metric) => (
                <KpiCard
                  key={metric.id}
                  metric={metric}
                  variant="compact"
                  className="bg-card/70"
                />
              ))}
        </div>
      </section>

      {/* 3. Main Split Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {isLoading ? (
            <ApprovalQueueTableSkeleton rows={5} />
          ) : (
            <ApprovalQueueTable items={approvalQueue} />
          )}

          {isLoading ? (
            <RequisitionsTableSkeleton rows={3} />
          ) : (
            <RequisitionsTable
              title="My Recent Requisitions"
              requisitions={ownRequisitions}
            />
          )}
        </div>

        <div className="space-y-6 lg:col-span-4">
          {isLoading ? (
            <ActivityBarChartSkeleton />
          ) : (
            <ActivityBarChart
              title="Department Activity"
              periodLabel="Last 6 weeks"
              points={deptActivityPoints}
              average={deptActivityAverage}
            />
          )}

          {isLoading ? (
            <TopRequestersListSkeleton />
          ) : (
            <TopRequestersList requesters={topRequesters} />
          )}
        </div>
      </div>
    </div>
  );
}
