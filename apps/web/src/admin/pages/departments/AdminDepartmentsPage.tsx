/**
 * @file AdminDepartmentsPage.tsx
 * @description `/admin/departments` directory with search, inactive filter, create dialog, and responsive cards.
 */
import { useCallback, useEffect, useState } from "react";
import { Building2, Plus, Search, X } from "lucide-react";
import { Link } from "react-router";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createAdminDepartment,
  fetchAdminDepartments,
} from "../../api/departments.api";
import { DataTable, type DataTableColumn } from "../../shared/DataTable";
import { DataTableSkeleton } from "../../shared/DataTableSkeleton";
import { EmptyState } from "../../shared/EmptyState";
import { StatusPill } from "../../shared/StatusPill";
import type { DepartmentListItem } from "../../types/departments.types";

/**
 * Renders the Departments & Stores administrative directory.
 */
export function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<DepartmentListItem[]>([]);
  const [search, setSearch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(true);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "INACTIVE"
  >("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [stationId, setStationId] = useState("");
  const [parentId, setParentId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [modalError, setModalError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminDepartments(includeInactive);
      setDepartments(list);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load departments.",
      );
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const departmentList = Array.isArray(departments) ? departments : [];

  const filtered = departmentList.filter((d) => {
    if (statusFilter === "ACTIVE" && !d.isActive) return false;
    if (statusFilter === "INACTIVE" && d.isActive) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      d.name.toLowerCase().includes(q) ||
      d.code.toLowerCase().includes(q) ||
      (d.stationName ?? "").toLowerCase().includes(q) ||
      (d.headName ?? "").toLowerCase().includes(q)
    );
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setModalError(null);

    if (!code.trim() || !name.trim()) {
      setFieldErrors({
        ...(code.trim() ? {} : { code: "Department code is required." }),
        ...(name.trim() ? {} : { name: "Department name is required." }),
      });
      return;
    }

    setCreating(true);
    try {
      await createAdminDepartment({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        stationId: stationId.trim() || null,
        parentId: parentId || null,
        isActive,
      });
      setCode("");
      setName("");
      setStationId("");
      setParentId("");
      setIsActive(true);
      setCreateOpen(false);
      await loadDepartments();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFieldErrors(extractFieldErrors(err));
        setModalError(err.message);
      } else {
        setModalError("Could not create department.");
      }
    } finally {
      setCreating(false);
    }
  };

  const columns: DataTableColumn<DepartmentListItem>[] = [
    {
      key: "code",
      header: "Code",
      render: (d) => <span className="font-mono font-semibold">{d.code}</span>,
    },
    {
      key: "name",
      header: "Department",
      render: (d) => (
        <Link
          to={`/admin/departments/${d.id}`}
          className="font-semibold text-foreground hover:underline"
        >
          {d.name}
        </Link>
      ),
    },
    {
      key: "station",
      header: "Station",
      render: (d) => <span>{d.stationName ?? "—"}</span>,
    },
    {
      key: "head",
      header: "Department Head",
      render: (d) => <span>{d.headName ?? "Unassigned"}</span>,
    },
    {
      key: "members",
      header: "Members",
      render: (d) => <span className="font-mono">{d.memberCount}</span>,
    },
    {
      key: "status",
      header: "Status",
      align: "right",
      render: (d) => (
        <StatusPill
          label={d.isActive ? "Active" : "Inactive"}
          tone={d.isActive ? "success" : "neutral"}
        />
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Departments &amp; Stores
          </h1>
          <p className="text-xs text-muted-foreground">
            Manage regional department units, hierarchy, and department head
            assignments.
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="rounded-md bg-primary text-primary-foreground"
        >
          <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
          Create department
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
          />
          <Input
            aria-label="Search departments"
            placeholder="Search by code, name, station, or head..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rounded-md pl-9 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE")
            }
            className="h-9 rounded-md border border-input bg-background px-3 text-xs"
          >
            <option value="ALL">All statuses</option>
            <option value="ACTIVE">Active only</option>
            <option value="INACTIVE">Inactive only</option>
          </select>

          <label className="inline-flex items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
              className="h-4 w-4 rounded-md border-border accent-primary"
            />
            <span>Include inactive</span>
          </label>
        </div>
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
          <DataTableSkeleton columns={5} rows={5} />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No departments found"
          description="Adjust your search or create a new department unit."
        />
      ) : (
        <>
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              rows={filtered}
              getRowKey={(d) => d.id}
            />
          </div>

          <div className="space-y-3 md:hidden">
            {filtered.map((d) => (
              <Link
                key={d.id}
                to={`/admin/departments/${d.id}`}
                className="block space-y-2.5 rounded-md border border-border bg-card p-4 shadow-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-primary">
                    {d.code}
                  </span>
                  <StatusPill
                    label={d.isActive ? "Active" : "Inactive"}
                    tone={d.isActive ? "success" : "neutral"}
                  />
                </div>
                <div className="text-sm font-semibold text-foreground">
                  {d.name}
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Head: {d.headName ?? "Unassigned"}</span>
                  <span>{d.memberCount} members</span>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}

      {/* Create Department Modal */}
      {createOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-dept-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                <h2
                  id="create-dept-title"
                  className="text-base font-semibold text-foreground"
                >
                  Create Department
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close dialog"
                onClick={() => setCreateOpen(false)}
                className="h-8 w-8 rounded-md"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              {modalError ? (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/15 p-2.5 text-xs text-destructive"
                >
                  {modalError}
                </div>
              ) : null}

              <div className="space-y-1">
                <Label htmlFor="dept-code">
                  Department code * (cannot be changed later)
                </Label>
                <Input
                  id="dept-code"
                  placeholder="e.g. SMD-GAR"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="rounded-md font-mono uppercase"
                />
                {fieldErrors.code ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.code}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="dept-name">Department name *</Label>
                <Input
                  id="dept-name"
                  placeholder="Survey & Mapping Division"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="rounded-md"
                />
                {fieldErrors.name ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.name}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="dept-station">Station</Label>
                <Input
                  id="dept-station"
                  placeholder="Greater Accra"
                  value={stationId}
                  onChange={(e) => setStationId(e.target.value)}
                  className="rounded-md"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="dept-parent">Parent department</Label>
                <select
                  id="dept-parent"
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">None (top-level)</option>
                  {departmentList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="dept-active"
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded-md border-border accent-primary"
                />
                <Label htmlFor="dept-active" className="text-xs">
                  Department is active
                </Label>
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-md"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={creating}
                  className="rounded-md bg-primary text-primary-foreground"
                >
                  {creating ? "Creating..." : "Create"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
