/**
 * @file ResetPasswordModal.tsx
 * @description Modal for resetting an admin user's password with temporary-password generation and validation.
 */
import { useEffect, useState } from "react";
import { Check, Copy, Eye, EyeOff, RefreshCw, X } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetAdminUserPassword } from "../../api/users.api";
// import {
//   generateTemporaryPassword,
//   validateTemporaryPassword,
// } from "../../helpers/temporaryPassword";

import {
  generateCompliantTemporaryPassword,
  validateTemporaryPassword,
} from "@/admin/helpers/temporaryPassword";
import type { ProvisionedCredentials } from "../../types/users.types";

interface ResetPasswordModalProps {
  open: boolean;
  userId: string;
  username: string;
  fullName: string;
  email: string;
  roleCodes: string[];
  onClose: () => void;
  onSuccess: (credentials: ProvisionedCredentials) => void;
}

export function ResetPasswordModal({
  open,
  userId,
  username,
  fullName,
  email,
  roleCodes,
  onClose,
  onSuccess,
}: ResetPasswordModalProps) {
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [reason, setReason] = useState("Changing user details");
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setTemporaryPassword("");
      setReason("Changing user details");
      setShowPassword(false);
      setCopied(false);
      setErrorMessage(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  const passwordError = validateTemporaryPassword(temporaryPassword, {
    username,
    email,
  });

  const handleGenerate = () => {
    setTemporaryPassword(
      generateCompliantTemporaryPassword(
        {
          username,
          email,
        },
        14,
      ),
    );
    setShowPassword(true);
    setCopied(false);
    setErrorMessage(null);
  };

  const handleCopy = async () => {
    if (!temporaryPassword) return;
    await navigator.clipboard.writeText(temporaryPassword);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordError) {
      setErrorMessage(passwordError);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await resetAdminUserPassword(userId, {
        temporaryPassword,
        reason: reason.trim() || undefined,
      });
      const issuedPassword =
        res.credentials?.temporaryPassword ??
        res.temporaryPassword ??
        temporaryPassword;

      setTemporaryPassword("");
      onSuccess({
        fullName: res.credentials?.fullName ?? fullName,
        username: res.credentials?.username ?? username,
        email: res.credentials?.email ?? email,
        roleCodes: res.credentials?.roleCodes ?? roleCodes,
        temporaryPassword: issuedPassword,
      });
      onClose();
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Failed to reset user password.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-password-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h2 id="reset-password-title" className="text-base font-semibold">
            Reset Password — {username}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close modal"
            disabled={submitting}
            onClick={onClose}
            className="h-8 w-8 rounded-md"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <p className="mt-3 rounded-md border border-warning/40 bg-warning/20 p-2.5 text-xs text-warning-foreground dark:text-warning">
          Warning: This user will be signed out immediately across all active
          devices.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs text-destructive"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="temp-password">Temporary password *</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={submitting}
                onClick={handleGenerate}
                className="h-7 px-2 text-xs"
              >
                <RefreshCw className="mr-1 h-3.5 w-3.5" />
                Generate
              </Button>
            </div>

            <div className="flex gap-1.5">
              <Input
                id="temp-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={temporaryPassword}
                disabled={submitting}
                onChange={(e) => {
                  setTemporaryPassword(e.target.value);
                  setCopied(false);
                }}
                className="h-9 rounded-md font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={showPassword ? "Hide password" : "Show password"}
                disabled={submitting}
                onClick={() => setShowPassword((prev) => !prev)}
                className="h-9 w-9 shrink-0 rounded-md"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Copy temporary password"
                disabled={!temporaryPassword || submitting}
                onClick={() => void handleCopy()}
                className="h-9 w-9 shrink-0 rounded-md"
              >
                {copied ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </Button>
            </div>

            {temporaryPassword && passwordError ? (
              <p role="alert" className="text-xs text-destructive">
                {passwordError}
              </p>
            ) : (
              <p className="text-[11px] text-muted-foreground">
                Minimum 8 characters with uppercase, lowercase, number, and
                symbol.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-reason">Reason</Label>
            <Input
              id="reset-reason"
              placeholder="Provide an audit reason..."
              value={reason}
              disabled={submitting}
              onChange={(e) => setReason(e.target.value)}
              className="h-9 rounded-md text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={onClose}
              className="rounded-md"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting || Boolean(passwordError)}
              className="rounded-md"
            >
              {submitting ? "Resetting..." : "Reset password"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
