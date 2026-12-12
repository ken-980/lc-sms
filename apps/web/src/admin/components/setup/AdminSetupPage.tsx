/**
 * @file AdminSetupPage.tsx
 * @description Full-screen first-login setup flow at `/admin/setup` (outside AdminLayout).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { BrandLogo } from "@/components/nav/BrandLogo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchAdminSession } from "../../api/setup.api";
import { ChangePasswordStep } from "../../components/setup/ChangePasswordStep";
import { EnrolMfaStep } from "../../components/setup/EnrolMfaStep";
import { RecoveryCodesStep } from "../../components/setup/RecoveryCodesStep";
import {
  SetupStepper,
  type SetupStepItem,
} from "../../components/setup/SetupStepper";
import { VerifyIdentityStep } from "../../components/setup/VerifyIdentityStep";
import { getAdminDashboardRole } from "../../helpers/getAdminDashboardRole";
import type {
  AdminSessionUser,
  SetupStepCode,
  UiSetupStepId,
} from "../../types/setup.types";

const STEP_LABELS: Record<SetupStepCode, string> = {
  VERIFY_MFA: "Verify identity",
  CHANGE_PASSWORD: "New password",
  ENROL_MFA: "Authenticator",
};

/**
 * Resolves the destination dashboard path after setup completes.
 */
function resolveDashboardPath(roles: string[]): string {
  return getAdminDashboardRole(roles) === "SUPER_ADMIN"
    ? "/admin/super/dashboard"
    : "/admin/dashboard";
}

/**
 * Full-screen first-login setup wizard outside AdminLayout.
 */
export function AdminSetupPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loadingSession, setLoadingSession] = useState(true);
  const [pendingSteps, setPendingSteps] = useState<SetupStepCode[]>([]);
  const [user, setUser] = useState<AdminSessionUser | undefined>(undefined);
  const [showRecoveryStep, setShowRecoveryStep] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [completedIds, setCompletedIds] = useState<Set<UiSetupStepId>>(
    new Set(),
  );
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const syncSession = useCallback(async () => {
    try {
      const session = await fetchAdminSession();
      if (!session?.authenticated && !session?.user) {
        navigate("/admin", { replace: true });
        return;
      }

      const steps = session.pendingSteps ?? session.requiredSteps ?? [];
      setUser(session.user);
      setPendingSteps(steps);

      if (steps.length === 0 && !showRecoveryStep) {
        navigate(resolveDashboardPath(session.user?.roles ?? []), {
          replace: true,
        });
        return;
      }
    } catch {
      navigate("/admin", { replace: true });
    } finally {
      setLoadingSession(false);
    }
  }, [navigate, showRecoveryStep]);

  useEffect(() => {
    void syncSession();
    return () => {
      // Clear sensitive recovery codes on unmount.
      setRecoveryCodes([]);
    };
  }, [syncSession]);

  const visibleSteps = useMemo<SetupStepItem[]>(() => {
    const items: SetupStepItem[] = pendingSteps.map((code) => ({
      id: code,
      label: STEP_LABELS[code],
    }));

    if (showRecoveryStep || items.some((s) => s.id === "ENROL_MFA")) {
      if (showRecoveryStep) {
        items.push({ id: "RECOVERY_CODES", label: "Recovery codes" });
      }
    }

    return items;
  }, [pendingSteps, showRecoveryStep]);

  const activeStepId: UiSetupStepId = useMemo(() => {
    if (showRecoveryStep && pendingSteps.length === 0) {
      return "RECOVERY_CODES";
    }
    const requested = searchParams.get("step") as UiSetupStepId | null;
    if (requested && visibleSteps.some((s) => s.id === requested)) {
      return requested;
    }
    return visibleSteps[0]?.id ?? "CHANGE_PASSWORD";
  }, [pendingSteps.length, searchParams, showRecoveryStep, visibleSteps]);

  useEffect(() => {
    if (
      !loadingSession &&
      activeStepId &&
      searchParams.get("step") !== activeStepId
    ) {
      setSearchParams({ step: activeStepId }, { replace: true });
    }
  }, [activeStepId, loadingSession, searchParams, setSearchParams]);

  const handleSessionExpired = useCallback(
    (message: string) => {
      setRecoveryCodes([]);
      const target =
        getAdminDashboardRole(user?.roles ?? []) === "SUPER_ADMIN"
          ? "/admin"
          : "/admin/sys-admin";
      navigate(target, { replace: true, state: { message } });
    },
    [navigate, user?.roles],
  );

  const handleStepCompleted = async (
    stepId: UiSetupStepId,
    notice?: string,
  ) => {
    setCompletedIds((prev) => new Set(prev).add(stepId));
    if (notice) {
      setBannerMessage(notice);
    }
    await syncSession();
  };

  const handleEnrolled = async (codes: string[]) => {
    setCompletedIds((prev) => new Set(prev).add("ENROL_MFA"));
    setRecoveryCodes(codes);
    setShowRecoveryStep(true);
    await syncSession();
  };

  const handleFinishRecovery = () => {
    const codesToClear = recoveryCodes;
    void codesToClear;
    setRecoveryCodes([]);
    setShowRecoveryStep(false);
    navigate(resolveDashboardPath(user?.roles ?? []), { replace: true });
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="flex h-16 items-center justify-between border-b border-border bg-card px-4 lg:px-6">
        <BrandLogo size="sm" />
        <ThemeSwitcher />
      </header>

      <main className="mx-auto max-w-4xl space-y-6 p-4 sm:p-6">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight text-foreground">
            Account Security Setup
          </h1>
          <p className="text-xs text-muted-foreground">
            Complete your required security steps before accessing the
            administrative workspace.
          </p>
        </div>

        {bannerMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-md border border-warning/40 bg-warning/20 p-3 text-xs text-warning-foreground dark:text-warning"
          >
            {bannerMessage}
          </div>
        ) : null}

        {loadingSession ? (
          <div className="space-y-6" aria-busy="true">
            <Skeleton className="h-24 w-full rounded-md" />
            <Skeleton className="h-72 w-full rounded-md" />
          </div>
        ) : (
          <>
            {visibleSteps.length > 0 ? (
              <SetupStepper
                steps={visibleSteps}
                activeStepId={activeStepId}
                completedIds={completedIds}
              />
            ) : null}

            <section className="rounded-md border border-border bg-card p-5 text-card-foreground shadow-xs sm:p-6">
              {activeStepId === "VERIFY_MFA" ? (
                <VerifyIdentityStep
                  onCompleted={(warning) =>
                    handleStepCompleted("VERIFY_MFA", warning)
                  }
                  onSessionExpired={handleSessionExpired}
                />
              ) : null}

              {activeStepId === "CHANGE_PASSWORD" ? (
                <ChangePasswordStep
                  username={user?.username}
                  email={user?.email}
                  onCompleted={() => handleStepCompleted("CHANGE_PASSWORD")}
                  onSessionExpired={handleSessionExpired}
                />
              ) : null}

              {activeStepId === "ENROL_MFA" ? (
                <EnrolMfaStep
                  onEnrolled={handleEnrolled}
                  onSessionExpired={handleSessionExpired}
                />
              ) : null}

              {activeStepId === "RECOVERY_CODES" ? (
                <RecoveryCodesStep
                  codes={recoveryCodes}
                  onContinue={handleFinishRecovery}
                />
              ) : null}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
