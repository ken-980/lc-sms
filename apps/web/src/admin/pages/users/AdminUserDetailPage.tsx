/**
 * @file AdminUserDetailPage.tsx
 * @description `/admin/users/:id` detail view with Edit, Change role, Suspend/Reactivate, Reset password, Unlock, Reset MFA, and Revoke sessions.
 */
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  KeyRound,
  LockOpen,
  ShieldOff,
  UserCog,
  UserX,
} from "lucide-react";
import { Link, useParams, useRouteLoaderData } from "react-router";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  fetchAdminUserDetail,
  replaceAdminUserRoles,
  resetAdminUserMfa,
  resetAdminUserPassword,
  revokeAllTargetUserSessions,
  unlockAdminUser,
  updateAdminUser,
  updateAdminUserStatus,
} from "../../api/users.api";
import { fetchAdminDepartments } from "../../api/departments.api";

import { StatusPill } from "@/admin/shared/StatusPill";
import { UserAvatar } from "@/admin/shared/UserAvatar";
import { OneTimeCredentialsDialog } from "../../components/users/OneTimeCredentialsDialog";
import { getAdminDashboardRole } from "../../helpers/getAdminDashboardRole";
import type { DepartmentListItem } from "../../types/departments.types";
import type {
  AdminUserDetail,
  ProvisionedCredentials,
} from "../../types/users.types";

import { normalizeRoleCodes } from "../../helpers/roleCode";

type UserActionModal =
  | null
  | "EDIT"
  | "ROLE"
  | "SUSPEND"
  | "REACTIVATE"
  | "RESET_PASSWORD"
  | "UNLOCK"
  | "RESET_MFA"
  | "REVOKE_SESSIONS";

interface AdminRootLoaderData {
  user?: { id?: string; roles?: string[] };
}

/**
 * Renders `/admin/users/:id` with role-aware action visibility, confirm modals, and re-authentication.
 */
