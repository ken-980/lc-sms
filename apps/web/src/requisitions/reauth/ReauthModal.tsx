/**
 * @file ReauthModal.tsx
 * @description Step-up re-authentication modal for requisition signing, approval, and posting to Stores.
 */
import React, { useState } from "react";
import { Lock, ShieldCheck, X } from "lucide-react";
import { API_V1_PREFIX, ApiError, apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ReauthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
  title?: string;
}

export const ReauthModal: React.FC<ReauthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  title = "Confirm Your Identity",
}) => {
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!password.trim()) {
      setError("Password is required.");
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest({
        url: "/reauth/reauthenticate",
        method: "POST",
        data: {
          password,
          ...(otp.trim() ? { otp: otp.trim() } : {}),
        },
      });

      setPassword("");
      setOtp("");
      onClose();
      await onSuccess();
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Re-authentication failed. Check your password and OTP.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reauth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h2
              id="reauth-modal-title"
              className="text-base font-semibold text-foreground"
            >
              {title}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close dialog"
            disabled={submitting}
            onClick={onClose}
            className="h-8 w-8 rounded-md"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/15 p-2.5 text-xs text-destructive"
            >
              {error}
            </div>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="reauth-password">Password *</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                id="reauth-password"
                type="password"
                autoComplete="current-password"
                value={password}
                disabled={submitting}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded-md pl-8"
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="reauth-otp">Authenticator Code (OTP)</Label>
            <Input
              id="reauth-otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code (if MFA enabled)"
              value={otp}
              disabled={submitting}
              onChange={(e) => setOtp(e.target.value)}
              className="rounded-md font-mono"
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
              disabled={submitting}
              className="rounded-md bg-primary text-primary-foreground"
            >
              {submitting ? "Verifying..." : "Verify & Continue"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
