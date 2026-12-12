/**
 * @file ChangePasswordStep.tsx
 * @description Step 2 (`CHANGE_PASSWORD`): temporary password replacement with live rule checklist and visibility toggles.
 */
import { useState } from "react";
import { CheckCircle2, Circle, Eye, EyeOff } from "lucide-react";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { changeAccountPassword } from "../../api/setup.api";

import { changePasswordSchema } from "@/admin/schema/setup.schemas";

export interface ChangePasswordStepProps {
  username?: string;
  email?: string;
  onCompleted: () => Promise<void> | void;
  onSessionExpired: (message: string) => void;
}

interface PasswordRule {
  id: string;
  label: string;
  met: boolean;
}

/**
 * Renders password change form with show/hide toggles, live strength checklist, and server error mapping.
 */
export function ChangePasswordStep({
  username,
  email,
  onCompleted,
  onSessionExpired,
}: ChangePasswordStepProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const lowerNew = newPassword.toLowerCase();
  const containsIdentity = Boolean(
    (username &&
      username.length >= 3 &&
      lowerNew.includes(username.toLowerCase())) ||
    (email && email.length >= 3 && lowerNew.includes(email.toLowerCase())),
  );

  const rules: PasswordRule[] = [
    {
      id: "len",
      label: "At least 10 characters",
      met: newPassword.length >= 10,
    },
    {
      id: "upper",
      label: "At least one uppercase letter",
      met: /[A-Z]/.test(newPassword),
    },
    {
      id: "lower",
      label: "At least one lowercase letter",
      met: /[a-z]/.test(newPassword),
    },
    { id: "num", label: "At least one number", met: /\d/.test(newPassword) },
    {
      id: "sym",
      label: "At least one special character",
      met: /[^A-Za-z0-9]/.test(newPassword),
    },
    {
      id: "identity",
      label: "Does not contain your username or email",
      met: newPassword.length > 0 && !containsIdentity,
    },
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "form");
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      await changeAccountPassword(parsed.data);
      // Clear secrets from state immediately after change.
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      await onCompleted();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 401 && err.code === "UNAUTHORIZED") {
          onSessionExpired(
            "Your limited setup session expired. Please sign in again.",
          );
          return;
        }
        const serverFields = extractFieldErrors(err);
        setFieldErrors(serverFields);
        setFormError(err.message);
      } else {
        setFormError("Could not update your password.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="border-b border-border pb-4">
        <h2 className="text-base font-semibold text-foreground">
          Set a new password
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Replace your temporary password. Other active sessions will be signed
          out automatically.
        </p>
      </div>

      {formError ? (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {formError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="current-password">Current temporary password</Label>
            <div className="relative">
              <Input
                id="current-password"
                name="currentPassword"
                type={showCurrent ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={submitting}
                className="rounded-md pr-10"
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={
                  showCurrent
                    ? "Hide current password"
                    : "Show current password"
                }
                onClick={() => setShowCurrent((prev) => !prev)}
                className="absolute top-0.5 right-0.5 h-8 w-8 rounded-md"
              >
                {showCurrent ? (
                  <EyeOff aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Eye aria-hidden="true" className="h-4 w-4" />
                )}
              </Button>
            </div>
            {fieldErrors.currentPassword ? (
              <p role="alert" className="text-xs text-destructive">
                {fieldErrors.currentPassword}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-password">New password</Label>
            <div className="relative">
              <Input
                id="new-password"
                name="newPassword"
                type={showNew ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={submitting}
                className="rounded-md pr-10"
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={showNew ? "Hide new password" : "Show new password"}
                onClick={() => setShowNew((prev) => !prev)}
                className="absolute top-0.5 right-0.5 h-8 w-8 rounded-md"
              >
                {showNew ? (
                  <EyeOff aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Eye aria-hidden="true" className="h-4 w-4" />
                )}
              </Button>
            </div>
            {fieldErrors.newPassword ? (
              <p role="alert" className="text-xs text-destructive">
                {fieldErrors.newPassword}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <div className="relative">
              <Input
                id="confirm-password"
                name="confirmPassword"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submitting}
                className="rounded-md pr-10"
                required
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={
                  showConfirm
                    ? "Hide confirmation password"
                    : "Show confirmation password"
                }
                onClick={() => setShowConfirm((prev) => !prev)}
                className="absolute top-0.5 right-0.5 h-8 w-8 rounded-md"
              >
                {showConfirm ? (
                  <EyeOff aria-hidden="true" className="h-4 w-4" />
                ) : (
                  <Eye aria-hidden="true" className="h-4 w-4" />
                )}
              </Button>
            </div>
            {fieldErrors.confirmPassword ? (
              <p role="alert" className="text-xs text-destructive">
                {fieldErrors.confirmPassword}
              </p>
            ) : null}
          </div>
        </div>

        <div className="rounded-md border border-border bg-muted/30 p-4">
          <h3 className="text-xs font-semibold text-foreground">
            Password requirements
          </h3>
          <ul className="mt-2.5 space-y-2 text-xs">
            {rules.map((rule) => (
              <li
                key={rule.id}
                className={
                  rule.met
                    ? "flex items-center gap-2 text-success"
                    : "flex items-center gap-2 text-muted-foreground"
                }
              >
                {rule.met ? (
                  <CheckCircle2
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0"
                  />
                ) : (
                  <Circle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{rule.label}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="flex justify-end border-t border-border pt-4">
        <Button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-primary text-primary-foreground"
        >
          {submitting ? "Updating password..." : "Continue"}
        </Button>
      </div>
    </form>
  );
}
