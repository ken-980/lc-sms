/**
 * @file KpiIconBadge.tsx
 * @description Circular yellow icon badge used exclusively on KPI tiles.
 */

import {
  Activity,
  Building2,
  ClipboardList,
  KeyRound,
  Lock,
  MonitorSmartphone,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { KpiIconKey } from "../types/admin-dashboard.types";

const KPI_ICON_MAP: Record<KpiIconKey, LucideIcon> = {
  users: Users,
  "pending-setup": UserPlus,
  locked: Lock,
  departments: Building2,
  stores: Activity,
  requisitions: ClipboardList,
  shield: ShieldCheck,
  sessions: MonitorSmartphone,
  "failed-login": ShieldAlert,
  reauth: KeyRound,
  audit: ScrollText,
  mfa: UserCheck,
};

export interface KpiIconBadgeProps {
  iconKey: KpiIconKey;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Renders a circular yellow badge containing a contextual Lucide icon.
 */
export function KpiIconBadge({
  iconKey,
  size = "sm",
  className,
}: KpiIconBadgeProps) {
  const Icon = KPI_ICON_MAP[iconKey];

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-highlight text-highlight-foreground",
        size === "sm" ? "h-8 w-8" : "h-10 w-10",
        className,
      )}
    >
      <Icon className={size === "sm" ? "h-4 w-4" : "h-5 w-5"} />
    </span>
  );
}
