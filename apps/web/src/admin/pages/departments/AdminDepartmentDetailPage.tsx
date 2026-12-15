/**
 * @file AdminDepartmentDetailPage.tsx
 * @description `/admin/departments/:id` detail view with edit form, head assignment confirmation dialog, and active staff list.
 */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Search, UserCheck } from "lucide-react";
import { Link, useParams } from "react-router";
import { ApiError } from "@/lib/api";
import { notify } from "@/components/toast/Notify";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchAdminDepartmentDetail,
  fetchAdminDepartments,
  fetchAdminDepartmentStations,
  updateAdminDepartment,
  type AdminStationOption,
} from "../../api/departments.api";
import { fetchAdminUsers } from "../../api/users.api";

import { EmptyState } from "@/admin/shared/EmptyState";
import { StatusPill } from "@/admin/shared/StatusPill";
import { UserAvatar } from "@/admin/shared/UserAvatar";
import type {
  DepartmentDetail,
  DepartmentListItem,
} from "../../types/departments.types";

interface HeadCandidateOption {
  id: string;
  fullName: string;
  username?: string;
}

function extractActiveHeadCandidates(usersRes: unknown): HeadCandidateOption[] {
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

  return rawItems
    .filter((u): u is Record<string, unknown> =>
      Boolean(u && typeof u === "object"),
    )
    .filter((u) => {
      if (typeof u.isActive === "boolean" && !u.isActive) return false;
      const statusVal = String(u.status ?? "").toUpperCase();
      return (
        statusVal !== "INACTIVE" &&
        statusVal !== "SUSPENDED" &&
        statusVal !== "DISABLED" &&
        statusVal !== "LOCKED"
      );
    })
    .map((u) => ({
      id: String(u.id ?? ""),
      fullName: String(
        u.fullName ?? u.fullname ?? u.name ?? u.username ?? u.id ?? "",
      ),
      username: typeof u.username === "string" ? u.username : undefined,
    }))
    .filter((u) => Boolean(u.id));
}

/**
 * Renders `/admin/departments/:id` with metadata editing, Department Head reassignment, and active member list.
 */
