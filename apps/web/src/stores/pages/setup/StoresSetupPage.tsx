/**
 * @file StoresSetupPage.tsx
 * @description First-login onboarding wizard (`/stores/setup`) handling CHANGE_PASSWORD, ENROL_MFA, and VERIFY_MFA.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
  Warehouse,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useLoaderData, useLocation, useNavigate } from "react-router";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  fetchStoresSession,
  logoutStoresUser,
  setupChangeStoresPassword,
  setupStartStoresMfa,
  setupVerifyStoresMfaChallenge,
  setupVerifyStoresMfaEnrollment,
} from "../../api/stores.auth.api";
import type {
  StoresSessionUser,
  StoresSetupLoaderData,
  StoresSetupStep,
} from "../../types/auth.types.stores";

const STEP_ORDER: StoresSetupStep[] = [
  "CHANGE_PASSWORD",
  "ENROL_MFA",
  "VERIFY_MFA",
];

const STEP_META: Record<
  StoresSetupStep,
  { title: string; subtitle: string; icon: typeof Lock }
> = {
  CHANGE_PASSWORD: {
    title: "1. Change Temporary Password",
    subtitle: "Set a strong personal password to secure your Stores account.",
    icon: Lock,
  },
  ENROL_MFA: {
    title: "2. Enroll Two-Factor Authentication",
    subtitle:
      "Scan the QR code with Google Authenticator or Authy and save your recovery codes.",
    icon: Smartphone,
  },
  VERIFY_MFA: {
    title: "3. Verify Authenticator Code",
    subtitle: "Enter a 6-digit code to complete session elevation.",
    icon: KeyRound,
  },
};

interface PasswordRuleCheck {
  id: string;
  label: string;
  passed: boolean;
}

function evaluatePasswordRules(
  password: string,
  user: StoresSessionUser,
): PasswordRuleCheck[] {
  const lower = password.toLowerCase();
  const forbiddenTokens = [
    user.username,
    user.email?.split("@")[0],
    user.staffId ?? undefined,
  ]
    .filter((t): t is string => Boolean(t && t.trim().length >= 3))
    .map((t) => t.trim().toLowerCase());

  const containsIdentity = forbiddenTokens.some((tok) => lower.includes(tok));

  return [
    {
      id: "length",
      label: "At least 12 characters",
      passed: password.length >= 12,
    },
    {
      id: "upper",
      label: "At least one uppercase letter (A–Z)",
      passed: /[A-Z]/.test(password),
    },
    {
      id: "lower",
      label: "At least one lowercase letter (a–z)",
      passed: /[a-z]/.test(password),
    },
    {
      id: "number",
      label: "At least one number (0–9)",
      passed: /[0-9]/.test(password),
    },
    {
      id: "symbol",
      label: "At least one symbol (!@#$%^&*()-_=+)",
      passed: /[^A-Za-z0-9\s]/.test(password),
    },
    {
      id: "identity",
      label: "Does not contain your username, email prefix, or staff ID",
      passed: password.length > 0 && !containsIdentity,
    },
  ];
}

export function StoresSetupPage() {
  const loaderData = useLoaderData() as StoresSetupLoaderData;
  const location = useLocation();
  const navigate = useNavigate();

  const navState = (location.state ?? null) as {
    requiredSteps?: StoresSetupStep[];
    user?: StoresSessionUser;
  } | null;

  const user = navState?.user ?? loaderData.user;
  const [pendingSteps, setPendingSteps] = useState<StoresSetupStep[]>(() => {
    const initial =
      navState?.requiredSteps && navState.requiredSteps.length > 0
        ? navState.requiredSteps
        : loaderData.pendingSteps;
    return STEP_ORDER.filter((s) => initial.includes(s));
  });

  // Keep a frozen list of total steps required during this setup session for the progress bar
  const [sessionSteps] = useState<StoresSetupStep[]>(() => {
    const initial =
      navState?.requiredSteps && navState.requiredSteps.length > 0
        ? navState.requiredSteps
        : loaderData.pendingSteps;
    return STEP_ORDER.filter((s) => initial.includes(s));
  });

  const activeStep: StoresSetupStep | null = pendingSteps[0] ?? null;

  const [stepError, setStepError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  // Step 1: CHANGE_PASSWORD state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  // Step 2: ENROL_MFA state
  const [mfaSetup, setMfaSetup] = useState<{
    otpauthUri: string;
    manualKey: string;
  } | null>(null);
  const [loadingMfaSetup, setLoadingMfaSetup] = useState(false);
  const [enrolOtpCode, setEnrolOtpCode] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [savedRecoveryConfirmed, setSavedRecoveryConfirmed] = useState(false);
  const [copiedRecoveryCodes, setCopiedRecoveryCodes] = useState(false);

  // Step 3: VERIFY_MFA state
  const [challengeCode, setChallengeCode] = useState("");
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);

  const passwordRules = useMemo(
    () => evaluatePasswordRules(newPassword, user),
    [newPassword, user],
  );
  const allPasswordRulesMet = passwordRules.every((r) => r.passed);

  const syncSessionSteps = useCallback(async () => {
    const session = await fetchStoresSession();
    if (!session.user) {
      navigate("/storekeeper", { replace: true });
      return;
    }
    const ordered = STEP_ORDER.filter((s) => session.pendingSteps.includes(s));
    setPendingSteps(ordered);
  }, [navigate]);

  // Automatically initialize MFA enrollment when ENROL_MFA becomes the active step
  useEffect(() => {
    if (
      activeStep !== "ENROL_MFA" ||
      mfaSetup ||
      recoveryCodes.length > 0 ||
      loadingMfaSetup
    ) {
      return;
    }

    let cancelled = false;
    setLoadingMfaSetup(true);
    setStepError(null);

    void setupStartStoresMfa()
      .then((res) => {
        if (!cancelled) {
          setMfaSetup(res);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setStepError(
            err instanceof ApiError
              ? err.message
              : "Failed to initialize two-factor authentication setup.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingMfaSetup(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeStep, loadingMfaSetup, mfaSetup, recoveryCodes.length]);

  // Redirect to dashboard once setup is complete and recovery codes (if shown) are acknowledged
  useEffect(() => {
    if (pendingSteps.length === 0 && recoveryCodes.length === 0) {
      const timer = window.setTimeout(() => {
        navigate("/storekeeper/dashboard", { replace: true });
      }, 1400);
      return () => window.clearTimeout(timer);
    }
  }, [navigate, pendingSteps.length, recoveryCodes.length]);

  // Clear secrets on unmount
  useEffect(() => {
    return () => {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setMfaSetup(null);
      setRecoveryCodes([]);
    };
  }, []);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logoutStoresUser();
    } finally {
      navigate("/storekeeper", { replace: true });
    }
  };

  // Submit Step 1: CHANGE_PASSWORD
  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);
    setFieldErrors({});

    if (!currentPassword) {
      setFieldErrors({ currentPassword: "Current password is required." });
      return;
    }
    if (!allPasswordRulesMet) {
      setFieldErrors({
        newPassword: "New password must satisfy every policy rule above.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFieldErrors({
        confirmPassword: "Password confirmation does not match.",
      });
      return;
    }

    setBusy(true);
    try {
      const res = await setupChangeStoresPassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      if (res.pendingSteps) {
        setPendingSteps(
          STEP_ORDER.filter((s) => res.pendingSteps!.includes(s)),
        );
      } else {
        await syncSessionSteps();
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFieldErrors(extractFieldErrors(err));
        setStepError(err.message);
      } else {
        setStepError("Could not update your password.");
      }
    } finally {
      setBusy(false);
    }
  };

  // Submit Step 2: Confirm ENROL_MFA OTP
  const handleVerifyEnrollment = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    if (!/^\d{6}$/.test(enrolOtpCode.trim())) {
      setStepError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setBusy(true);
    try {
      const res = await setupVerifyStoresMfaEnrollment(enrolOtpCode.trim());
      setEnrolOtpCode("");
      setMfaSetup(null);

      if (res.recoveryCodes.length > 0) {
        setRecoveryCodes(res.recoveryCodes);
        setSavedRecoveryConfirmed(false);
      } else if (res.pendingSteps) {
        setPendingSteps(
          STEP_ORDER.filter((s) => res.pendingSteps!.includes(s)),
        );
      } else {
        await syncSessionSteps();
      }
    } catch (err: unknown) {
      setStepError(
        err instanceof ApiError
          ? err.message
          : "Verification code rejected. Please try the current 6-digit code.",
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRecoveryCodes = async () => {
    const text = recoveryCodes.join("\n");
    await navigator.clipboard.writeText(text);
    setCopiedRecoveryCodes(true);
    window.setTimeout(() => setCopiedRecoveryCodes(false), 2000);
  };

  const handleDownloadRecoveryCodes = () => {
    const content = [
      "Lands Commission — Stores Portal Recovery Codes",
      `Account: ${user.username} (${user.email})`,
      `Generated: ${new Date().toISOString()}`,
      "",
      ...recoveryCodes,
      "",
      "Store these one-time codes in a secure location.",
    ].join("\n");

    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lc-stores-recovery-codes-${user.username}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCompleteRecoveryStep = async () => {
    setBusy(true);
    try {
      setRecoveryCodes([]);
      await syncSessionSteps();
    } finally {
      setBusy(false);
    }
  };

  // Submit Step 3: VERIFY_MFA
  const handleVerifyChallenge = async (e: React.FormEvent) => {
    e.preventDefault();
    setStepError(null);

    const trimmed = challengeCode.trim();
    if (!trimmed) {
      setStepError(
        useRecoveryMode
          ? "Enter one of your backup recovery codes."
          : "Enter your 6-digit authenticator code.",
      );
      return;
    }

    setBusy(true);
    try {
      const res = await setupVerifyStoresMfaChallenge(
        useRecoveryMode ? { recoveryCode: trimmed } : { code: trimmed },
      );
      setChallengeCode("");

      if (res.pendingSteps) {
        setPendingSteps(
          STEP_ORDER.filter((s) => res.pendingSteps!.includes(s)),
        );
      } else {
        await syncSessionSteps();
      }
    } catch (err: unknown) {
      setStepError(
        err instanceof ApiError ? err.message : "Invalid verification code.",
      );
    } finally {
      setBusy(false);
    }
  };

  const isCompleted = pendingSteps.length === 0 && recoveryCodes.length === 0;

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Header Card */}
        <div className="rounded-md border border-border bg-card p-5 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-primary uppercase">
                <Warehouse aria-hidden="true" className="h-4 w-4" />
                <span>Stores Portal &bull; First-Login Setup</span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                Complete Your Account Setup
              </h1>
              <p className="text-xs text-muted-foreground">
                Signed in as{" "}
                <span className="font-medium text-foreground">
                  {user.fullName}
                </span>{" "}
                (<span className="font-mono">{user.username}</span>) &bull;{" "}
                <span className="font-mono text-[11px]">
                  {user.roles.join(", ")}
                </span>
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              className="rounded-md text-xs"
            >
              <LogOut aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
              {signingOut ? "Signing out..." : "Sign out"}
            </Button>
          </div>

          {/* Step Progress Indicator */}
          {sessionSteps.length > 0 ? (
            <ol
              aria-label="Setup steps"
              className="mt-5 grid grid-cols-1 gap-2 border-t border-border pt-4 sm:grid-cols-3"
            >
              {sessionSteps.map((step, idx) => {
                const isDone =
                  !pendingSteps.includes(step) &&
                  !(step === "ENROL_MFA" && recoveryCodes.length > 0);
                const isCurrent =
                  step === activeStep ||
                  (step === "ENROL_MFA" && recoveryCodes.length > 0);
                const label =
                  step === "CHANGE_PASSWORD"
                    ? "Change Password"
                    : step === "ENROL_MFA"
                      ? "Enroll MFA"
                      : "Verify MFA";

                return (
                  <li
                    key={step}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium",
                      isDone
                        ? "border-success/40 bg-success/10 text-success"
                        : isCurrent
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-muted/30 text-muted-foreground",
                    )}
                  >
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current font-mono text-[11px]">
                      {isDone ? <Check className="h-3 w-3" /> : idx + 1}
                    </span>
                    <span className="truncate">{label}</span>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </div>

        {stepError ? (
          <div
            role="alert"
            aria-live="assertive"
            className="rounded-md border border-destructive/40 bg-destructive/15 p-3 text-xs text-destructive"
          >
            {stepError}
          </div>
        ) : null}

        {/* STEP 1: CHANGE_PASSWORD */}
        {activeStep === "CHANGE_PASSWORD" ? (
          <form
            onSubmit={handlePasswordSubmit}
            className="space-y-4 rounded-md border border-border bg-card p-6 shadow-xs"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  {STEP_META.CHANGE_PASSWORD.title}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {STEP_META.CHANGE_PASSWORD.subtitle}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowPasswords((prev) => !prev)}
                className="h-7 rounded-md px-2 text-xs text-muted-foreground"
              >
                {showPasswords ? (
                  <>
                    <EyeOff className="mr-1.5 h-3.5 w-3.5" /> Hide
                  </>
                ) : (
                  <>
                    <Eye className="mr-1.5 h-3.5 w-3.5" /> Show
                  </>
                )}
              </Button>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setup-cur-password">
                Current / Temporary Password *
              </Label>
              <Input
                id="setup-cur-password"
                type={showPasswords ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                disabled={busy}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="rounded-md"
                required
              />
              {fieldErrors.currentPassword ? (
                <p role="alert" className="text-xs text-destructive">
                  {fieldErrors.currentPassword}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setup-new-password">New Password *</Label>
              <Input
                id="setup-new-password"
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                value={newPassword}
                disabled={busy}
                onChange={(e) => setNewPassword(e.target.value)}
                className="rounded-md"
                required
              />
              {fieldErrors.newPassword ? (
                <p role="alert" className="text-xs text-destructive">
                  {fieldErrors.newPassword}
                </p>
              ) : null}

              {/* Live Password Policy Checklist */}
              <ul className="mt-2 space-y-1 rounded-md border border-border bg-muted/30 p-3 text-xs">
                {passwordRules.map((rule) => (
                  <li
                    key={rule.id}
                    className={cn(
                      "flex items-center gap-2",
                      rule.passed ? "text-success" : "text-muted-foreground",
                    )}
                  >
                    <Check
                      aria-hidden="true"
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        rule.passed ? "opacity-100" : "opacity-30",
                      )}
                    />
                    <span>{rule.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setup-confirm-password">
                Confirm New Password *
              </Label>
              <Input
                id="setup-confirm-password"
                type={showPasswords ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                disabled={busy}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="rounded-md"
                required
              />
              {fieldErrors.confirmPassword ? (
                <p role="alert" className="text-xs text-destructive">
                  {fieldErrors.confirmPassword}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end border-t border-border pt-4">
              <Button
                type="submit"
                disabled={busy || !allPasswordRulesMet}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {busy ? "Saving password..." : "Save Password & Continue"}
              </Button>
            </div>
          </form>
        ) : null}

        {/* STEP 2: ENROL_MFA */}
        {activeStep === "ENROL_MFA" && recoveryCodes.length === 0 ? (
          <div className="space-y-5 rounded-md border border-border bg-card p-6 shadow-xs">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {STEP_META.ENROL_MFA.title}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {STEP_META.ENROL_MFA.subtitle}
              </p>
            </div>

            {loadingMfaSetup ? (
              <p className="text-xs text-muted-foreground">
                Generating authenticator enrollment key...
              </p>
            ) : mfaSetup ? (
              <>
                <div className="flex flex-col items-center gap-4 rounded-md border border-border bg-muted/20 p-4 sm:flex-row">
                  <div className="shrink-0 rounded-md border border-border bg-white p-3">
                    <QRCodeSVG
                      value={mfaSetup.otpauthUri}
                      size={168}
                      level="M"
                      marginSize={2}
                      bgColor="#FFFFFF"
                      fgColor="#09090B"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2 text-xs">
                    <p className="font-medium text-foreground">
                      Can&apos;t scan the QR code?
                    </p>
                    <p className="text-muted-foreground">
                      Enter this setup key manually into Google Authenticator,
                      Microsoft Authenticator, or Authy:
                    </p>
                    <div className="flex items-center gap-2">
                      <Input
                        readOnly
                        value={mfaSetup.manualKey}
                        className="rounded-md bg-background font-mono text-xs"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            mfaSetup.manualKey,
                          );
                          setCopiedSecret(true);
                          window.setTimeout(() => setCopiedSecret(false), 2000);
                        }}
                        className="rounded-md"
                      >
                        {copiedSecret ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                </div>

                <form onSubmit={handleVerifyEnrollment} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="setup-enrol-otp">
                      6-Digit Authenticator Code *
                    </Label>
                    <Input
                      id="setup-enrol-otp"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      value={enrolOtpCode}
                      disabled={busy}
                      onChange={(e) =>
                        setEnrolOtpCode(e.target.value.replace(/\D/g, ""))
                      }
                      className="max-w-xs rounded-md font-mono text-sm tracking-widest"
                      required
                    />
                  </div>

                  <div className="flex justify-end border-t border-border pt-4">
                    <Button
                      type="submit"
                      disabled={busy || enrolOtpCode.length !== 6}
                      className="rounded-md bg-primary text-primary-foreground"
                    >
                      {busy
                        ? "Verifying..."
                        : "Verify & Generate Recovery Codes"}
                    </Button>
                  </div>
                </form>
              </>
            ) : null}
          </div>
        ) : null}

        {/* STEP 2B: RECOVERY CODES ACKNOWLEDGMENT */}
        {recoveryCodes.length > 0 ? (
          <div className="space-y-5 rounded-md border border-border bg-card p-6 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Save Your One-Time Recovery Codes
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  If you ever lose access to your authenticator device, each
                  code below can be used once to sign in. They will not be shown
                  again.
                </p>
              </div>
              <ShieldCheck
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/40 p-4 font-mono text-xs sm:grid-cols-5">
              {recoveryCodes.map((code) => (
                <div
                  key={code}
                  className="rounded-md border border-border bg-card px-2.5 py-1.5 text-center font-semibold text-foreground"
                >
                  {code}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyRecoveryCodes()}
                className="rounded-md text-xs"
              >
                {copiedRecoveryCodes ? (
                  <>
                    <Check className="mr-1.5 h-3.5 w-3.5 text-success" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    Copy codes
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadRecoveryCodes}
                className="rounded-md text-xs"
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Download .txt
              </Button>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-muted/20 p-3 text-xs text-foreground">
              <input
                type="checkbox"
                checked={savedRecoveryConfirmed}
                onChange={(e) => setSavedRecoveryConfirmed(e.target.checked)}
                className="h-4 w-4 rounded-md border-border accent-primary"
              />
              <span>I have saved my recovery codes in a secure location.</span>
            </label>

            <div className="flex justify-end border-t border-border pt-4">
              <Button
                type="button"
                disabled={!savedRecoveryConfirmed || busy}
                onClick={() => void handleCompleteRecoveryStep()}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {busy ? "Finishing..." : "Continue"}
              </Button>
            </div>
          </div>
        ) : null}

        {/* STEP 3: VERIFY_MFA */}
        {activeStep === "VERIFY_MFA" && recoveryCodes.length === 0 ? (
          <form
            onSubmit={handleVerifyChallenge}
            className="space-y-4 rounded-md border border-border bg-card p-6 shadow-xs"
          >
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {STEP_META.VERIFY_MFA.title}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {STEP_META.VERIFY_MFA.subtitle}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setup-challenge-code">
                {useRecoveryMode
                  ? "Backup Recovery Code *"
                  : "6-Digit Authenticator Code *"}
              </Label>
              <Input
                id="setup-challenge-code"
                inputMode={useRecoveryMode ? "text" : "numeric"}
                autoComplete="one-time-code"
                maxLength={useRecoveryMode ? 32 : 6}
                placeholder={useRecoveryMode ? "XXXX-XXXX" : "123456"}
                value={challengeCode}
                disabled={busy}
                onChange={(e) =>
                  setChallengeCode(
                    useRecoveryMode
                      ? e.target.value
                      : e.target.value.replace(/\D/g, ""),
                  )
                }
                className="max-w-xs rounded-md font-mono text-sm"
                required
              />
            </div>

            <div>
              <button
                type="button"
                onClick={() => {
                  setUseRecoveryMode((prev) => !prev);
                  setChallengeCode("");
                  setStepError(null);
                }}
                className="text-xs font-medium text-primary underline"
              >
                {useRecoveryMode
                  ? "Use 6-digit authenticator app code instead"
                  : "Use a recovery code instead"}
              </button>
            </div>

            <div className="flex justify-end border-t border-border pt-4">
              <Button
                type="submit"
                disabled={busy || !challengeCode.trim()}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {busy ? "Verifying..." : "Verify & Complete Setup"}
              </Button>
            </div>
          </form>
        ) : null}

        {/* COMPLETION STATE */}
        {isCompleted ? (
          <div className="space-y-4 rounded-md border border-border bg-card p-8 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-foreground">
                Stores Account Setup Complete
              </h2>
              <p className="text-xs text-muted-foreground">
                Redirecting you to the Stores Dashboard...
              </p>
            </div>
            <div>
              <Button
                type="button"
                onClick={() =>
                  navigate("/storekeeper/dashboard", { replace: true })
                }
                className="rounded-md bg-primary text-primary-foreground"
              >
                Go to Stores Dashboard
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
