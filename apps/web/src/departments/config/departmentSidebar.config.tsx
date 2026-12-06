import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  FilePlus2,
  FileSpreadsheet,
  CheckSquare,
} from "lucide-react";
import {
  DEPARTMENT_ROLES,
  type DepartmentRoleCode,
  type DepartmentSessionUser,
} from "@/departments/types/auth.types.department";
import { hasAnyRole } from "../utils/role.util";

export interface DepartmentNavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  /** Enforces exact path matching so sibling sub-routes do not stay highlighted */
  end?: boolean;
  /** Role codes permitted to see this navigation item */
  requiredRoles: readonly DepartmentRoleCode[];
}

export interface DepartmentNavGroup {
  group: "Main" | "Requisitions";
  items: DepartmentNavItem[];
}

/**
 * Full navigation definition for the Department Portal sidebar.
 * UX visibility is filtered per user role via `getFilteredDepartmentNavGroups`.
 */
export const DEPARTMENT_SIDEBAR_GROUPS: readonly DepartmentNavGroup[] = [
  {
    group: "Main",
    items: [
      {
        label: "Dashboard",
        to: "/department/dashboard",
        icon: LayoutDashboard,
        requiredRoles: DEPARTMENT_ROLES,
      },
    ],
  },
  {
    group: "Requisitions",
    items: [
      {
        label: "New Requisition",
        to: "/department/requisitions/new",
        icon: FilePlus2,
        requiredRoles: DEPARTMENT_ROLES,
      },
      {
        label: "My Requisitions",
        to: "/department/requisitions",
        icon: FileSpreadsheet,
        end: true,
        requiredRoles: DEPARTMENT_ROLES,
      },
      {
        label: "Approvals",
        to: "/department/requisitions/approvals",
        icon: CheckSquare,
        requiredRoles: ["DEPARTMENT_HEAD"],
      },
    ],
  },
] as const;

/**
 * Filters sidebar navigation groups and items based on the authenticated user's roles.
 * Strips unauthorized items and omits any group that ends up empty.
 *
 * @param user - Authenticated department session user.
 * @returns Filtered navigation groups safe to render for the user.
 */
export function getFilteredDepartmentNavGroups(
  user: DepartmentSessionUser,
): DepartmentNavGroup[] {
  return DEPARTMENT_SIDEBAR_GROUPS.map((section) => ({
    ...section,
    items: section.items.filter((item) =>
      hasAnyRole(user, [...item.requiredRoles]),
    ),
  })).filter((section) => section.items.length > 0);
}
