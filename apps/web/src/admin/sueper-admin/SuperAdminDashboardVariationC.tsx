/**
 * @file SuperAdminDashboardVariationC.tsx
 * @description Super Admin dashboard Variation C: 3x2 sparkline KPI grid with sidebar panel and full-width sessions table.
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
import { QuickActions } from "../shared/QuickActions";
import { SparklineKpiCard } from "../shared/SparklineKpiCard";
import { SparklineKpiCardSkeleton } from "../shared/SparklineKpiCardSkeleton";
import { SecurityEventsList } from "./SecurityEventsList";
import { SecurityEventsListSkeleton } from "./SecurityEventsListSkeleton";
import { SessionsTable } from "./SessionsTable";
import { SessionsTableSkeleton } from "./SessionsTableSkeleton";

export interface SuperAdminDashboardVariationCProps {
  data: SuperAdminDashboardData;
  isLoading?: boolean;
}

/**
 * Renders Variation C ("KPI grid + sidebar panel") for the Super Admin role.
 */
export function SuperAdminDashboardVariationC({
  data,
  isLoading = false,
}: SuperAdminDashboardVariationCProps) {
  return (
    <div aria-busy={isLoading} className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {isLoading
              ? Array.from({ length: 6 }, (_, idx) => <SparklineKpiCardSkeleton key={idx} />)
              : data.kpis.map((metric) => <SparklineKpiCard key={metric.id} metric={metric} />)}
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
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
              <DashboardSectionSkeleton>
                <ActivityListSkeleton rows={3} />
              </DashboardSectionSkeleton>
            ) : (
              <DashboardSection title="Privileged Actions Log" icon={KeyRound}>
                <ActivityList items={data.privilegedActions} />
              </DashboardSection>
            )}
          </div>
        </div>

        <aside className="space-y-6 lg:col-span-4">
          {isLoading ? (
            <DashboardSectionSkeleton />
          ) : (
            <DashboardSection title="Quick Actions" icon={Zap}>
              <QuickActions actions={data.quickActions} />
            </DashboardSection>
          )}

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
              <HealthStatusRowSkeleton rows={4} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection title="System Health" icon={Activity}>
              <HealthStatusRow entries={data.systemHealth} />
            </DashboardSection>
          )}
        </aside>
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
    </div>
  );
}