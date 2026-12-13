/**
 * @file DepartmentSetupPage.tsx
 * @description Standalone first-login setup screen (`/department/setup`) for department users.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useNavigate } from "react-router";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  completeDepartmentSetup,
  fetchDepartmentSetupSession,
  startDepartmentMfaEnrolment,
  submitDepartmentSetupPassword,
  verifyDepartmentMfaEnrolment,
} from "../../api/department.setup.api";

import {
  departmentMfaCodeSchema,
  departmentChangePasswordSchema,
} from "@/departments/schema/setup.schemas";
import type { DepartmentSetupStepCode } from "../../types/setup.types";

/**
 * Guides department users through remaining setup steps (`CHANGE_PASSWORD`, `ENROL_MFA`, `VIEW_RECOVERY_CODES`)
 * and redirects to `/department/dashboard` once complete.
 */
export function DepartmentSetupPage() {
  const navigate = useNavigate();

  const [loadingSession, setLoadingSession] = useState(true);
  const [userLabel, setUserLabel] = useState<string>("");
  const [pendingSteps, setPendingSteps] = useState<DepartmentSetupStepCode[]>(
    [],
  );
  const [pageError, setPageError] = useState<string | null>(null);

  // Password change step state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwdErrors, setPwdErrors] = useState<Record<string, string>>({});
  const [submittingPwd, setSubmittingPwd] = useState(false);

  // MFA enrolment state
  const [otpauthUri, setOtpauthUri] = useState("");
  const [manualKey, setManualKey] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [startingMfa, setStartingMfa] = useState(false);
  const [verifyingMfa, setVerifyingMfa] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Recovery codes step state
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [ackRecovery, setAckRecovery] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);
  const [finishingSetup, setFinishingSetup] = useState(false);

  const refreshSession = useCallback(async () => {
    setLoadingSession(true);
    setPageError(null);
    try {
      const state = await fetchDepartmentSetupSession();
      if (!state.authenticated) {
        navigate("/department", { replace: true });
        return;
      }

      setUserLabel(state.user?.fullName || state.user?.username || "");

      if (state.pendingSteps.length === 0) {
        navigate("/department/dashboard", { replace: true });
        return;
      }

      setPendingSteps(state.pendingSteps);
    } catch {
      navigate("/department", { replace: true });
    } finally {
      setLoadingSession(false);
    }
  }, [navigate]);

  useEffect(() => {
    void refreshSession();
    return () => {
      // Clear secrets from memory on unmount
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMfaCode("");
      setManualKey("");
      setRecoveryCodes([]);
    };
  }, [refreshSession]);

  const activeStep: DepartmentSetupStepCode | undefined =
    recoveryCodes.length > 0 && pendingSteps.includes("VIEW_RECOVERY_CODES")
      ? "VIEW_RECOVERY_CODES"
      : pendingSteps[0];

  const handleStartMfa = useCallback(async () => {
    setMfaError(null);
    setStartingMfa(true);
    try {
      const res = await startDepartmentMfaEnrolment();
      setOtpauthUri(res.otpauthUri);
      setManualKey(res.manualKey);
    } catch (err: unknown) {
      setMfaError(
        err instanceof ApiError
          ? err.message
          : "Could not initialize authenticator setup.",
      );
    } finally {
      setStartingMfa(false);
    }
  }, []);

  useEffect(() => {
    if (
      !loadingSession &&
      activeStep === "ENROL_MFA" &&
      !manualKey &&
      !startingMfa
    ) {
      void handleStartMfa();
    }
  }, [activeStep, handleStartMfa, loadingSession, manualKey, startingMfa]);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErrors({});
    setPageError(null);

    const parsed = departmentChangePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });

    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? "form");
        if (!next[field]) next[field] = issue.message;
      }
      setPwdErrors(next);
      return;
    }

    setSubmittingPwd(true);
    try {
      const res = await submitDepartmentSetupPassword({
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        confirmPassword: parsed.data.confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      if (res.pendingSteps && res.pendingSteps.length === 0) {
        navigate("/department/dashboard", { replace: true });
        return;
      }

      await refreshSession();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setPwdErrors(extractFieldErrors(err));
        setPageError(err.message);
      } else {
        setPageError("Failed to update password.");
      }
    } finally {
      setSubmittingPwd(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaError(null);

    const parsed = departmentMfaCodeSchema.safeParse({ code: mfaCode });
    if (!parsed.success) {
      setMfaError(
        parsed.error.issues[0]?.message ?? "Enter a valid 6-digit code.",
      );
      return;
    }

    setVerifyingMfa(true);
    try {
      const res = await verifyDepartmentMfaEnrolment(parsed.data.code);
      setMfaCode("");
      setManualKey("");
      setOtpauthUri("");

      if (res.recoveryCodes && res.recoveryCodes.length > 0) {
        setRecoveryCodes(res.recoveryCodes);
        setPendingSteps((prev) =>
          prev.includes("VIEW_RECOVERY_CODES")
            ? prev
            : [...prev.filter((s) => s !== "ENROL_MFA"), "VIEW_RECOVERY_CODES"],
        );
        return;
      }

      if (res.pendingSteps && res.pendingSteps.length === 0) {
        navigate("/department/dashboard", { replace: true });
        return;
      }

      await refreshSession();
    } catch (err: unknown) {
      setMfaError(
        err instanceof ApiError ? err.message : "Invalid verification code.",
      );
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleCompleteSetup = async () => {
    if (!ackRecovery) return;
    setPageError(null);
    setFinishingSetup(true);
    try {
      await completeDepartmentSetup();
      setRecoveryCodes([]);
      navigate("/department/dashboard", { replace: true });
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError
          ? err.message
          : "Could not complete account setup.",
      );
    } finally {
      setFinishingSetup(false);
    }
  };

  const handleCopyCodes = async () => {
    if (!recoveryCodes.length) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setCopiedCodes(true);
      window.setTimeout(() => setCopiedCodes(false), 2000);
    } catch {
      setPageError("Could not copy recovery codes automatically.");
    }
  };

  if (loadingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <div
          aria-busy="true"
          className="w-full max-w-lg space-y-4 rounded-md border border-border bg-card p-6"
        >
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-lg space-y-5 rounded-md border border-border bg-card p-6 text-card-foreground shadow-xs">
        <div className="border-b border-border pb-4">
          <p className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Department Portal &bull; First-Time Setup
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-foreground">
            Complete Account Security
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {userLabel ? `Signed in as ${userLabel}. ` : ""}
            Finish the required security steps below before accessing department
            requisitions.
          </p>

          {pendingSteps.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {pendingSteps.map((step) => (
                <span
                  key={step}
                  className={
                    step === activeStep
                      ? "rounded-md bg-primary px-2 py-0.5 font-mono text-[11px] font-medium text-primary-foreground"
                      : "rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                  }
                >
                  {step}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {pageError ? (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
          >
            {pageError}
          </div>
        ) : null}

        {/* STEP 1: CHANGE PASSWORD */}
        {activeStep === "CHANGE_PASSWORD" ? (
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Lock aria-hidden="true" className="h-4 w-4 text-primary" />
              <span>Set a New Password</span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-setup-current">
                Current temporary password
              </Label>
              <Input
                id="dept-setup-current"
                type={showPasswords ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={submittingPwd}
                className="rounded-md font-mono text-xs"
              />
              {pwdErrors.currentPassword ? (
                <p role="alert" className="text-xs text-destructive">
                  {pwdErrors.currentPassword}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="dept-setup-new">New password</Label>
                <button
                  type="button"
                  onClick={() => setShowPasswords((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  {showPasswords ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" /> Hide
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" /> Show
                    </>
                  )}
                </button>
              </div>
              <Input
                id="dept-setup-new"
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={submittingPwd}
                className="rounded-md font-mono text-xs"
              />
              {pwdErrors.newPassword ? (
                <p role="alert" className="text-xs text-destructive">
                  {pwdErrors.newPassword}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dept-setup-confirm">Confirm new password</Label>
              <Input
                id="dept-setup-confirm"
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={submittingPwd}
                className="rounded-md font-mono text-xs"
              />
              {pwdErrors.confirmPassword ? (
                <p role="alert" className="text-xs text-destructive">
                  {pwdErrors.confirmPassword}
                </p>
              ) : null}
            </div>

            <p className="text-[11px] text-muted-foreground">
              At least 12 characters with uppercase, lowercase, number, and
              symbol (no common or identity words).
            </p>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                disabled={submittingPwd}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {submittingPwd ? "Saving password..." : "Update password"}
              </Button>
            </div>
          </form>
        ) : null}

        {/* STEP 2: ENROL MFA */}
        {activeStep === "ENROL_MFA" ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck
                aria-hidden="true"
                className="h-4 w-4 text-primary"
              />
              <span>Enrol Authenticator App (TOTP)</span>
            </div>

            <p className="text-xs text-muted-foreground">
              Scan the QR code with your authenticator app, or copy the setup
              key manually if your camera cannot scan it.
            </p>

            {mfaError ? (
              <div
                role="alert"
                aria-live="assertive"
                className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
              >
                {mfaError}
              </div>
            ) : null}

            {startingMfa ? (
              <Skeleton className="h-48 w-full rounded-md" />
            ) : (
              <>
                {otpauthUri ? (
                  <div className="flex justify-center rounded-md border border-border bg-white p-4">
                    <QRCodeSVG
                      value={otpauthUri}
                      size={176}
                      level="M"
                      marginSize={4}
                      bgColor="#FFFFFF"
                      fgColor="#09090B"
                      aria-label="Authenticator setup QR code"
                    />
                  </div>
                ) : null}

                {manualKey ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="dept-mfa-key">Manual setup key</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="dept-mfa-key"
                        readOnly
                        value={manualKey}
                        className="rounded-md bg-muted font-mono text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard.writeText(manualKey);
                          setCopiedKey(true);
                          window.setTimeout(() => setCopiedKey(false), 2000);
                        }}
                        className="rounded-md"
                      >
                        {copiedKey ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                ) : null}

                <form
                  onSubmit={handleVerifyMfa}
                  className="space-y-3 border-t border-border pt-4"
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="dept-mfa-code">
                      6-digit verification code
                    </Label>
                    <Input
                      id="dept-mfa-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="000000"
                      value={mfaCode}
                      onChange={(e) =>
                        setMfaCode(e.target.value.replace(/\D/g, ""))
                      }
                      disabled={verifyingMfa}
                      className="rounded-md font-mono text-sm tracking-widest"
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button
                      type="submit"
                      disabled={verifyingMfa}
                      className="rounded-md bg-primary text-primary-foreground"
                    >
                      {verifyingMfa ? "Verifying..." : "Verify & continue"}
                    </Button>
                  </div>
                </form>
              </>
            )}
          </div>
        ) : null}

        {/* STEP 3: VIEW RECOVERY CODES */}
        {activeStep === "VIEW_RECOVERY_CODES" ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <KeyRound aria-hidden="true" className="h-4 w-4 text-primary" />
                <span>Save Your Recovery Codes</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyCodes()}
                className="rounded-md text-xs"
              >
                {copiedCodes ? (
                  <>
                    <Check className="mr-1.5 h-3.5 w-3.5 text-success" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Copy all
                  </>
                )}
              </Button>
            </div>

            <p className="text-xs text-muted-foreground">
              Store these single-use recovery codes somewhere safe in case you
              lose access to your authenticator device.
            </p>

            <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/40 p-3 font-mono text-xs">
              {recoveryCodes.map((code) => (
                <div
                  key={code}
                  className="rounded-md border border-border bg-card px-2.5 py-1.5 text-center"
                >
                  {code}
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 rounded-md border border-border bg-background p-3 text-xs">
              <input
                type="checkbox"
                checked={ackRecovery}
                onChange={(e) => setAckRecovery(e.target.checked)}
                className="h-4 w-4 rounded-md border-border accent-primary"
              />
              <span>I have saved these recovery codes securely.</span>
            </label>

            <div className="flex justify-end">
              <Button
                type="button"
                disabled={!ackRecovery || finishingSetup}
                onClick={() => void handleCompleteSetup()}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {finishingSetup ? "Finishing..." : "Enter Department Portal"}
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
