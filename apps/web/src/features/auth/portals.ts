export type Portal =
  | "SUPER_ADMIN"
  | "SYSTEM_ADMIN"
  | "DEPARTMENT_HEAD"
  | "DEPARTMENT_STAFF";

export type Area = "user" | "admin";

export const portals: Record<Portal, { label: string; area: Area }> = {
  DEPARTMENT_HEAD: { label: "Department Head", area: "user" },
  DEPARTMENT_STAFF: { label: "Staff", area: "user" },
  SUPER_ADMIN: { label: "Super Admin", area: "admin" },
  SYSTEM_ADMIN: { label: "System Administrator", area: "admin" },
};

export const areaEntry: Record<Area, string> = {
  user: "/",
  admin: "/admin",
};

export const areaHome: Record<Area, string> = {
  user: "/dashboard",
  admin: "/admin/dashboard",
};

const ADMIN_ROLES = ["SUPER_ADMIN", "SYSTEM_ADMIN"];

export function areaForRoles(roles: string[]): Area {
  return roles.some((role) => ADMIN_ROLES.includes(role)) ? "admin" : "user";
}