/**
 * @file AdminDashboardVariationC.tsx
 * @description Admin dashboard Variation C: 3x2 sparkline KPI grid with right sidebar panel and full-width table below.
 */

import { Activity, Clock, ShieldAlert, Users, Zap } from "lucide-react";
import { Link } from "react-router";
import type {
  AdminDashboardData,
  AuditEventRow,
} from "../../types/admin-dashboard.types";

import { ActivityList } from "../../shared/ActivityList";
import { ActivityListSkeleton } from "../../shared/ActivityListSkeleton";
import { BreakdownList } from "../../shared/BreakdownList";
import { BreakdownListSkeleton } from "../../shared/BreakdownListSkeleton";
import { DashboardSection } from "../../shared/DashboardSection";
import { DashboardSectionSkeleton } from "../../shared/DashboardSectionSkeleton";
import { DataTable, type DataTableColumn } from "../../shared/DataTable";
import { DataTableSkeleton } from "../../shared/DataTableSkeleton";
import { QuickActions } from "../../shared/QuickActions";
import { StatusPill } from "../../shared/StatusPill";
import { AdminAttentionList } from "../../shared/AdminAttentionList";
import { AdminAttentionListSkeleton } from "../../shared/AdminAttentionListSkeleton";
import { SparklineKpiCardSkeleton } from "@/admin/shared/SparklineKpiCardSkeleton";
import { SparklineKpiCard } from "@/admin/shared/SparklineKpiCard";

const AUDIT_COLUMNS: DataTableColumn<AuditEventRow>[] = [
  {
    key: "time",
    header: "Time",
    render: (r) => <span className="font-mono">{r.timestamp}</span>,
  },
  {
    key: "actor",
    header: "Actor",
    render: (r) => <span className="font-medium">{r.actor}</span>,
  },
  {
    key: "action",
    header: "Action",
    render: (r) => <span className="font-mono">{r.action}</span>,
  },
  { key: "module", header: "Module", render: (r) => <span>{r.module}</span> },
  {
    key: "result",
    header: "Result",
    align: "right",
    render: (r) => <StatusPill label={r.resultLabel} tone={r.resultTone} />,
  },
];

export interface AdminDashboardVariationCProps {
  data: AdminDashboardData;
  isLoading?: boolean;
}

/**
 * Renders Variation C ("KPI grid + sidebar panel") for the Admin role.
 */
export function AdminDashboardVariationC({
  data,
  isLoading = false,
}: AdminDashboardVariationCProps) {
  return (
    <div aria-busy={isLoading} className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {isLoading
              ? Array.from({ length: 6 }, (_, idx) => (
                  <SparklineKpiCardSkeleton key={idx} />
                ))
              : data.kpis.map((metric) => (
                  <SparklineKpiCard key={metric.id} metric={metric} />
                ))}
          </div>

          {isLoading ? (
            <DashboardSectionSkeleton>
              <ActivityListSkeleton rows={3} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection title="Recent User Activity" icon={Activity}>
              <ActivityList items={data.recentUserActivity} />
            </DashboardSection>
          )}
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
              <AdminAttentionListSkeleton rows={3} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection
              title="Accounts Needing Attention"
              icon={ShieldAlert}
            >
              <AdminAttentionList items={data.accountsNeedingAttention} />
            </DashboardSection>
          )}

          {isLoading ? (
            <DashboardSectionSkeleton>
              <BreakdownListSkeleton rows={4} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection title="Users by Role" icon={Users}>
              <BreakdownList items={data.usersByRole} />
            </DashboardSection>
          )}
        </aside>
      </div>

      {isLoading ? (
        <DashboardSectionSkeleton>
          <DataTableSkeleton columns={5} rows={4} />
        </DashboardSectionSkeleton>
      ) : (
        <DashboardSection
          title="Recent Audit Events"
          icon={Clock}
          rightSlot={
            <Link
              to="/admin/audit-logs"
              className="text-xs font-medium text-primary hover:underline"
            >
              View audit log
            </Link>
          }
        >
          <DataTable
            columns={AUDIT_COLUMNS}
            rows={data.recentAuditEvents}
            getRowKey={(r) => r.id}
          />
        </DashboardSection>
      )}
    </div>
  );
}