export function AdminDepartmentDetailPage() {
  const { id = "" } = useParams();

  const [dept, setDept] = useState<DepartmentDetail | null>(null);
  const [allDepts, setAllDepts] = useState<DepartmentListItem[]>([]);
  const [stations, setStations] = useState<AdminStationOption[]>([]);
  const [userCandidates, setUserCandidates] = useState<HeadCandidateOption[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Edit form
  const [name, setName] = useState("");
  const [stationId, setStationId] = useState("");
  const [parentId, setParentId] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Head assignment modal
  const [headModalOpen, setHeadModalOpen] = useState(false);
  const [selectedHeadId, setSelectedHeadId] = useState("");
  const [headSearch, setHeadSearch] = useState("");
  const [headError, setHeadError] = useState<string | null>(null);
  const [savingHead, setSavingHead] = useState(false);
  const [loadingHeads, setLoadingHeads] = useState(false);

  const loadHeadCandidates = useCallback(async () => {
    setLoadingHeads(true);
    try {
      const usersRes = await fetchAdminUsers({ status: "ACTIVE", limit: 200 });
      setUserCandidates(extractActiveHeadCandidates(usersRes));
    } catch {
      // Fall back to `dept.members` if users query fails
    } finally {
      setLoadingHeads(false);
    }
  }, []);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, list, stationList, usersRes] = await Promise.all([
        fetchAdminDepartmentDetail(id),
        fetchAdminDepartments(true),
        fetchAdminDepartmentStations().catch(() => []),
        fetchAdminUsers({ status: "ACTIVE", limit: 200 }).catch(() => null),
      ]);
      setDept(detail);
      setAllDepts(list.filter((item) => item.id !== id));
      setStations(stationList);
      if (usersRes) {
        setUserCandidates(extractActiveHeadCandidates(usersRes));
      }
      setName(detail.name);
      setStationId(detail.stationId ?? "");
      setParentId(detail.parentId ?? "");
      setIsActive(detail.isActive);
      setSelectedHeadId(detail.headUserId ?? "");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load department.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div aria-busy="true" className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-32 w-full rounded-md" />
        <Skeleton className="h-64 w-full rounded-md" />
      </div>
    );
  }

  if (error || !dept) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Link
          to="/admin/departments"
          className="inline-flex items-center gap-1.5 text-xs text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Departments
        </Link>
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-4 text-xs text-destructive"
        >
          {error ?? "Department not found."}
        </div>
      </div>
    );
  }

  // Merge active users, department members, and current assigned head (deduplicated by ID)
  const headSelectOptions: HeadCandidateOption[] = (() => {
    const map = new Map<string, HeadCandidateOption>();

    for (const u of userCandidates) {
      map.set(u.id, u);
    }

    for (const m of dept.members ?? []) {
      if (!m.id) continue;
      const existing = map.get(m.id);
      map.set(m.id, {
        id: m.id,
        fullName: existing?.fullName || m.fullName || m.username || m.id,
        username: existing?.username ?? m.username,
      });
    }

    if (dept.headUserId) {
      const existing = map.get(dept.headUserId);
      map.set(dept.headUserId, {
        id: dept.headUserId,
        fullName: existing?.fullName || dept.headName || dept.headUserId,
        username: existing?.username,
      });
    }

    return Array.from(map.values());
  })();

  const filteredHeadOptions = headSelectOptions.filter((u) => {
    if (u.id === selectedHeadId) return true;
    const q = headSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      (u.username ?? "").toLowerCase().includes(q)
    );
  });

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setBanner(null);
    setSavingEdit(true);

    try {
      await updateAdminDepartment(dept.id, {
        name: name.trim(),
        stationId: stationId ? stationId : null,
        parentId: parentId || null,
        isActive,
      });
      notify.success({
        title: "Department updated",
        description:
          "Department details and station assignment have been saved.",
      });
      setBanner("Department details updated.");
      await loadDetail();
    } catch (err: unknown) {
      setEditError(
        err instanceof ApiError ? err.message : "Could not update department.",
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const targetDepartmentId = (dept?.id || id).trim();

  const handleAssignHead = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeadError(null);
    setBanner(null);

    if (!targetDepartmentId) {
      setHeadError("Missing department ID; reload the page and try again.");
      return;
    }

    setSavingHead(true);
    try {
      await updateAdminDepartment(targetDepartmentId, {
        headId: selectedHeadId ? selectedHeadId : null,
        headUserId: selectedHeadId ? selectedHeadId : null,
      });
      notify.success({
        title: "Department Head updated",
        description: "Department Head assignment has been saved.",
      });
      setHeadModalOpen(false);
      setBanner("Department Head assignment updated.");
      await loadDetail();
    } catch (err: unknown) {
      console.error("[handleAssignHead]", err);
      if (err instanceof ApiError) {
        setHeadError(err.message || "Could not assign Department Head.");
      } else if (err instanceof Error) {
        setHeadError(err.message || "Could not assign Department Head.");
      } else {
        setHeadError("Could not assign Department Head.");
      }
    } finally {
      setSavingHead(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link
        to="/admin/departments"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Departments &amp; Stores
      </Link>

      {banner ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-md border border-success/40 bg-success/15 p-3 text-xs text-success"
        >
          {banner}
        </div>
      ) : null}

      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-semibold">
              {dept.code}
            </span>
            <h1 className="text-lg font-bold text-foreground">{dept.name}</h1>
            <StatusPill
              label={dept.isActive ? "Active" : "Inactive"}
              tone={dept.isActive ? "success" : "neutral"}
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Station:{" "}
            <strong className="text-foreground">
              {dept.stationName ?? "—"}
            </strong>{" "}
            &bull; Current Head:{" "}
            <strong className="text-foreground">
              {dept.headName ?? "Unassigned"}
            </strong>
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setHeadError(null);
            setHeadSearch("");
            setSelectedHeadId(dept.headUserId ?? "");
            setHeadModalOpen(true);
            void loadHeadCandidates();
          }}
          className="rounded-md text-xs"
        >
          <UserCheck aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
          Assign / Replace Head
        </Button>
      </div>

      {/* Edit Form */}
      <form
        onSubmit={handleSaveDetails}
        className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs"
      >
        <h2 className="text-sm font-semibold text-foreground">
          Department Settings
        </h2>

        {editError ? (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
          >
            {editError}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">
              Code (immutable)
            </Label>
            <Input
              readOnly
              value={dept.code}
              className="rounded-md bg-muted font-mono text-xs"
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="edit-dept-name">Name</Label>
            <Input
              id="edit-dept-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md"
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="edit-dept-station">Station</Label>
            <select
              id="edit-dept-station"
              value={stationId}
              disabled={savingEdit}
              onChange={(e) => setStationId(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground"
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
          </div>

          <div className="space-y-1">
            <Label htmlFor="edit-dept-parent">Parent department</Label>
            <select
              id="edit-dept-parent"
              value={parentId}
              onChange={(e) => setParentId(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
            >
              <option value="">None</option>
              {allDepts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="edit-dept-active"
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            className="h-4 w-4 rounded-md border-border accent-primary"
          />
          <Label htmlFor="edit-dept-active" className="text-xs">
            Active department (deactivating may be blocked if active staff or
            open requisitions exist)
          </Label>
        </div>

        <div className="flex justify-end border-t border-border pt-3">
          <Button
            type="submit"
            disabled={savingEdit}
            className="rounded-md bg-primary text-primary-foreground"
          >
            {savingEdit ? "Saving..." : "Save changes"}
          </Button>
        </div>
      </form>

      {/* Active Staff List */}
      <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-foreground">
          Active Staff ({dept.members?.length ?? 0})
        </h2>

        {!dept.members || dept.members.length === 0 ? (
          <EmptyState
            title="No active members"
            description="Assign staff members to this department from Users & Roles."
          />
        ) : (
          <div className="divide-y divide-border rounded-md border border-border">
            {dept.members.map((member) => (
              <div
                key={member.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <UserAvatar
                    name={member.fullName || member.username}
                    size="sm"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/admin/users/${member.id}`}
                        className="font-semibold text-foreground hover:underline"
                      >
                        {member.fullName}
                      </Link>
                      {member.isHead || member.id === dept.headUserId ? (
                        <StatusPill label="Department Head" tone="success" />
                      ) : null}
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      @{member.username}{" "}
                      {member.staffId ? `• ${member.staffId}` : ""}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {member.roles.join(", ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Assign / Replace Head Confirmation Dialog */}
      {headModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-head-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
            <h2
              id="assign-head-title"
              className="text-base font-semibold text-foreground"
            >
              Assign or Replace Department Head
            </h2>

            <div className="mt-3 flex items-start gap-2.5 rounded-md border border-warning/40 bg-warning/20 p-3 text-xs text-warning-foreground dark:text-warning">
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <span>
                The previous Department Head will become ordinary department
                staff. Open requisitions awaiting approval may block this
                change.
              </span>
            </div>

            <form onSubmit={handleAssignHead} className="mt-4 space-y-4">
              {headError ? (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
                >
                  {headError}
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="search-dept-head">Filter users</Label>
                <div className="relative">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-muted-foreground"
                  />
                  <Input
                    id="search-dept-head"
                    type="search"
                    placeholder="Search by full name or @username..."
                    value={headSearch}
                    disabled={savingHead}
                    onChange={(e) => setHeadSearch(e.target.value)}
                    className="h-8 rounded-md pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="select-dept-head">
                  {loadingHeads
                    ? "Select user (loading...)"
                    : `Select user (${filteredHeadOptions.length})`}
                </Label>
                <select
                  id="select-dept-head"
                  value={selectedHeadId}
                  disabled={savingHead}
                  onChange={(e) => setSelectedHeadId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">-- Unassigned --</option>
                  {filteredHeadOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                      {u.username ? ` (@${u.username})` : ""}
                    </option>
                  ))}
                </select>
                {headSearch.trim() && filteredHeadOptions.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">
                    No matching users found for &ldquo;{headSearch.trim()}
                    &rdquo;.
                  </p>
                ) : null}
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={savingHead}
                  onClick={() => setHeadModalOpen(false)}
                  className="rounded-md"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={savingHead}
                  className="rounded-md bg-primary text-primary-foreground"
                >
                  {savingHead ? "Updating..." : "Confirm assignment"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
