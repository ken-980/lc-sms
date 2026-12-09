/**
 * @file AdminDashboardVariationB.tsx
 * @description Admin dashboard Variation B: two priority hero tiles, four compact tiles, full-width audit table, and lower split.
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
import { PriorityKpiCardSkeleton } from "@/admin/shared/PriorityKpiCardSkeleton";
import { PriorityKpiCard } from "@/admin/shared/PriorityKpiCard";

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

export interface AdminDashboardVariationBProps {
  data: AdminDashboardData;
  isLoading?: boolean;
}

/**
 * Renders Variation B ("Priority hero + grid") for the Admin role.
 */
export function AdminDashboardVariationB({
  data,
  isLoading = false,
}: AdminDashboardVariationBProps) {
  const secondaryKpis = data.kpis.filter(
    (k) => k.id !== "pending-setup" && k.id !== "locked-suspended",
  );

  return (
    <div aria-busy={isLoading} className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {isLoading
          ? Array.from({ length: 2 }, (_, idx) => (
              <PriorityKpiCardSkeleton key={idx} />
            ))
          : data.priorityKpis.map((pMetric) => (
              <PriorityKpiCard key={pMetric.id} metric={pMetric} />
            ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {isLoading
          ? Array.from({ length: 4 }, (_, idx) => <KpiCardSkeleton key={idx} />)
          : secondaryKpis.map((metric) => (
              <KpiCard key={metric.id} metric={metric} />
            ))}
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
          <DashboardSectionSkeleton />
        ) : (
          <DashboardSection title="Quick Actions" icon={Zap}>
            <QuickActions actions={data.quickActions} />
          </DashboardSection>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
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
            <ActivityListSkeleton rows={3} />
          </DashboardSectionSkeleton>
        ) : (
          <DashboardSection title="Recent User Activity" icon={Activity}>
            <ActivityList items={data.recentUserActivity} />
          </DashboardSection>
        )}
      </div>
    </div>
  );
}
