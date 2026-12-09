/**
 * @file admin-dashboard.types.ts
 * @description Shared TypeScript types for Admin and Super Admin operational dashboards.
 */

export type DashboardVariation = "A" | "B" | "C";

export type TrendTone = "positive" | "negative" | "neutral";

export type TrendDirection = "up" | "down" | "flat";

export type KpiIconKey =
  | "users"
  | "pending-setup"
  | "locked"
  | "departments"
  | "stores"
  | "requisitions"
  | "shield"
  | "sessions"
  | "failed-login"
  | "reauth"
  | "audit"
  | "mfa";

export type StatusTone =
  | "success"
  | "warning"
  | "destructive"
  | "neutral"
  | "info";

export type SeverityLevel = "critical" | "high" | "medium" | "low";

export type HealthState = "up" | "degraded" | "down";

export interface TrendInfo {
  value: string;
  direction: TrendDirection;
  tone: TrendTone;
}

export interface KpiMetricItem {
  id: string;
  label: string;
  value: string | number;
  secondaryNote: string;
  iconKey: KpiIconKey;
  to: string;
  trend?: TrendInfo;
  sparkline?: number[];
}

export interface PriorityKpiMetricItem extends KpiMetricItem {
  progressCurrent: number;
  progressTotal: number;
  actionLabel: string;
}

export interface BreakdownEntry {
  id: string;
  label: string;
  count: number;
  total: number;
  subtitle?: string;
}

export interface AccountAttentionEntry {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  reason: string;
  detail: string;
  actionLabel: string;
  to: string;
  tone: StatusTone;
}

export interface ActivityFeedEntry {
  id: string;
  actorName: string;
  actorRole: string;
  summary: string;
  target: string;
  relativeTime: string;
  tone: StatusTone;
}

export interface AuditEventRow {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  module: string;
  resultLabel: string;
  resultTone: StatusTone;
}

export interface QuickActionItem {
  id: string;
  label: string;
  description: string;
  to?: string;
  destructive?: boolean;
  requiresSuperAdmin?: boolean;
}

export interface BarChartPoint {
  id: string;
  label: string;
  value: number;
  highlighted?: boolean;
}

export interface SecurityEventEntry {
  id: string;
  title: string;
  detail: string;
  actorOrSource: string;
  relativeTime: string;
  severity: SeverityLevel;
}

export interface ActiveSessionRow {
  id: string;
  userName: string;
  userRole: string;
  avatarUrl?: string;
  portal: string;
  ipAddress: string;
  lastActive: string;
}

export interface SystemHealthEntry {
  id: string;
  service: string;
  state: HealthState;
  latencyMs: number;
  note: string;
}

export interface AdminDashboardData {
  kpis: KpiMetricItem[];
  priorityKpis: [PriorityKpiMetricItem, PriorityKpiMetricItem];
  usersByRole: BreakdownEntry[];
  accountsNeedingAttention: AccountAttentionEntry[];
  recentUserActivity: ActivityFeedEntry[];
  recentAuditEvents: AuditEventRow[];
  quickActions: QuickActionItem[];
}

export interface SuperAdminDashboardData {
  kpis: KpiMetricItem[];
  priorityKpis: [PriorityKpiMetricItem, PriorityKpiMetricItem];
  securityEvents: SecurityEventEntry[];
  failedLoginsSeries: BarChartPoint[];
  failedLoginsAverage: number;
  privilegedActions: ActivityFeedEntry[];
  activeSessions: ActiveSessionRow[];
  systemHealth: SystemHealthEntry[];
  quickActions: QuickActionItem[];
}
