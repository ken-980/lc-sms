/**
 * @file AdminUsersPage.tsx
 * @description `/admin/users` directory with URL-synced search/filters, pagination, responsive mobile cards, and user provisioning.
 */
import { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { Link, useRouteLoaderData, useSearchParams } from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchAdminDepartments } from "../../api/departments.api";
import { fetchAdminUsers } from "../../api/users.api";
import { DataTable, type DataTableColumn } from "../../shared/DataTable";
import { DataTableSkeleton } from "../../shared/DataTableSkeleton";
import { EmptyState } from "../../shared/EmptyState";
import { StatusPill } from "../../shared/StatusPill";
import { UserAvatar } from "../../shared/UserAvatar";
import { CreateUserDialog } from "../../components/users/CreateUserDialog";
import { OneTimeCredentialsDialog } from "../../components/users/OneTimeCredentialsDialog";
import { getAdminDashboardRole } from "../../helpers/getAdminDashboardRole";
import type { DepartmentListItem } from "../../types/departments.types";
import { normalizeRoleCodes } from "../../helpers/roleCode";

import type {
  AdminUserListItem,
  ProvisionedCredentials,
  RoleOption,
  UsersListMeta,
} from "../../types/users.types";

const FALLBACK_ROLE_OPTIONS: RoleOption[] = [
  { code: "DEPARTMENT_STAFF", label: "Department Staff" },
  { code: "DEPARTMENT_HEAD", label: "Department Head" },
  { code: "STOREKEEPER", label: "Storekeeper" },
  { code: "STORE_SENIOR", label: "Senior Storekeeper" },
  { code: "STOCK_CONTROL_OFFICER", label: "Stock Control Officer" },
  { code: "SYSTEM_ADMIN", label: "System Administrator" },
];

interface AdminRootLoaderData {
  user?: { roles?: string[] };
}

function getStatusTone(status: AdminUserListItem["status"]) {
  if (status === "ACTIVE") return "success" as const;
  if (status === "SUSPENDED" || status === "LOCKED")
    return "destructive" as const;
  return "warning" as const;
}

/**
 * Renders the searchable, filterable Admin Users directory.
 */
