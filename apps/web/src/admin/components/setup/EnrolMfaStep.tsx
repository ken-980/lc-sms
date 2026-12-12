/**
 * @file EnrolMfaStep.tsx
 * @description Step 3 (`ENROL_MFA`): TOTP QR code, manual key with copy/start-over, and 6-digit verification.
 */
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, RefreshCw } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startMfaEnrolment, verifyMfaEnrolment } from "../../api/setup.api";
import { enrolVerifyCodeSchema } from "@/admin/schema/setup.schemas";

export interface EnrolMfaStepProps {
  onEnrolled: (recoveryCodes: string[]) => Promise<void> | void;
  onSessionExpired: (message: string) => void;
}

/**
 * Guides authenticator setup (Google Authenticator / Microsoft Authenticator) and verifies the TOTP code.
 * Secrets (`otpauthUri`, `manualKey`, `code`) stay strictly in component state.
 */
export function EnrolMfaStep({
  onEnrolled,
  onSessionExpired,
}: EnrolMfaStepProps) {
  const [otpauthUri, setOtpauthUri] = useState<string>("");
  const [manualKey, setManualKey] = useState<string>("");
  const [loadingEnrolment, setLoadingEnrolment] = useState<boolean>(true);
  const [copiedKey, setCopiedKey] = useState<boolean>(false);

  const [code, setCode] = useState<string>("");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [alertError, setAlertError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  const loadEnrolment = useCallback(async () => {
    setLoadingEnrolment(true);
    setAlertError(null);
    setFieldError(null);
    setCopiedKey(false);

    try {
      const data = await startMfaEnrolment();
      setOtpauthUri(data.otpauthUri);
      setManualKey(data.manualKey);
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.status === 401 &&
        err.code === "UNAUTHORIZED"
      ) {
        onSessionExpired(
          "Your limited setup session expired. Please sign in again.",
        );
        return;
      }
      setAlertError(
        err instanceof ApiError
          ? err.message
          : "Could not start authenticator enrolment.",
      );
    } finally {
      setLoadingEnrolment(false);
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void loadEnrolment();
    return () => {
      setOtpauthUri("");
      setManualKey("");
      setCode("");
    };
  }, [loadEnrolment]);

  const handleCopyManualKey = async () => {
    if (!manualKey) return;
    try {
      await navigator.clipboard.writeText(manualKey);
      setCopiedKey(true);
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      setAlertError("Clipboard access was blocked; copy the key manually.");
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldError(null);
    setAlertError(null);

    const parsed = enrolVerifyCodeSchema.safeParse({ code });
    if (!parsed.success) {
      setFieldError(
        parsed.error.issues[0]?.message ?? "Enter a valid 6-digit code.",
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await verifyMfaEnrolment(parsed.data.code);
      setCode("");
      setOtpauthUri("");
      setManualKey("");
      await onEnrolled(result.recoveryCodes ?? []);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        if (err.status === 401 && err.code === "UNAUTHORIZED") {
          onSessionExpired(
            "Your limited setup session expired. Please sign in again.",
          );
          return;
        }
        const fields = extractFieldErrors(err);
        if (fields.code) {
          setFieldError(fields.code);
        }
        setAlertError(err.message);
      } else {
        setAlertError(
          "Verification failed. Check your authenticator clock and code.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Set up authenticator app
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Open Google Authenticator or Microsoft Authenticator, scan the QR
            code or enter the manual key, and enter the 6-digit code.
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loadingEnrolment || submitting}
          onClick={() => void loadEnrolment()}
          className="rounded-md text-xs"
        >
          <RefreshCw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
          Start over
        </Button>
      </div>

      {alertError ? (
        <div
          role="alert"
          aria-live="assertive"
          className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
        >
          {alertError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="flex flex-col items-center justify-center rounded-md border border-border bg-background p-4">
          {loadingEnrolment ? (
            <div className="h-44 w-44 rounded-md bg-muted" />
          ) : otpauthUri ? (
            <div className="rounded-md border border-border bg-card p-3">
              <div className="rounded-md border border-border bg-white p-3">
                <QRCodeSVG
                  value={otpauthUri}
                  size={180}
                  level="M"
                  marginSize={4}
                  bgColor="#FFFFFF"
                  fgColor="#09090B"
                  aria-label="Authenticator QR code"
                />
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              QR code unavailable.
            </p>
          )}
          <p className="mt-3 text-center text-xs text-muted-foreground">
            Scan with Google Authenticator or Microsoft Authenticator.
          </p>
        </div>

        <div className="space-y-4">
          <div className="rounded-md border border-warning/40 bg-warning/20 p-3 text-xs text-warning-foreground dark:text-warning">
            This secret key is shown only once during enrolment. Save it
            securely in your authenticator app before continuing.
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="totp-manual-key">Manual setup key</Label>
            <div className="flex items-center gap-2">
              <Input
                id="totp-manual-key"
                type="text"
                readOnly
                value={loadingEnrolment ? "Loading..." : manualKey}
                className="rounded-md bg-muted font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!manualKey || loadingEnrolment}
                onClick={() => void handleCopyManualKey()}
                aria-label="Copy manual setup key"
                className="shrink-0 rounded-md"
              >
                {copiedKey ? (
                  <>
                    <Check
                      aria-hidden="true"
                      className="mr-1 h-3.5 w-3.5 text-success"
                    />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy aria-hidden="true" className="mr-1 h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </Button>
            </div>
          </div>

          <form onSubmit={handleVerify} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="enrol-otp-code">6-digit verification code</Label>
              <Input
                id="enrol-otp-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                disabled={submitting || loadingEnrolment}
                className="rounded-md font-mono tracking-widest"
                required
              />
              {fieldError ? (
                <p role="alert" className="text-xs text-destructive">
                  {fieldError}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                disabled={submitting || loadingEnrolment}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {submitting ? "Verifying..." : "Continue"}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
