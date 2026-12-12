/**
 * @file CreateUserDialog.tsx
 * @description Provisioning dialog with Identity, Role & Assignment, and Contact sections.
 */
import { useState } from "react";
import { X } from "lucide-react";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createAdminUser } from "../../api/users.api";
import type { DepartmentListItem } from "../../types/departments.types";
import type {
  ProvisionedCredentials,
  RoleOption,
} from "../../types/users.types";

const DEPARTMENT_ROLES = new Set(["DEPARTMENT_STAFF", "DEPARTMENT_HEAD"]);
const STATION_ROLES = new Set(["STOREKEEPER", "STORE_SENIOR", "STOCK_CONTROL"]);

export interface CreateUserDialogProps {
  open: boolean;
  isSuperAdmin: boolean;
  roleOptions: RoleOption[];
  departments: DepartmentListItem[];
  onClose: () => void;
  onCreated: (credentials: ProvisionedCredentials) => void;
}

/**
 * Renders user provisioning form with role-dependent department/station requirements.
 */
export function CreateUserDialog({
  open,
  isSuperAdmin,
  roleOptions,
  departments,
  onClose,
  onCreated,
}: CreateUserDialogProps) {
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [staffId, setStaffId] = useState("");
  const [rank, setRank] = useState("");

  const [selectedRole, setSelectedRole] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [stationId, setStationId] = useState("");

  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  // UX rule: SYSTEM_ADMIN cannot select SYSTEM_ADMIN or SUPER_ADMIN
  const allowedRoles = roleOptions.filter(
    (r) =>
      isSuperAdmin || (r.code !== "SYSTEM_ADMIN" && r.code !== "SUPER_ADMIN"),
  );

  const needsDepartment = DEPARTMENT_ROLES.has(selectedRole);
  const needsStation = STATION_ROLES.has(selectedRole);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    if (!username.trim()) nextErrors.username = "Username is required.";
    if (!fullName.trim()) nextErrors.fullName = "Full name is required.";
    if (!email.trim()) nextErrors.email = "Email is required.";
    if (!selectedRole) nextErrors.roles = "Select a role.";
    if (needsDepartment && !departmentId) {
      nextErrors.departmentId = "Department is required for department roles.";
    }
    if (needsStation && !stationId.trim()) {
      nextErrors.stationId = "Station is required for stores roles.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const result = await createAdminUser({
        username: username.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        staffId: staffId.trim() || undefined,
        rank: rank.trim() || undefined,
        roles: [selectedRole],
        departmentId: needsDepartment ? departmentId : null,
        stationId: needsStation ? stationId.trim() : null,
      });

      const tempPwd =
        result.credentials?.temporaryPassword ?? result.temporaryPassword ?? "";
      const createdUsername = result.credentials?.username ?? username.trim();

      setUsername("");
      setFullName("");
      setStaffId("");
      setRank("");
      setSelectedRole("");
      setDepartmentId("");
      setStationId("");
      setEmail("");
      setPhone("");

      onCreated({ username: createdUsername, temporaryPassword: tempPwd });
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFieldErrors(extractFieldErrors(err));
        setFormError(err.message);
      } else {
        setFormError("Could not create user account.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-user-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2
              id="create-user-title"
              className="text-base font-semibold text-foreground"
            >
              Create User Account
            </h2>
            <p className="text-xs text-muted-foreground">
              New accounts start active with a one-time temporary password.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close create user dialog"
            onClick={onClose}
            className="h-8 w-8 rounded-md"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          {formError ? (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
            >
              {formError}
            </div>
          ) : null}

          {/* Section 1: Identity */}
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              1. Identity
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cu-username">Username *</Label>
                <Input
                  id="cu-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="rounded-md font-mono"
                />
                {fieldErrors.username ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.username}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="cu-fullname">Full name *</Label>
                <Input
                  id="cu-fullname"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="rounded-md"
                />
                {fieldErrors.fullName ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.fullName}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="cu-staffid">Staff ID</Label>
                <Input
                  id="cu-staffid"
                  value={staffId}
                  onChange={(e) => setStaffId(e.target.value)}
                  className="rounded-md font-mono"
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="cu-rank">Rank / Grade</Label>
                <Input
                  id="cu-rank"
                  value={rank}
                  onChange={(e) => setRank(e.target.value)}
                  className="rounded-md"
                />
              </div>
            </div>
          </fieldset>

          {/* Section 2: Role and assignment */}
          <fieldset className="space-y-3 border-t border-border pt-4">
            <legend className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              2. Role &amp; Assignment
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cu-role">Role *</Label>
                <select
                  id="cu-role"
                  value={selectedRole}
                  onChange={(e) => {
                    setSelectedRole(e.target.value);
                    setDepartmentId("");
                    setStationId("");
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground"
                >
                  <option value="">Select a role...</option>
                  {allowedRoles.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label} ({r.code})
                    </option>
                  ))}
                </select>
                {fieldErrors.roles ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.roles}
                  </p>
                ) : null}
              </div>

              {needsDepartment ? (
                <div className="space-y-1">
                  <Label htmlFor="cu-department">Department *</Label>
                  <select
                    id="cu-department"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground"
                  >
                    <option value="">Select department...</option>
                    {departments
                      .filter((d) => d.isActive)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.code})
                        </option>
                      ))}
                  </select>
                  {fieldErrors.departmentId ? (
                    <p role="alert" className="text-xs text-destructive">
                      {fieldErrors.departmentId}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {needsStation ? (
                <div className="space-y-1">
                  <Label htmlFor="cu-station">Station *</Label>
                  <Input
                    id="cu-station"
                    placeholder="e.g. Greater Accra Regional Store"
                    value={stationId}
                    onChange={(e) => setStationId(e.target.value)}
                    className="rounded-md"
                  />
                  {fieldErrors.stationId ? (
                    <p role="alert" className="text-xs text-destructive">
                      {fieldErrors.stationId}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </fieldset>

          {/* Section 3: Contact */}
          <fieldset className="space-y-3 border-t border-border pt-4">
            <legend className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              3. Contact
            </legend>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="cu-email">Email *</Label>
                <Input
                  id="cu-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded-md"
                />
                {fieldErrors.email ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="cu-phone">Phone</Label>
                <Input
                  id="cu-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="rounded-md"
                />
              </div>
            </div>
          </fieldset>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-md"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-primary text-primary-foreground"
            >
              {submitting ? "Creating..." : "Create user"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
