/**
 * @file AdminDepartmentsPage.tsx
 * @description `/admin/departments` directory with search, inactive filter, create/edit modals, and responsive cards.
 */
import { useCallback, useEffect, useState } from "react";
import { Building2, Pencil, Plus, Search, X } from "lucide-react";
import { Link } from "react-router";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { notify } from "@/components/toast/Notify";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createAdminDepartment,
  fetchAdminDepartmentStations,
  fetchAdminDepartments,
  updateAdminDepartment,
  type AdminStationOption,
} from "../../api/departments.api";
import { fetchAdminUsers } from "../../api/users.api";
import { DataTable, type DataTableColumn } from "../../shared/DataTable";
import { DataTableSkeleton } from "../../shared/DataTableSkeleton";
import { EmptyState } from "../../shared/EmptyState";
import { StatusPill } from "../../shared/StatusPill";
import type { DepartmentListItem } from "../../types/departments.types";

interface HeadOption {
  id: string;
  fullName: string;
  username?: string;
}

/**
 * Renders the Departments & Stores administrative directory.
 */
export function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<DepartmentListItem[]>([]);
  const [stations, setStations] = useState<AdminStationOption[]>([]);
  const [headOptions, setHeadOptions] = useState<HeadOption[]>([]);

  const [search, setSearch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(true);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "INACTIVE"
  >("ALL");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit modal state (`editingDept === null` means Create mode)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentListItem | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [stationId, setStationId] = useState("");
  const [headId, setHeadId] = useState("");
  const [headSearch, setHeadSearch] = useState("");
  const [parentId, setParentId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [modalError, setModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isEdit = Boolean(editingDept);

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

  const loadModalOptions = useCallback(
    async (targetDept?: DepartmentListItem | null) => {
      try {
        const stationList = await fetchAdminDepartmentStations();
        setStations(stationList);

        if (!targetDept) {
          setHeadOptions([]);
          return;
        }

        const usersRes = await fetchAdminUsers({
          status: "ACTIVE",
          departmentId: targetDept.id,
          limit: 200,
        }).catch(() => ({
          items: [],
        }));

        const recContainer =
          usersRes && typeof usersRes === "object"
            ? (usersRes as Record<string, unknown>)
            : {};
        const rawItems = Array.isArray(usersRes)
          ? usersRes
          : Array.isArray(recContainer.items)
            ? recContainer.items
            : Array.isArray(recContainer.users)
              ? recContainer.users
              : Array.isArray(recContainer.data)
                ? recContainer.data
                : [];

        const mappedUsers: HeadOption[] = rawItems
          .filter((u): u is Record<string, unknown> =>
            Boolean(u && typeof u === "object"),
          )
          .filter((u) => {
            if (typeof u.isActive === "boolean" && !u.isActive) return false;
            const statusVal = String(u.status ?? "").toUpperCase();
            if (
              statusVal === "INACTIVE" ||
              statusVal === "SUSPENDED" ||
              statusVal === "DISABLED" ||
              statusVal === "LOCKED"
            ) {
              return false;
            }
            const userDeptId =
              typeof u.departmentId === "string"
                ? u.departmentId
                : typeof (u.department as { id?: unknown } | undefined)?.id ===
                    "string"
                  ? (u.department as { id: string }).id
                  : undefined;
            return !userDeptId || userDeptId === targetDept.id;
          })
          .map((u) => ({
            id: String(u.id ?? ""),
            fullName: String(
              u.fullName ?? u.fullname ?? u.name ?? u.username ?? u.id ?? "",
            ),
            username: typeof u.username === "string" ? u.username : undefined,
          }))
          .filter((u) => Boolean(u.id));

        setHeadOptions(mappedUsers);
      } catch {
        // Station errors are handled on load
      }
    },
    [],
  );

  useEffect(() => {
    void loadDepartments();
  }, [loadDepartments]);

  const openCreateModal = () => {
    setEditingDept(null);
    setCode("");
    setName("");
    setShortName("");
    setStationId("");
    setHeadId("");
    setHeadSearch("");
    setHeadOptions([]);
    setParentId("");
    setIsActive(true);
    setFieldErrors({});
    setModalError(null);
    setModalOpen(true);
    void loadModalOptions(null);
  };

  const openEditModal = (dept: DepartmentListItem) => {
    setEditingDept(dept);
    setCode(dept.code);
    setName(dept.name);
    setShortName(dept.shortName ?? "");
    setStationId(dept.stationId ?? "");
    setHeadId(dept.headUserId ?? "");
    setHeadSearch("");
    setParentId(dept.parentId ?? "");
    setIsActive(dept.isActive);
    setFieldErrors({});
    setModalError(null);
    setModalOpen(true);
    void loadModalOptions(dept);
  };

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

  // Include current assigned head if not present in the fetched active department members slice
  const combinedHeads: HeadOption[] = (() => {
    const map = new Map<string, HeadOption>();
    for (const h of headOptions) {
      map.set(h.id, h);
    }
    if (editingDept?.headUserId) {
      const existing = map.get(editingDept.headUserId);
      map.set(editingDept.headUserId, {
        id: editingDept.headUserId,
        fullName:
          existing?.fullName || editingDept.headName || editingDept.headUserId,
        username: existing?.username,
      });
    }
    return Array.from(map.values());
  })();

  const filteredHeads = combinedHeads.filter((u) => {
    if (u.id === headId) return true;
    const q = headSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      (u.username ?? "").toLowerCase().includes(q)
    );
  });

  const handleSubmitModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setModalError(null);

    const trimmedName = name.trim();
    const trimmedCode = code.trim().toUpperCase();
    const normalizedShortName = shortName.trim() || null;
    const nextFieldErrors: Record<string, string> = {};

    if (!isEdit && !trimmedCode) {
      nextFieldErrors.code = "Department code is required.";
    }
    if (trimmedName.length < 2 || trimmedName.length > 120) {
      nextFieldErrors.name =
        "Department name must be between 2 and 120 characters.";
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setSubmitting(true);
    try {
      const normalizedStationId = stationId ? stationId : null;
      const normalizedHeadId = headId ? headId : null;

      if (isEdit && editingDept) {
        await updateAdminDepartment(editingDept.id, {
          name: trimmedName,
          shortName: normalizedShortName,
          stationId: normalizedStationId,
          headId: normalizedHeadId,
          parentId: parentId || null,
          isActive,
        } as Parameters<typeof updateAdminDepartment>[1]);
        notify.success({
          title: "Department updated",
          description: `${trimmedName} has been updated.`,
        });
      } else {
        await createAdminDepartment({
          code: trimmedCode,
          name: trimmedName,
          shortName: normalizedShortName,
          stationId: normalizedStationId,
          parentId: parentId || null,
          isActive,
        } as Parameters<typeof createAdminDepartment>[0]);
        notify.success({
          title: "Department created",
          description: `${trimmedName} (${trimmedCode}) has been created.`,
        });
      }

      setModalOpen(false);
      setEditingDept(null);
      await loadDepartments();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFieldErrors(extractFieldErrors(err));
        setModalError(
          err.message ||
            (isEdit
              ? "Could not update department."
              : "Could not create department."),
        );
      } else {
        setModalError(
          isEdit
            ? "Could not update department."
            : "Could not create department.",
        );
      }
    } finally {
      setSubmitting(false);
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
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (d) => (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => openEditModal(d)}
          className="h-7 rounded-md px-2.5 text-xs"
        >
          <Pencil aria-hidden="true" className="mr-1 h-3 w-3" />
          Edit
        </Button>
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
            Manage regional department units, stations, and department head
            assignments.
          </p>
        </div>

        <Button
          type="button"
          onClick={openCreateModal}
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
          <DataTableSkeleton columns={7} rows={5} />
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
              <div
                key={d.id}
                className="space-y-2.5 rounded-md border border-border bg-card p-4 shadow-xs"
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
                <Link
                  to={`/admin/departments/${d.id}`}
                  className="block text-sm font-semibold text-foreground hover:underline"
                >
                  {d.name}
                </Link>
                <div className="text-xs text-muted-foreground">
                  Station: {d.stationName ?? "—"} &bull; Head:{" "}
                  {d.headName ?? "Unassigned"}
                </div>
                <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
                  <span>{d.memberCount} members</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => openEditModal(d)}
                    className="h-7 rounded-md px-2.5 text-xs"
                  >
                    <Pencil aria-hidden="true" className="mr-1 h-3 w-3" />
                    Edit
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Create / Edit Department Modal */}
      {modalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dept-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                <h2
                  id="dept-modal-title"
                  className="text-base font-semibold text-foreground"
                >
                  {isEdit ? `Edit Department — ${code}` : "Create Department"}
                </h2>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Close dialog"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                className="h-8 w-8 rounded-md"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleSubmitModal} className="mt-4 space-y-4">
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
                  {isEdit
                    ? "Department code (read-only)"
                    : "Department code * (cannot be changed later)"}
                </Label>
                <Input
                  id="dept-code"
                  placeholder="e.g. SMD-GAR"
                  value={code}
                  disabled={isEdit || submitting}
                  readOnly={isEdit}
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
                  disabled={submitting}
                  onChange={(e) => setName(e.target.value)}
                  className="rounded-md"
                />
                {fieldErrors.name ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.name}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1 text-xs">
                <label
                  htmlFor="dept-short-name"
                  className="font-medium text-foreground"
                >
                  Short name (shown in the ledger)
                </label>
                <Input
                  id="dept-short-name"
                  name="shortName"
                  maxLength={24}
                  placeholder="e.g. Estate, Dir. Sec."
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="dept-station">Station</Label>
                <select
                  id="dept-station"
                  value={stationId}
                  disabled={submitting}
                  onChange={(e) => setStationId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">Unassigned</option>
                  {stations
                    .filter((s) => s.isActive || s.id === stationId)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                </select>
                {fieldErrors.stationId ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.stationId}
                  </p>
                ) : null}
              </div>

              {isEdit ? (
                <div className="space-y-1.5">
                  <Label htmlFor="dept-head">
                    Department Head ({filteredHeads.length})
                  </Label>
                  {filteredHeads.length === 0 ? (
                    <p className="rounded-md border border-border bg-background p-3 text-xs text-muted-foreground">
                      Add staff to this department first, or create a Department
                      Head user in it.
                    </p>
                  ) : (
                    <>
                      <div className="relative">
                        <Search
                          aria-hidden="true"
                          className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-muted-foreground"
                        />
                        <Input
                          id="dept-head-search"
                          type="search"
                          aria-label="Filter department head users"
                          placeholder="Filter members by name or @username..."
                          value={headSearch}
                          disabled={submitting}
                          onChange={(e) => setHeadSearch(e.target.value)}
                          className="h-8 rounded-md pl-8 text-xs"
                        />
                      </div>
                      <select
                        id="dept-head"
                        value={headId}
                        disabled={submitting}
                        onChange={(e) => setHeadId(e.target.value)}
                        className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                      >
                        <option value="">Unassigned</option>
                        {filteredHeads.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName}
                            {u.username ? ` (@${u.username})` : ""}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  {fieldErrors.headId ? (
                    <p role="alert" className="text-xs text-destructive">
                      {fieldErrors.headId}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="space-y-1">
                <Label htmlFor="dept-parent">Parent department</Label>
                <select
                  id="dept-parent"
                  value={parentId}
                  disabled={submitting}
                  onChange={(e) => setParentId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">None (top-level)</option>
                  {departmentList
                    .filter((d) => d.id !== editingDept?.id)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                </select>
              </div>

              {isEdit ? (
                <div className="flex items-center gap-2">
                  <input
                    id="dept-active"
                    type="checkbox"
                    checked={isActive}
                    disabled={submitting}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded-md border-border accent-primary"
                  />
                  <Label htmlFor="dept-active" className="text-xs">
                    Department is active
                  </Label>
                </div>
              ) : null}

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="rounded-md"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="rounded-md bg-primary text-primary-foreground"
                >
                  {submitting
                    ? isEdit
                      ? "Saving..."
                      : "Creating..."
                    : isEdit
                      ? "Save changes"
                      : "Create"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
