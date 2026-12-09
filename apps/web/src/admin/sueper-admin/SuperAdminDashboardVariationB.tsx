/**
 * @file SuperAdminDashboardVariationB.tsx
 * @description Super Admin dashboard Variation B: two priority hero tiles, four compact tiles, full-width sessions table, and lower panels.
 */

import { Activity, BarChart3, KeyRound, MonitorSmartphone, ShieldAlert, Zap } from "lucide-react";
import type { SuperAdminDashboardData } from "../types/admin-dashboard.types";
import { ActivityList } from "../shared/ActivityList";
import { ActivityListSkeleton } from "../shared/ActivityListSkeleton";
import { BarChart } from "../shared/BarChart";
import { BarChartSkeleton } from "../shared/BarChartSkeleton";
import { DashboardSection } from "../shared/DashboardSection";
import { DashboardSectionSkeleton } from "../shared/DashboardSectionSkeleton";
import { HealthStatusRow } from "../shared/HealthStatusRow";
import { HealthStatusRowSkeleton } from "../shared/HealthStatusRowSkeleton";
import { KpiCard } from "../shared/KpiCard";
import { KpiCardSkeleton } from "../shared/KpiCardSkeleton";
import { PriorityKpiCard } from "../shared/PriorityKpiCard";
import { PriorityKpiCardSkeleton } from "../shared/PriorityKpiCardSkeleton";
import { QuickActions } from "../shared/QuickActions";
import { SecurityEventsList } from "./SecurityEventsList";
import { SecurityEventsListSkeleton } from "./SecurityEventsListSkeleton";
import { SessionsTable } from "./SessionsTable";
import { SessionsTableSkeleton } from "./SessionsTableSkeleton";

export interface SuperAdminDashboardVariationBProps {
  data: SuperAdminDashboardData;
  isLoading?: boolean;
}

/**
 * Renders Variation B ("Priority hero + grid") for the Super Admin role.
 */
export function SuperAdminDashboardVariationB({
  data,
  isLoading = false,
}: SuperAdminDashboardVariationBProps) {
  const secondaryKpis = data.kpis.filter(
    (k) => k.id !== "failed-logins-24h" && k.id !== "active-sessions",
  );

  return (
    <div aria-busy={isLoading} className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {isLoading
          ? Array.from({ length: 2 }, (_, idx) => <PriorityKpiCardSkeleton key={idx} />)
          : data.priorityKpis.map((pMetric) => <PriorityKpiCard key={pMetric.id} metric={pMetric} />)}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 4 }, (_, idx) => <KpiCardSkeleton key={idx} />)
          : secondaryKpis.map((metric) => <KpiCard key={metric.id} metric={metric} />)}
      </div>

      {isLoading ? (
        <DashboardSectionSkeleton>
          <SessionsTableSkeleton rows={4} />
        </DashboardSectionSkeleton>
      ) : (
        <DashboardSection title="Active Sessions" icon={MonitorSmartphone}>
          <SessionsTable sessions={data.activeSessions} />
        </DashboardSection>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {isLoading ? (
          <DashboardSectionSkeleton>
            <BarChartSkeleton />
          </DashboardSectionSkeleton>
        ) : (
          <DashboardSection title="Failed Login Activity" icon={BarChart3}>
            <BarChart
              points={data.failedLoginsSeries}
              average={data.failedLoginsAverage}
              unitLabel="attempts"
            />
          </DashboardSection>
        )}

        {isLoading ? (
          <DashboardSectionSkeleton />
        ) : (
          <DashboardSection title="Quick Actions" icon={Zap}>
            <QuickActions actions={data.quickActions} />
          </DashboardSection>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {isLoading ? (
          <DashboardSectionSkeleton>
            <SecurityEventsListSkeleton rows={3} />
          </DashboardSectionSkeleton>
        ) : (
          <DashboardSection title="Security Events" icon={ShieldAlert}>
            <SecurityEventsList events={data.securityEvents} />
          </DashboardSection>
        )}

        {isLoading ? (
          <DashboardSectionSkeleton>
            <ActivityListSkeleton rows={3} />
          </DashboardSectionSkeleton>
        ) : (
          <DashboardSection title="Privileged Actions Log" icon={KeyRound}>
            <ActivityList items={data.privilegedActions} />
          </DashboardSection>
        )}

        {isLoading ? (
          <DashboardSectionSkeleton>
            <HealthStatusRowSkeleton rows={4} />
          </DashboardSectionSkeleton>
        ) : (
          <DashboardSection title="System Health" icon={Activity}>
            <HealthStatusRow entries={data.systemHealth} />
          </DashboardSection>
        )}
      </div>
    </div>
  );
}