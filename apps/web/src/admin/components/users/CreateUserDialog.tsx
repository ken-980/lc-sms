/**
 * @file CreateUserDialog.tsx
 * @description User provisioning dialog with `roleCodes`, `temporaryPassword` generator, and backend `details.issues` mapping.
 */
import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, RefreshCw, X } from "lucide-react";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  fetchAdminDepartmentStations,
  type AdminStationOption,
} from "../../api/departments.api";
import { createAdminUser } from "../../api/users.api";
import {
  generateCompliantTemporaryPassword,
  validateTemporaryPassword,
} from "../../helpers/temporaryPassword";
import type { DepartmentListItem } from "../../types/departments.types";
import type {
  ProvisionedCredentials,
  RoleOption,
} from "../../types/users.types";

import { normalizeRoleCode, normalizeRoleCodes } from "../../api/users.api";

const DEPARTMENT_ROLES = new Set(["DEPARTMENT_STAFF", "DEPARTMENT_HEAD"]);
const STATION_ROLES = new Set([
  "STORE_KEEPER",
  "SENIOR_STORE_KEEPER",
  "STOCK_CONTROL_OFFICER",
]);

export interface CreateUserDialogProps {
  open: boolean;
  isSuperAdmin: boolean;
  roleOptions: RoleOption[];
  departments: DepartmentListItem[];
  onClose: () => void;
  onCreated: (credentials: ProvisionedCredentials) => void;
}

function mapValidationIssues(err: ApiError): Record<string, string> {
  const mapped: Record<string, string> = { ...extractFieldErrors(err) };
  const details = err.details as
    | {
        issues?: Array<{ path?: Array<string | number>; message?: string }>;
      }
    | undefined;

  if (Array.isArray(details?.issues)) {
    for (const issue of details.issues) {
      const firstSegment = issue.path?.[0];
      if (firstSegment !== undefined && issue.message) {
        const key = String(firstSegment);
        if (!mapped[key]) {
          mapped[key] = issue.message;
        }
      }
    }
  }

  return mapped;
}

