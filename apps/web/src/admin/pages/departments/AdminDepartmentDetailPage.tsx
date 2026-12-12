/**
 * @file AdminDepartmentDetailPage.tsx
 * @description `/admin/departments/:id` detail view with edit form, head assignment confirmation dialog, and active staff list.
 */
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, UserCheck } from "lucide-react";
import { Link, useParams } from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchAdminDepartmentDetail,
  fetchAdminDepartments,
  updateAdminDepartment,
} from "../../api/departments.api";

import { EmptyState } from "@/admin/shared/EmptyState";
import { StatusPill } from "@/admin/shared/StatusPill";
import { UserAvatar } from "@/admin/shared/UserAvatar";
import type {
  DepartmentDetail,
  DepartmentListItem,
} from "../../types/departments.types";

/**
 * Renders `/admin/departments/:id` with metadata editing, Department Head reassignment, and active member list.
 */
export function AdminDepartmentDetailPage() {
  const { id = "" } = useParams();

  const [dept, setDept] = useState<DepartmentDetail | null>(null);
  const [allDepts, setAllDepts] = useState<DepartmentListItem[]>([]);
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
  const [headError, setHeadError] = useState<string | null>(null);
  const [savingHead, setSavingHead] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, list] = await Promise.all([
        fetchAdminDepartmentDetail(id),
        fetchAdminDepartments(true),
      ]);
      setDept(detail);
      setAllDepts(list.filter((item) => item.id !== id));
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

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setBanner(null);
    setSavingEdit(true);

    try {
      await updateAdminDepartment(dept.id, {
        name: name.trim(),
        stationId: stationId.trim() || null,
        parentId: parentId || null,
        isActive,
      });
      setBanner("Department details updated.");
      await loadDetail();
    } catch (err: unknown) {
      // Displays exact API refusal blockers (e.g., open requisitions or active members preventing deactivation)
      setEditError(
        err instanceof ApiError ? err.message : "Could not update department.",
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAssignHead = async (e: React.FormEvent) => {
    e.preventDefault();
    setHeadError(null);
    setBanner(null);
    setSavingHead(true);

    try {
      await updateAdminDepartment(dept.id, {
        headUserId: selectedHeadId || null,
      });
      setHeadModalOpen(false);
      setBanner("Department Head assignment updated.");
      await loadDetail();
    } catch (err: unknown) {
      // Displays exact API refusal reason when open requisitions block head replacement
      setHeadError(
        err instanceof ApiError
          ? err.message
          : "Could not assign Department Head.",
      );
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
            Current Head:{" "}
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
            setHeadModalOpen(true);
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
            <Input
              id="edit-dept-station"
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
              className="rounded-md"
            />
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
                <Label htmlFor="select-dept-head">
                  Select active department member
                </Label>
                <select
                  id="select-dept-head"
                  value={selectedHeadId}
                  onChange={(e) => setSelectedHeadId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                >
                  <option value="">-- Unassigned --</option>
                  {(dept.members ?? []).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} (@{m.username})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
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
