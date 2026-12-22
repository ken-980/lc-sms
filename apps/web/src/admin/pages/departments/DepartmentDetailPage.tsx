/**
 * @file DepartmentDetailPage.tsx
 * @description Department detail view with Assign Department Head restricted to active members.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  assignDepartmentHead,
  fetchDepartmentDetail,
  fetchDepartmentMembers,
} from "../../api/admin.departments.api";
import type {
  DepartmentDetail,
  DepartmentMember,
} from "../../types/department.types";

function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

function isActiveMember(member: DepartmentMember): boolean {
  if (member.isActive === false) return false;
  if (typeof member.status === "string") {
    return member.status.toUpperCase() === "ACTIVE";
  }
  return true;
}

export function DepartmentDetailPage() {
  const { id } = useParams();

  const [department, setDepartment] = useState<DepartmentDetail | null>(null);
  const [members, setMembers] = useState<DepartmentMember[]>([]);
  const [selectedHeadId, setSelectedHeadId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [dept, roster] = await Promise.all([
        fetchDepartmentDetail(id),
        fetchDepartmentMembers(id).catch(() => []),
      ]);
      setDepartment(dept);
      const sourceMembers = roster.length > 0 ? roster : (dept.members ?? []);
      setMembers(sourceMembers);
      setSelectedHeadId(dept.headUserId ?? "");
    } catch (err: unknown) {
      setErrorMessage(
        getApiErrorMessage(err, "Failed to load department details."),
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          isActiveMember(m) &&
          (!id || !m.departmentId || m.departmentId === id),
      ),
    [members, id],
  );

  const handleAssignHead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !selectedHeadId) return;
    setSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const updated = await assignDepartmentHead(id, selectedHeadId);
      setDepartment(updated);
      setSuccessMessage("Department head updated.");
    } catch (err: unknown) {
      setErrorMessage(
        getApiErrorMessage(err, "Failed to assign department head."),
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl rounded-md border border-border bg-card p-6 text-xs text-muted-foreground">
        Loading department...
      </div>
    );
  }

  if (!department) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-4xl rounded-md border border-destructive/40 bg-destructive/15 p-4 text-xs text-destructive"
      >
        {errorMessage ?? "Department not found."}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section className="rounded-md border border-border bg-card p-5 shadow-xs">
        <h1 className="text-xl font-bold text-foreground">{department.name}</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Short name:{" "}
          <span className="font-mono text-foreground">
            {department.shortName || "—"}
          </span>{" "}
          &bull; Current head:{" "}
          <span className="font-medium text-foreground">
            {department.headName || "Unassigned"}
          </span>
        </p>
      </section>

      <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
        <h2 className="text-sm font-semibold text-foreground">
          Assign Department Head
        </h2>

        {errorMessage ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive"
          >
            {errorMessage}
          </div>
        ) : null}

        {successMessage ? (
          <div
            role="status"
            className="rounded-md border border-border bg-muted/60 px-3 py-2 text-xs font-medium text-foreground"
          >
            {successMessage}
          </div>
        ) : null}

        {activeMembers.length === 0 ? (
          <p className="rounded-md border border-border bg-background p-4 text-xs text-muted-foreground">
            Add staff to this department first, or create a Department Head user
            in it.
          </p>
        ) : (
          <form
            onSubmit={(e) => void handleAssignHead(e)}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="min-w-64 flex-1 space-y-1.5">
              <Label htmlFor="department-head-select">Active members</Label>
              <select
                id="department-head-select"
                value={selectedHeadId}
                onChange={(e) => setSelectedHeadId(e.target.value)}
                disabled={saving}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground"
              >
                <option value="">Select an active member...</option>
                {activeMembers.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName}
                    {member.rank ? ` (${member.rank})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <Button
              type="submit"
              disabled={saving || !selectedHeadId}
              className="h-9 rounded-md bg-primary text-xs text-primary-foreground"
            >
              {saving ? "Saving..." : "Assign Department Head"}
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
