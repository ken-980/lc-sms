/**
 * @file ReauthModal.tsx
 * @description Modal dialog prompting for password (and optional OTP) to satisfy REAUTH_REQUIRED.
 */
import { useEffect, useRef, useState } from "react";
import { KeyRound, Lock, ShieldCheck, X } from "lucide-react";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface ReauthModalProps {
  open: boolean;
  requireOtp: boolean;
  onConfirm: (credentials: { password: string; otp?: string }) => Promise<void>;
  onCancel: () => void;
}

/**
 * Accessible re-authentication modal that keeps secrets strictly in component state
 * and clears them on close or unmount.
 */
export function ReauthModal({
  open,
  requireOtp,
  onConfirm,
  onCancel,
}: ReauthModalProps) {
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      // Business rule: never keep passwords or OTP codes in state when closed.
      setPassword("");
      setOtp("");
      setSubmitting(false);
      setErrorMessage(null);
      return;
    }

    const timer = window.setTimeout(() => {
      passwordInputRef.current?.focus();
    }, 0);

    return () => {
      window.clearTimeout(timer);
      setPassword("");
      setOtp("");
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setErrorMessage("Please enter your current password.");
      return;
    }
    if (requireOtp && !otp.trim()) {
      setErrorMessage("Please enter your authenticator code.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      await onConfirm({
        password,
        otp: otp.trim() ? otp.trim() : undefined,
      });
      setPassword("");
      setOtp("");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Could not verify your identity.");
      }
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
      onKeyDown={(e) => {
        if (e.key === "Escape" && !submitting) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md rounded-md border border-border bg-card p-5 text-card-foreground shadow-sm">
        <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <ShieldCheck aria-hidden="true" className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="reauth-modal-title"
                className="text-sm font-semibold text-foreground"
              >
                Confirm your identity
              </h2>
              <p className="text-xs text-muted-foreground">
                Re-enter your password to authorize this action.
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close re-authentication dialog"
            disabled={submitting}
            onClick={onCancel}
            className="h-8 w-8 rounded-md"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {errorMessage ? (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-md border border-destructive/40 bg-destructive/15 px-3 py-2 text-xs font-medium text-destructive"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="reauth-password">Password</Label>
            <div className="relative">
              <Lock
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
              />
              <Input
                ref={passwordInputRef}
                id="reauth-password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                className="rounded-md pl-9"
                required
              />
            </div>
          </div>

          {requireOtp ? (
            <div className="space-y-1.5">
              <Label htmlFor="reauth-otp">Authenticator code</Label>
              <div className="relative">
                <KeyRound
                  aria-hidden="true"
                  className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-muted-foreground"
                />
                <Input
                  id="reauth-otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={8}
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  disabled={submitting}
                  className="rounded-md pl-9 font-mono"
                  required
                />
              </div>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={onCancel}
              className="rounded-md"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={submitting}
              className="rounded-md bg-primary text-primary-foreground"
            >
              {submitting ? "Verifying..." : "Continue"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
