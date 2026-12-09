/**
 * @file AdminDashboardVariationA.tsx
 * @description Admin dashboard Variation A: six KPI tiles row above a two-column audit/breakdown layout.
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
import { KpiCard } from "../../shared/KpiCard";
import { KpiCardSkeleton } from "../../shared/KpiCardSkeleton";
import { QuickActions } from "../../shared/QuickActions";
import { StatusPill } from "../../shared/StatusPill";
import { AdminAttentionList } from "../../shared/AdminAttentionList";
import { AdminAttentionListSkeleton } from "../../shared/AdminAttentionListSkeleton";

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

export interface AdminDashboardVariationAProps {
  data: AdminDashboardData;
  isLoading?: boolean;
}

/**
 * Renders Variation A ("Tile row") for the Admin role.
 */
export function AdminDashboardVariationA({
  data,
  isLoading = false,
}: AdminDashboardVariationAProps) {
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
        </div>

        <div className="space-y-6 lg:col-span-4">
          {isLoading ? (
            <DashboardSectionSkeleton>
              <BreakdownListSkeleton rows={4} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection title="Users by Role" icon={Users}>
              <BreakdownList items={data.usersByRole} />
            </DashboardSection>
          )}

          {isLoading ? (
            <DashboardSectionSkeleton>
              <ActivityListSkeleton rows={3} />
            </DashboardSectionSkeleton>
          ) : (
            <DashboardSection title="Recent User Activity" icon={Activity}>
              <ActivityList items={data.recentUserActivity} />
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