function normalizeOptionalString(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Renders user provisioning form with compliant password generator and exact API payload shape.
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
  const [stations, setStations] = useState<AdminStationOption[]>([]);
  const [loadingStations, setLoadingStations] = useState(false);

  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadStations = useCallback(async () => {
    setLoadingStations(true);
    try {
      const list = await fetchAdminDepartmentStations();
      setStations(list);
    } catch {
      setStations([]);
    } finally {
      setLoadingStations(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadStations();
    }
  }, [open, loadStations]);

  // Clear sensitive temporary password when dialog closes or unmounts
  useEffect(() => {
    if (!open) {
      setTemporaryPassword("");
      setShowPassword(false);
    }
    return () => {
      setTemporaryPassword("");
    };
  }, [open]);

  if (!open) return null;

  const allowedRoles = Array.from(
    new Map(
      roleOptions.map((r) => {
        const canonicalCode = normalizeRoleCode(r.code);
        return [
          canonicalCode,
          {
            ...r,
            code: canonicalCode,
            label:
              canonicalCode === "SENIOR_STORE_KEEPER" &&
              /senior\s*store/i.test(r.label)
                ? "Senior Storekeeper"
                : r.label,
          },
        ];
      }),
    ).values(),
  ).filter(
    (r) =>
      isSuperAdmin || (r.code !== "SYSTEM_ADMIN" && r.code !== "SUPER_ADMIN"),
  );
  const needsDepartment = DEPARTMENT_ROLES.has(selectedRole);
  const needsStation = STATION_ROLES.has(selectedRole);

  const handleGeneratePassword = () => {
    const generated = generateCompliantTemporaryPassword({
      username,
      email,
      staffId,
    });
    setTemporaryPassword(generated);
    setShowPassword(true);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.temporaryPassword;
      return next;
    });
  };

  const handleClose = () => {
    setTemporaryPassword("");
    setShowPassword(false);
    setFieldErrors({});
    setFormError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const nextErrors: Record<string, string> = {};
    if (!username.trim()) nextErrors.username = "Username is required.";
    if (!fullName.trim()) nextErrors.fullName = "Full name is required.";
    if (!email.trim()) nextErrors.email = "Email is required.";
    if (!selectedRole) nextErrors.roleCodes = "Select a role.";
    if (needsDepartment && !departmentId) {
      nextErrors.departmentId = "Department is required for department roles.";
    }
    if (needsStation && !stationId.trim()) {
      nextErrors.stationId = "Station is required for stores roles.";
    }

    const passwordValidationError = validateTemporaryPassword(
      temporaryPassword,
      {
        username,
        email,
        staffId,
      },
    );
    if (passwordValidationError) {
      nextErrors.temporaryPassword = passwordValidationError;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    const submittedPassword = temporaryPassword.normalize("NFKC").trim();

    setSubmitting(true);
    try {
      const result = await createAdminUser({
        username: username.trim(),
        fullName: fullName.trim(),
        email: email.trim(),
        phone: normalizeOptionalString(phone),
        rank: normalizeOptionalString(rank),
        roleCodes: normalizeRoleCodes([selectedRole]),
        staffId: normalizeOptionalString(staffId),
        departmentId: needsDepartment && departmentId ? departmentId : null,
        stationId:
          needsStation && stationId ? normalizeOptionalString(stationId) : null,
        temporaryPassword: submittedPassword,
      });

      setUsername("");
      setFullName("");
      setStaffId("");
      setRank("");
      setSelectedRole("");
      setDepartmentId("");
      setStationId("");
      setEmail("");
      setPhone("");
      setTemporaryPassword("");
      setShowPassword(false);

      onCreated(result.credentials);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFieldErrors(mapValidationIssues(err));
        setFormError(err.message);
      } else {
        setFormError("Could not create user account.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const roleError = fieldErrors.roleCodes ?? fieldErrors.roles;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-user-title"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="my-8 w-full max-w-2xl rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2
              id="create-user-title"
              className="text-base font-semibold text-foreground"
            >
              Create User Account
            </h2>
            <p className="text-xs text-muted-foreground">
              Provision a staff account with an initial temporary password
              required to change on first login.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close create user dialog"
            onClick={handleClose}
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
                {fieldErrors.staffId ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.staffId}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1">
                <Label htmlFor="cu-rank">Rank / Grade</Label>
                <Input
                  id="cu-rank"
                  value={rank}
                  onChange={(e) => setRank(e.target.value)}
                  className="rounded-md"
                />
                {fieldErrors.rank ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.rank}
                  </p>
                ) : null}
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
                {roleError ? (
                  <p role="alert" className="text-xs text-destructive">
                    {roleError}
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
                  <Label htmlFor="cu-station">
                    {loadingStations ? "Station (loading...) *" : "Station *"}
                  </Label>
                  <select
                    id="cu-station"
                    value={stationId}
                    disabled={loadingStations}
                    onChange={(e) => setStationId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-xs text-foreground"
                  >
                    <option value="">Select station...</option>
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
                {fieldErrors.phone ? (
                  <p role="alert" className="text-xs text-destructive">
                    {fieldErrors.phone}
                  </p>
                ) : null}
              </div>
            </div>
          </fieldset>

          {/* Section 4: Initial Credentials */}
          <fieldset className="space-y-3 border-t border-border pt-4">
            <legend className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              4. Temporary Password
            </legend>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="cu-temp-password">Temporary password *</Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGeneratePassword}
                  className="h-7 rounded-md px-2.5 text-xs"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className="mr-1.5 h-3.5 w-3.5"
                  />
                  Generate password
                </Button>
              </div>

              <div className="relative flex items-center">
                <Input
                  id="cu-temp-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={temporaryPassword}
                  onChange={(e) => setTemporaryPassword(e.target.value)}
                  placeholder="Enter or generate a 16-character password"
                  className="rounded-md pr-10 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={
                    showPassword
                      ? "Hide temporary password"
                      : "Show temporary password"
                  }
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-1 h-7 w-7 rounded-md text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </Button>
              </div>

              <p className="text-[11px] text-muted-foreground">
                Policy: Minimum 12 characters with uppercase, lowercase, number,
                and symbol (
                <code className="font-mono">!@#$%^&amp;*()-_=+</code>). Must not
                contain common words or the user&apos;s username, email prefix,
                or staff ID.
              </p>

              {fieldErrors.temporaryPassword ? (
                <p role="alert" className="text-xs text-destructive">
                  {fieldErrors.temporaryPassword}
                </p>
              ) : null}
            </div>
          </fieldset>

          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={handleClose}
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
