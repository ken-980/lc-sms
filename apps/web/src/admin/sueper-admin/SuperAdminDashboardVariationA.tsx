/**
 * @file SuperAdminDashboardVariationA.tsx
 * @description Super Admin dashboard Variation A: six KPI tiles above a two-column sessions/events layout.
 */

import {
  Activity,
  BarChart3,
  KeyRound,
  MonitorSmartphone,
  ShieldAlert,
  Zap,
} from "lucide-react";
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
import { QuickActions } from "../shared/QuickActions";
import { SecurityEventsList } from "./SecurityEventsList";
import { SecurityEventsListSkeleton } from "./SecurityEventsListSkeleton";
import { SessionsTable } from "./SessionsTable";
import { SessionsTableSkeleton } from "./SessionsTableSkeleton";

export interface SuperAdminDashboardVariationAProps {
  data: SuperAdminDashboardData;
  isLoading?: boolean;
}

/**
 * Renders Variation A ("Tile row") for the Super Admin role.
 */
export function SuperAdminDashboardVariationA({
  data,
  isLoading = false,
}: SuperAdminDashboardVariationAProps) {
  return (
    <div aria-busy={isLoading} className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {isLoading
          ? Array.from({ length: 6 }, (_, idx) => <KpiCardSkeleton key={idx} />)
          : data.kpis.map((metric) => (
              <KpiCard key={metric.id} metric={metric} />
            ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {isLoading ? (
            <DashboardSectionSkeleton>
              <SessionsTableSkeleton rows={4} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection title="Active Sessions" icon={MonitorSmartphone}>
              <SessionsTable sessions={data.activeSessions} />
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
              <ActivityListSkeleton rows={3} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection title="Privileged Actions Log" icon={KeyRound}>
              <ActivityList items={data.privilegedActions} />
            </DashboardSection>
          )}
        </div>

        <div className="space-y-6 lg:col-span-4">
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
              <HealthStatusRowSkeleton rows={4} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection title="System Health" icon={Activity}>
              <HealthStatusRow entries={data.systemHealth} />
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
      </div>
    </div>
  );
}
