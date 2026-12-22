import { useRouteLoaderData } from "react-router";
import type { StoresSessionLoaderData } from "../types/auth.types.stores";

const ROLE_PERMISSIONS: Record<string, string[]> = {
  STORE_KEEPER: ["item:read"],
  JUNIOR_STORE_KEEPER: ["item:read"],
  SENIOR_STORE_KEEPER: ["item:read", "item:manage-units"],
  STOCK_CONTROL_OFFICER: ["item:read", "item:manage-units", "item:update"],
  ACCOUNTS_OFFICER: ["item:read"],
  INTERNAL_AUDITOR: ["item:read"],
  SUPER_ADMIN: ["item:read", "item:manage-units", "item:update"],
  SYSTEM_ADMIN: ["item:read", "item:manage-units", "item:update"],
};

export function useStoresPermissions() {
  const storekeeperRoot = useRouteLoaderData("storekeeper-root") as
    | StoresSessionLoaderData
    | undefined;
  const storesEntriesRoot = useRouteLoaderData("stores-ledger-entries-root") as
    | StoresSessionLoaderData
    | undefined;

  const user = storekeeperRoot?.user ?? storesEntriesRoot?.user;
  const roles = user?.roles ?? [];
  const explicitPermissions =
    (user as { permissions?: string[] } | undefined)?.permissions ?? [];

  const permissionSet = new Set<string>(explicitPermissions);
  for (const role of roles) {
    for (const perm of ROLE_PERMISSIONS[role] ?? []) {
      permissionSet.add(perm);
    }
  }

  const hasPermission = (permission: string) => permissionSet.has(permission);

  return { roles, hasPermission };
}