export function AdminUsersPage() {
  const rootData = useRouteLoaderData("admin-root") as
    | AdminRootLoaderData
    | undefined;
  const isSuperAdmin =
    getAdminDashboardRole(rootData?.user?.roles ?? []) === "SUPER_ADMIN";

  const [searchParams, setSearchParams] = useSearchParams();
  const qParam = searchParams.get("q") ?? "";
  const roleParam = searchParams.get("role") ?? "";
  const statusParam = searchParams.get("status") ?? "";
  const deptParam = searchParams.get("departmentId") ?? "";
  const pageParam = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);

  const [searchInput, setSearchInput] = useState(qParam);
  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [meta, setMeta] = useState<UsersListMeta | undefined>(undefined);
  const [roleOptions, setRoleOptions] = useState<RoleOption[]>(
    FALLBACK_ROLE_OPTIONS,
  );
  const [departments, setDepartments] = useState<DepartmentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(
    searchParams.get("action") === "create",
  );
  const [issuedCredentials, setIssuedCredentials] =
    useState<ProvisionedCredentials | null>(null);

  // Debounce search query into URL
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (searchInput !== qParam) {
        const next = new URLSearchParams(searchParams);
        if (searchInput.trim()) {
          next.set("q", searchInput.trim());
        } else {
          next.delete("q");
        }
        next.set("page", "1");
        setSearchParams(next, { replace: true });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [qParam, searchInput, searchParams, setSearchParams]);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, deptList] = await Promise.all([
        fetchAdminUsers({
          search: qParam || undefined,
          role: roleParam || undefined,
          status: statusParam || undefined,
          departmentId: deptParam || undefined,
          page: pageParam,
          limit: 15,
        }),
        fetchAdminDepartments(true),
      ]);

      setUsers(usersRes.users);
      setMeta(usersRes.meta);
      if (usersRes.roleOptions && usersRes.roleOptions.length > 0) {
        const normalized = Array.from(
          new Map(
            usersRes.roleOptions.map((r) => {
              const code = normalizeRoleCodes([r.code])[0] ?? r.code;
              return [
                code,
                {
                  ...r,
                  code,
                  label:
                    code === "SENIOR_STORE_KEEPER" &&
                    /senior\s*store/i.test(r.label)
                      ? "Senior Storekeeper"
                      : r.label,
                },
              ];
            }),
          ).values(),
        );
        setRoleOptions(normalized);
      }
      setDepartments(deptList);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [deptParam, pageParam, qParam, roleParam, statusParam]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    next.set("page", "1");
    setSearchParams(next);
  };

  const columns: DataTableColumn<AdminUserListItem>[] = [
    {
      key: "name",
      header: "User",
      render: (u) => (
        <Link
          to={`/admin/users/${u.id}`}
          className="flex items-center gap-2.5 hover:underline"
        >
          <UserAvatar
            name={u.fullName || u.username}
            src={u.profileImageUrl ?? undefined}
            size="sm"
          />
          <div>
            <div className="font-semibold text-foreground">{u.fullName}</div>
            <div className="text-[11px] text-muted-foreground">{u.email}</div>
          </div>
        </Link>
      ),
    },
    {
      key: "username",
      header: "Username",
      render: (u) => <span className="font-mono">{u.username}</span>,
    },
    {
      key: "staffId",
      header: "Staff ID",
      render: (u) => (
        <span className="font-mono text-muted-foreground">
          {u.staffId ?? "—"}
        </span>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (u) => (
        <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px]">
          {u.roles[0] ?? "UNASSIGNED"}
        </span>
      ),
    },
    {
      key: "org",
      header: "Department / Station",
      render: (u) => <span>{u.departmentName ?? u.stationName ?? "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (u) => (
        <StatusPill label={u.status} tone={getStatusTone(u.status)} />
      ),
    },
    {
      key: "mfa",
      header: "MFA",
      render: (u) => (
        <StatusPill
          label={u.mfaEnabled ? "Enrolled" : "Pending"}
          tone={u.mfaEnabled ? "success" : "warning"}
        />
      ),
    },
    {
      key: "lastLogin",
      header: "Last Login",
      align: "right",
      render: (u) => (
        <span className="text-muted-foreground">
          {u.lastLoginAt ?? "Never"}
        </span>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Users &amp; Roles
          </h1>
          <p className="text-xs text-muted-foreground">
            Provision staff accounts, manage role assignments, and monitor
            account security states.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="rounded-md bg-primary text-primary-foreground"
        >
          <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
          Create user
        </Button>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-card p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
          />
          <Input
            aria-label="Search users"
            placeholder="Search name, username, staff ID..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="rounded-md pl-9 text-xs"
          />
        </div>

        <select
          aria-label="Filter by role"
          value={roleParam}
          onChange={(e) => updateFilter("role", e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
        >
          <option value="">All roles</option>
          {roleOptions.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by status"
          value={statusParam}
          onChange={(e) => updateFilter("status", e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
        >
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="LOCKED">Locked</option>
        </select>

        <select
          aria-label="Filter by department"
          value={deptParam}
          onChange={(e) => updateFilter("departmentId", e.target.value)}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground"
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {error ? (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <div aria-busy="true">
          <DataTableSkeleton columns={5} rows={6} />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          title="No matching users"
          description="Try clearing your search filters or create a new user account."
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block">
            <DataTable columns={columns} rows={users} getRowKey={(u) => u.id} />
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {users.map((u) => (
              <Link
                key={u.id}
                to={`/admin/users/${u.id}`}
                className="block space-y-3 rounded-md border border-border bg-card p-4 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <UserAvatar
                      name={u.fullName || u.username}
                      src={u.profileImageUrl ?? undefined}
                      size="sm"
                    />
                    <div>
                      <div className="text-xs font-semibold text-foreground">
                        {u.fullName}
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        @{u.username} {u.staffId ? `• ${u.staffId}` : ""}
                      </div>
                    </div>
                  </div>
                  <StatusPill label={u.status} tone={getStatusTone(u.status)} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                  <span className="font-mono text-[11px] text-foreground">
                    {u.roles[0] ?? "UNASSIGNED"}
                  </span>
                  <StatusPill
                    label={u.mfaEnabled ? "MFA On" : "MFA Off"}
                    tone={u.mfaEnabled ? "success" : "warning"}
                  />
                </div>
              </Link>
            ))}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 ? (
            <div className="flex items-center justify-between rounded-md border border-border bg-card px-4 py-3 text-xs">
              <span className="text-muted-foreground">
                Page {meta.page} of {meta.totalPages} ({meta.total} users)
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page <= 1}
                  onClick={() => updateFilter("page", String(meta.page - 1))}
                  className="h-7 rounded-md px-2.5 text-xs"
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => updateFilter("page", String(meta.page + 1))}
                  className="h-7 rounded-md px-2.5 text-xs"
                >
                  Next
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}

      <CreateUserDialog
        open={createOpen}
        isSuperAdmin={isSuperAdmin}
        roleOptions={roleOptions}
        departments={departments}
        onClose={() => setCreateOpen(false)}
        onCreated={(creds) => {
          setCreateOpen(false);
          setIssuedCredentials(creds);
          void loadDirectory();
        }}
      />

      <OneTimeCredentialsDialog
        credentials={issuedCredentials}
        onClose={() => setIssuedCredentials(null)}
      />
    </div>
  );
}
