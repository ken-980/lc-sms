/**
 * @file VerifyIdentityStep.tsx
 * @description Step 1 (`VERIFY_MFA`): 6-digit authenticator code or single-use recovery code verification.
 */
import { useState } from "react";
import { KeyRound, ShieldAlert } from "lucide-react";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { verifyLoginMfa } from "../../api/setup.api";
import {
  verifyOtpSchema,
  verifyRecoveryCodeSchema,
} from "@/admin/schema/setup.schemas";

export interface VerifyIdentityStepProps {
  onCompleted: (warning?: string) => Promise<void> | void;
  onSessionExpired: (message: string) => void;
}

/**
 * Verifies MFA code or recovery code during first-login setup.
 */
export function VerifyIdentityStep({
  onCompleted,
  onSessionExpired,
}: VerifyIdentityStepProps) {
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setAlertMessage(null);

    if (useRecovery) {
      const parsed = verifyRecoveryCodeSchema.safeParse({ recoveryCode });
      if (!parsed.success) {
        setFieldError(
          parsed.error.issues[0]?.message ?? "Invalid recovery code.",
        );
        return;
      }
    } else {
      const parsed = verifyOtpSchema.safeParse({ code });
      if (!parsed.success) {
        setFieldError(
          parsed.error.issues[0]?.message ?? "Invalid 6-digit code.",
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await verifyLoginMfa(
        useRecovery
          ? { recoveryCode: recoveryCode.trim() }
          : { code: code.trim() },
      );
      // Clear sensitive verification code immediately after submission.
      setCode("");
      setRecoveryCode("");
      await onCompleted(res.warning);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        const fields = extractFieldErrors(err);
        if (fields.code) setFieldError(fields.code);
        if (fields.recoveryCode) setFieldError(fields.recoveryCode);

        if (err.code === "ACCOUNT_LOCKED") {
          setAlertMessage(
            "Your account has been temporarily locked due to repeated verification failures. Contact an administrator.",
          );
        } else if (err.status === 401 && err.code === "UNAUTHORIZED") {
          onSessionExpired(
            "Your limited setup session expired. Please sign in again.",
          );
        } else if (err.code === "INVALID_MFA_CODE") {
          setAlertMessage(
            err.message || "That code is invalid or has expired.",
          );
        } else {
          setAlertMessage(err.message);
        }
      } else {
        setAlertMessage("Unable to verify your identity right now.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Verify your identity
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {useRecovery
              ? "Enter one of your single-use recovery codes to complete verification."
              : "Enter the 6-digit code from your authenticator app to continue setup."}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setUseRecovery((prev) => !prev);
            setFieldError(null);
            setAlertMessage(null);
          }}
          className="rounded-md text-xs"
        >
          <KeyRound aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
          {useRecovery
            ? "Use authenticator code"
            : "Use a recovery code instead"}
        </Button>
      </div>

      {alertMessage ? (
        <div
          role="alert"
          aria-live="assertive"
          className="flex items-start gap-2.5 rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{alertMessage}</span>
        </div>
      ) : null}

      {useRecovery ? (
        <div className="space-y-1.5">
          <Label htmlFor="setup-recovery-code">Recovery code</Label>
          <Input
            id="setup-recovery-code"
            name="recoveryCode"
            type="text"
            autoComplete="off"
            placeholder="ABCDE-FGHIJ"
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value)}
            disabled={submitting}
            className="max-w-xs rounded-md font-mono uppercase"
          />
          {fieldError ? (
            <p role="alert" className="text-xs text-destructive">
              {fieldError}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label htmlFor="setup-otp-code">6-digit authenticator code</Label>
          <Input
            id="setup-otp-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            disabled={submitting}
            className="max-w-xs rounded-md font-mono tracking-widest"
          />
          {fieldError ? (
            <p role="alert" className="text-xs text-destructive">
              {fieldError}
            </p>
          ) : null}
        </div>
      )}

      <div className="flex justify-end border-t border-border pt-4">
        <Button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-primary text-primary-foreground"
        >
          {submitting ? "Verifying..." : "Continue"}
        </Button>
      </div>
    </form>
  );
}
