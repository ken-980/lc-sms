/**
 * @file adminSidebar.config.tsx
 * @description Role-filtered navigation configuration for the Admin and Super Admin sidebar.
 */

import {
  Building2,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { AdminDashboardRole } from "../helpers/getAdminDashboardRole";

export interface AdminNavItem {
  id: string;
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
  superAdminOnly?: boolean;
}

export interface AdminNavGroup {
  id: string;
  label: string;
  items: AdminNavItem[];
}

export const ADMIN_SIDEBAR_GROUPS: AdminNavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        id: "admin-dashboard",
        label: "Admin Dashboard",
        to: "/admin/dashboard",
        icon: LayoutDashboard,
        end: true,
      },
      {
        id: "super-admin-dashboard",
        label: "Security & Health",
        to: "/admin/super/dashboard",
        icon: ShieldCheck,
        end: true,
        superAdminOnly: true,
      },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    items: [
      {
        id: "users",
        label: "Users & Roles",
        to: "/admin/users",
        icon: Users,
      },
      {
        id: "departments",
        label: "Departments & Stores",
        to: "/admin/departments",
        icon: Building2,
      },
      {
        id: "audit-logs",
        label: "Audit Logs",
        to: "/admin/audit-logs",
        icon: ScrollText,
      },
    ],
  },
];

/**
 * Filters sidebar groups for the active administrative role.
 * Note: Role checks in the frontend are for UX display only; backend APIs enforce security.
 */
export function getFilteredAdminSidebar(
  role: AdminDashboardRole,
): AdminNavGroup[] {
  return ADMIN_SIDEBAR_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) => !item.superAdminOnly || role === "SUPER_ADMIN",
    ),
  })).filter((group) => group.items.length > 0);
}