export function AdminUserDetailPage() {
  const { id = "" } = useParams();
  const rootData = useRouteLoaderData("admin-root") as
    | AdminRootLoaderData
    | undefined;
  const currentUserId = rootData?.user?.id;
  const isSuperAdmin =
    getAdminDashboardRole(rootData?.user?.roles ?? []) === "SUPER_ADMIN";

  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [departments, setDepartments] = useState<DepartmentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [activeModal, setActiveModal] = useState<UserActionModal>(null);
  const [reason, setReason] = useState("");
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [nextRole, setNextRole] = useState("");
  const [nextDeptId, setNextDeptId] = useState("");
  const [nextStationId, setNextStationId] = useState("");
  const [modalError, setModalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [resetCredentials, setResetCredentials] =
    useState<ProvisionedCredentials | null>(null);

  const loadUser = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, deptList] = await Promise.all([
        fetchAdminUserDetail(id),
        fetchAdminDepartments(true),
      ]);
      setUser(detail);
      setDepartments(deptList);
      setEditFullName(detail.fullName ?? "");
      setEditPhone(detail.phone ?? "");
      setEditEmail(detail.email ?? "");
      setNextRole(normalizeRoleCodes(detail.roles)[0] ?? "");
      setNextDeptId(detail.departmentId ?? "");
      setNextStationId(detail.stationId ?? "");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load user details.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadUser();
  }, [loadUser]);

  if (loading) {
    return (
      <div aria-busy="true" className="mx-auto max-w-5xl space-y-4">
        <Skeleton className="h-32 w-full rounded-md" />
        <Skeleton className="h-64 w-full rounded-md" />
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="mx-auto max-w-5xl space-y-4">
        <Link
          to="/admin/users"
          className="inline-flex items-center gap-1.5 text-xs text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to users
        </Link>
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-4 text-xs text-destructive"
        >
          {error ?? "User not found."}
        </div>
      </div>
    );
  }

  // UX visibility rule: never manage own account here; SYSTEM_ADMIN sees admin accounts read-only.
  const isSelf = currentUserId === user.id;
  const targetIsAdmin =
    user.roles.includes("SUPER_ADMIN") || user.roles.includes("SYSTEM_ADMIN");
  const canManage = !isSelf && (isSuperAdmin || !targetIsAdmin);

  const isAllowed = (actionKey: string) => {
    if (!canManage) return false;
    if (Array.isArray(user.allowedActions)) {
      return user.allowedActions.includes(actionKey);
    }
    return true;
  };

  const closeModal = () => {
    setActiveModal(null);
    setReason("");
    setModalError(null);
  };

  const executeModalAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    setBusy(true);
    try {
      if (activeModal === "EDIT") {
        await updateAdminUser(user.id, {
          fullName: editFullName.trim(),
          email: editEmail.trim(),
          phone: editPhone.trim() || undefined,
        });
        setBanner("User profile updated.");
      } else if (activeModal === "ROLE") {
        await replaceAdminUserRoles(user.id, {
          roles: normalizeRoleCodes([nextRole]),
          departmentId: nextDeptId || null,
          stationId: nextStationId || null,
          reason: reason.trim() || undefined,
        });
        setBanner("Role updated. Existing user sessions were signed out.");
      } else if (activeModal === "SUSPEND") {
        await updateAdminUserStatus(user.id, {
          status: "SUSPENDED",
          reason: reason.trim() || undefined,
        });
        setBanner("User account suspended and active sessions revoked.");
      } else if (activeModal === "REACTIVATE") {
        await updateAdminUserStatus(user.id, {
          status: "ACTIVE",
          reason: reason.trim() || undefined,
        });
        setBanner("User account reactivated.");
      } else if (activeModal === "RESET_PASSWORD") {
        const res = await resetAdminUserPassword(user.id, {
          reason: reason.trim() || undefined,
        });
        const pwd =
          res.credentials?.temporaryPassword ?? res.temporaryPassword ?? "";
        closeModal();
        setResetCredentials({
          fullName: user.fullName,
          username: user.username,
          email: user.email,
          roleCodes: user.roles,
          temporaryPassword: pwd,
        });
        await loadUser();
        return;
      } else if (activeModal === "UNLOCK") {
        await unlockAdminUser(user.id);
        setBanner("Account unlocked and failed login counters cleared.");
      } else if (activeModal === "RESET_MFA") {
        await resetAdminUserMfa(user.id, {
          reason: reason.trim() || undefined,
        });
        setBanner("MFA reset. User will re-enrol on next sign-in.");
      } else if (activeModal === "REVOKE_SESSIONS") {
        await revokeAllTargetUserSessions(user.id);
        setBanner("All active sessions revoked for this user.");
      }

      closeModal();
      await loadUser();
    } catch (err: unknown) {
      setModalError(err instanceof ApiError ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <Link
          to="/admin/users"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Users
        </Link>
      </div>

      {banner ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-md border border-success/40 bg-success/15 p-3 text-xs text-success"
        >
          {banner}
        </div>
      ) : null}

      {isSelf ? (
        <div className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
          This is your own account. Manage your profile and security under{" "}
          <Link
            to="/admin/account"
            className="font-medium text-primary underline"
          >
            My account
          </Link>
          .
        </div>
      ) : null}

      {/* Header Card */}
      <div className="flex flex-col justify-between gap-4 rounded-md border border-border bg-card p-5 shadow-xs md:flex-row md:items-center">
        <div className="flex items-center gap-3.5">
          <UserAvatar
            name={user.fullName || user.username}
            src={user.profileImageUrl ?? undefined}
            size="md"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-foreground">
                {user.fullName}
              </h1>
              <StatusPill
                label={user.status}
                tone={user.status === "ACTIVE" ? "success" : "destructive"}
              />
              <StatusPill
                label={user.mfaEnabled ? "MFA Enrolled" : "MFA Not Enrolled"}
                tone={user.mfaEnabled ? "success" : "warning"}
              />
            </div>
            <p className="mt-0.5 font-mono text-xs text-muted-foreground">
              @{user.username} &bull; {user.email}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        {canManage ? (
          <div className="flex flex-wrap gap-2">
            {isAllowed("EDIT") ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveModal("EDIT")}
                className="rounded-md text-xs"
              >
                Edit
              </Button>
            ) : null}

            {isAllowed("CHANGE_ROLE") ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveModal("ROLE")}
                className="rounded-md text-xs"
              >
                <UserCog className="mr-1.5 h-3.5 w-3.5" />
                Change role
              </Button>
            ) : null}

            {isAllowed("RESET_PASSWORD") ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveModal("RESET_PASSWORD")}
                className="rounded-md text-xs"
              >
                <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                Reset password
              </Button>
            ) : null}

            {user.status === "LOCKED" || (user.failedLoginAttempts ?? 0) > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveModal("UNLOCK")}
                className="rounded-md text-xs"
              >
                <LockOpen className="mr-1.5 h-3.5 w-3.5" />
                Unlock
              </Button>
            ) : null}

            {isAllowed("RESET_MFA") ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveModal("RESET_MFA")}
                className="rounded-md text-xs"
              >
                <ShieldOff className="mr-1.5 h-3.5 w-3.5" />
                Reset MFA
              </Button>
            ) : null}

            {isAllowed("REVOKE_SESSIONS") ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setActiveModal("REVOKE_SESSIONS")}
                className="rounded-md text-xs"
              >
                Sign out all sessions
              </Button>
            ) : null}

            {user.status === "SUSPENDED" ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setActiveModal("REACTIVATE")}
                className="rounded-md text-xs"
              >
                Reactivate
              </Button>
            ) : (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setActiveModal("SUSPEND")}
                className="rounded-md text-xs"
              >
                <UserX className="mr-1.5 h-3.5 w-3.5" />
                Suspend
              </Button>
            )}
          </div>
        ) : null}
      </div>

      {/* Profile & Security Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">
            Profile &amp; Assignment
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Staff ID</dt>
              <dd className="font-mono font-medium">{user.staffId ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Rank</dt>
              <dd className="font-medium">{user.rank ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Phone</dt>
              <dd className="font-medium">{user.phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Active Role</dt>
              <dd className="font-mono font-medium">
                {user.roles.join(", ") || "None"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Department</dt>
              <dd className="font-medium">{user.departmentName ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Station</dt>
              <dd className="font-medium">{user.stationName ?? "—"}</dd>
            </div>
          </dl>
        </section>

        <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">
            Security &amp; Session State
          </h2>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <dt className="text-muted-foreground">Active Sessions</dt>
              <dd className="font-semibold text-foreground">
                {user.activeSessionCount ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Failed Login Attempts</dt>
              <dd className="font-semibold text-foreground">
                {user.failedLoginAttempts ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Locked Until</dt>
              <dd className="font-mono">{user.lockedUntil ?? "Not locked"}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Last Sign-in</dt>
              <dd>{user.lastLoginAt ?? "Never"}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Role History */}
      {user.roleHistory && user.roleHistory.length > 0 ? (
        <section className="space-y-3 rounded-md border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">
            Role History
          </h2>
          <div className="divide-y divide-border rounded-md border border-border">
            {user.roleHistory.map((rh) => (
              <div
                key={rh.id}
                className="flex items-center justify-between p-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold">{rh.role}</span>
                  {rh.assignedBy ? (
                    <span className="ml-2 text-muted-foreground">
                      by {rh.assignedBy}
                    </span>
                  ) : null}
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {rh.assignedAt}{" "}
                  {rh.revokedAt ? `→ ${rh.revokedAt}` : "(Current)"}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Confirm / Action Dialog */}
      {activeModal ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
            <h2 className="text-base font-semibold text-foreground">
              {activeModal === "EDIT" && "Edit User Profile"}
              {activeModal === "ROLE" && "Change User Role"}
              {activeModal === "SUSPEND" && "Suspend User Account"}
              {activeModal === "REACTIVATE" && "Reactivate User Account"}
              {activeModal === "RESET_PASSWORD" && "Reset User Password"}
              {activeModal === "UNLOCK" && "Unlock User Account"}
              {activeModal === "RESET_MFA" && "Reset User MFA"}
              {activeModal === "REVOKE_SESSIONS" && "Sign Out All Sessions"}
            </h2>

            {activeModal === "SUSPEND" ||
            activeModal === "ROLE" ||
            activeModal === "RESET_PASSWORD" ||
            activeModal === "RESET_MFA" ? (
              <p className="mt-2 rounded-md border border-warning/40 bg-warning/20 p-2.5 text-xs text-warning-foreground dark:text-warning">
                Warning: This user will be signed out immediately across all
                active devices.
              </p>
            ) : null}

            <form onSubmit={executeModalAction} className="mt-4 space-y-4">
              {modalError ? (
                <div
                  role="alert"
                  className="rounded-md border border-destructive/40 bg-destructive/15 p-2.5 text-xs text-destructive"
                >
                  {modalError}
                </div>
              ) : null}

              {activeModal === "EDIT" ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="ed-name">Full name</Label>
                    <Input
                      id="ed-name"
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      className="rounded-md"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ed-email">Email</Label>
                    <Input
                      id="ed-email"
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="rounded-md"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ed-phone">Phone</Label>
                    <Input
                      id="ed-phone"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="rounded-md"
                    />
                  </div>
                </div>
              ) : null}

              {activeModal === "ROLE" ? (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="ch-role">New role</Label>
                    <select
                      id="ch-role"
                      value={nextRole}
                      onChange={(e) => setNextRole(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                    >
                      <option value="DEPARTMENT_STAFF">DEPARTMENT_STAFF</option>
                      <option value="DEPARTMENT_HEAD">DEPARTMENT_HEAD</option>
                      <option value="STOREKEEPER">STOREKEEPER</option>
                      <option value="STORE_SENIOR">STORE_SENIOR</option>
                      <option value="STOCK_CONTROL">STOCK_CONTROL</option>
                      {isSuperAdmin ? (
                        <option value="SYSTEM_ADMIN">SYSTEM_ADMIN</option>
                      ) : null}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ch-dept">Department (if applicable)</Label>
                    <select
                      id="ch-dept"
                      value={nextDeptId}
                      onChange={(e) => setNextDeptId(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                    >
                      <option value="">None</option>
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ch-station">Station (if applicable)</Label>
                    <Input
                      id="ch-station"
                      value={nextStationId}
                      onChange={(e) => setNextStationId(e.target.value)}
                      className="rounded-md"
                    />
                  </div>
                </div>
              ) : null}

              {activeModal !== "EDIT" &&
              activeModal !== "UNLOCK" &&
              activeModal !== "REVOKE_SESSIONS" ? (
                <div className="space-y-1">
                  <Label htmlFor="act-reason">Reason</Label>
                  <Input
                    id="act-reason"
                    placeholder="Provide an audit reason..."
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="rounded-md"
                  />
                </div>
              ) : null}

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeModal}
                  className="rounded-md"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={busy}
                  variant={
                    activeModal === "SUSPEND" ? "destructive" : "default"
                  }
                  className="rounded-md"
                >
                  {busy ? "Processing..." : "Confirm"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <OneTimeCredentialsDialog
        credentials={resetCredentials}
        title="Password Reset Credentials"
        onClose={() => setResetCredentials(null)}
      />
    </div>
  );
}
