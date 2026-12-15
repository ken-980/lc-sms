/**
 * @file AdminAccountPage.tsx
 * @description Deep-linkable `/admin/account` page with Profile, Security, Sessions, and Activity tabs.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Camera,
  Check,
  Copy,
  KeyRound,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User,
  PenTool,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useSearchParams } from "react-router";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  deleteAccountAvatar,
  fetchAccountMe,
  fetchAccountSessions,
  fetchSecurityActivity,
  regenerateRecoveryCodes,
  revokeAccountSession,
  revokeAllOtherSessions,
  startMfaReenrol,
  updateAccountProfile,
  uploadAccountAvatar,
  verifyMfaReenrol,
} from "../../api/account.api";

import { SignatureSettingsCard } from "@/components/SignatureSettingsCard";

import { UserAvatar } from "@/admin/shared/UserAvatar";
import { StatusPill } from "@/admin/shared/StatusPill";

import {
  changePasswordSchema,
  enrolVerifyCodeSchema,
} from "@/admin/schema/setup.schemas";

import type {
  AccountMeData,
  AccountSessionItem,
  SecurityActivityItem,
} from "../../types/account.types";

// 2. Tabs & role check inside AdminAccountPage()
type AccountTab =
  | "profile"
  | "security"
  | "signature"
  | "sessions"
  | "activity";

const TABS: { id: AccountTab; label: string; icon: typeof User }[] = [
  { id: "profile", label: "Profile", icon: User },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "signature", label: "Signature", icon: PenTool },
  { id: "sessions", label: "Sessions", icon: MonitorSmartphone },
  { id: "activity", label: "Activity", icon: Activity },
];

const PRIVILEGED_ADMIN_ROLES = new Set(["SUPER_ADMIN", "SYSTEM_ADMIN"]);

const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_AVATAR_BYTES = 1024 * 1024; // 1 MB

/**
 * Renders `/admin/account` opened from the top-right UserProfileMenu.
 */
export function AdminAccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") as AccountTab | null;

  const [meData, setMeData] = useState<AccountMeData | null>(null);
  const [loadingMe, setLoadingMe] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const userRoles = meData?.user.roles ?? [];
  const isPrivilegedAdmin = userRoles.some((role: string) =>
    PRIVILEGED_ADMIN_ROLES.has(role),
  );
  const visibleTabs = isPrivilegedAdmin
    ? TABS.filter((tab) => tab.id !== "signature")
    : TABS;
  const requestedTab: AccountTab =
    rawTab && TABS.some((tab) => tab.id === rawTab) ? rawTab : "profile";
  const activeTab: AccountTab =
    requestedTab === "signature" && isPrivilegedAdmin
      ? "profile"
      : requestedTab;

  // Profile form state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>(
    {},
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar state
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Password form state (secrets stay in state only)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdErrors, setPwdErrors] = useState<Record<string, string>>({});
  const [savingPwd, setSavingPwd] = useState(false);

  // MFA replace device state
  const [reenrolData, setReenrolData] = useState<{
    otpauthUri: string;
    manualKey: string;
  } | null>(null);
  const [reenrolCode, setReenrolCode] = useState("");
  const [reenrolError, setReenrolError] = useState<string | null>(null);
  const [reenrolBusy, setReenrolBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // One-time recovery codes in memory
  const [freshRecoveryCodes, setFreshRecoveryCodes] = useState<string[]>([]);
  const [regenBusy, setRegenBusy] = useState(false);

  // Sessions & Activity state
  const [sessions, setSessions] = useState<AccountSessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [activities, setActivities] = useState<SecurityActivityItem[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const loadAccount = useCallback(async () => {
    setLoadingMe(true);
    setPageError(null);
    try {
      const data = await fetchAccountMe();
      setMeData(data);
      setFullName(data.user.fullName ?? "");
      setPhone(data.user.phone ?? "");
      setEmail(data.user.email ?? "");
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError
          ? err.message
          : "Failed to load account details.",
      );
    } finally {
      setLoadingMe(false);
    }
  }, []);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const list = await fetchAccountSessions();
      setSessions(list);
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError
          ? err.message
          : "Failed to load active sessions.",
      );
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  const loadActivity = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const list = await fetchSecurityActivity();
      setActivities(list);
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError
          ? err.message
          : "Failed to load security activity.",
      );
    } finally {
      setLoadingActivity(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount();
    return () => {
      // Clear secrets on unmount
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setReenrolData(null);
      setReenrolCode("");
      setFreshRecoveryCodes([]);
    };
  }, [loadAccount]);

  useEffect(() => {
    if (activeTab === "sessions") {
      void loadSessions();
    } else if (activeTab === "activity") {
      void loadActivity();
    }
  }, [activeTab, loadActivity, loadSessions]);

  const setTab = (tab: AccountTab) => {
    setBannerSuccess(null);
    setPageError(null);
    setSearchParams({ tab });
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErrors({});
    setPageError(null);
    setBannerSuccess(null);

    if (!fullName.trim()) {
      setProfileErrors({ fullName: "Full name is required." });
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await updateAccountProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
      });
      setMeData((prev) =>
        prev ? { ...prev, user: { ...prev.user, ...updated } } : prev,
      );
      setBannerSuccess("Profile details saved.");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setProfileErrors(extractFieldErrors(err));
        setPageError(err.message);
      } else {
        setPageError("Could not save profile changes.");
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    setAvatarError(null);
    setBannerSuccess(null);

    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setAvatarError("Only PNG, JPEG, or WebP images are allowed.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("Image must be 1 MB or smaller.");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setAvatarPreview(previewUrl);
    setUploadingAvatar(true);

    try {
      const res = await uploadAccountAvatar(file);
      setMeData((prev) =>
        prev
          ? {
              ...prev,
              user: { ...prev.user, profileImageUrl: res.profileImageUrl },
            }
          : prev,
      );
      setBannerSuccess("Profile photo updated.");
    } catch (err: unknown) {
      setAvatarPreview(null);
      setAvatarError(
        err instanceof ApiError ? err.message : "Failed to upload avatar.",
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setBannerSuccess(null);
    setUploadingAvatar(true);
    try {
      await deleteAccountAvatar();
      setAvatarPreview(null);
      setMeData((prev) =>
        prev
          ? { ...prev, user: { ...prev.user, profileImageUrl: null } }
          : prev,
      );
      setBannerSuccess("Profile photo removed.");
    } catch (err: unknown) {
      setAvatarError(
        err instanceof ApiError ? err.message : "Failed to remove avatar.",
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdErrors({});
    setPageError(null);
    setBannerSuccess(null);

    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const k = String(issue.path[0] ?? "form");
        if (!errs[k]) errs[k] = issue.message;
      }
      setPwdErrors(errs);
      return;
    }

    setSavingPwd(true);
    try {
      await requestWithReauth({
        url: "/api/v1/account/password/change",
        method: "POST",
        data: parsed.data,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setBannerSuccess(
        "Password changed successfully. Other sessions have been signed out.",
      );
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setPwdErrors(extractFieldErrors(err));
        setPageError(err.message);
      } else {
        setPageError("Failed to change password.");
      }
    } finally {
      setSavingPwd(false);
    }
  };

  const handleStartReplaceDevice = async () => {
    setReenrolError(null);
    setBannerSuccess(null);
    setReenrolBusy(true);
    try {
      const res = await startMfaReenrol();
      setReenrolData({ otpauthUri: res.otpauthUri, manualKey: res.manualKey });
      setReenrolCode("");
    } catch (err: unknown) {
      setReenrolError(
        err instanceof ApiError
          ? err.message
          : "Could not start authenticator replacement.",
      );
    } finally {
      setReenrolBusy(false);
    }
  };

  const handleVerifyReplaceDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setReenrolError(null);
    const parsed = enrolVerifyCodeSchema.safeParse({ code: reenrolCode });
    if (!parsed.success) {
      setReenrolError(
        parsed.error.issues[0]?.message ?? "Enter a valid 6-digit code.",
      );
      return;
    }

    setReenrolBusy(true);
    try {
      const res = await verifyMfaReenrol(parsed.data.code);
      setReenrolData(null);
      setReenrolCode("");
      if (res.recoveryCodes?.length) {
        setFreshRecoveryCodes(res.recoveryCodes);
      }
      setBannerSuccess("Authenticator device replaced successfully.");
    } catch (err: unknown) {
      setReenrolError(
        err instanceof ApiError ? err.message : "Verification code rejected.",
      );
    } finally {
      setReenrolBusy(false);
    }
  };

  const handleRegenerateCodes = async () => {
    setPageError(null);
    setBannerSuccess(null);
    setRegenBusy(true);
    try {
      const res = await regenerateRecoveryCodes();
      setFreshRecoveryCodes(res.recoveryCodes ?? []);
      setMeData((prev) =>
        prev
          ? {
              ...prev,
              security: {
                ...prev.security,
                recoveryCodesRemaining: res.recoveryCodes?.length ?? 10,
              },
            }
          : prev,
      );
      setBannerSuccess(
        "New recovery codes generated. Save them now—they will not be shown again.",
      );
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError
          ? err.message
          : "Could not regenerate recovery codes.",
      );
    } finally {
      setRegenBusy(false);
    }
  };

  const handleRevokeSession = async (sessionRef: string) => {
    setPageError(null);
    try {
      await revokeAccountSession(sessionRef);
      setSessions((prev) => prev.filter((s) => s.sessionRef !== sessionRef));
      setBannerSuccess("Session revoked.");
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError ? err.message : "Failed to revoke session.",
      );
    }
  };

  const handleRevokeOthers = async () => {
    setPageError(null);
    try {
      const res = await revokeAllOtherSessions();
      setSessions((prev) => prev.filter((s) => s.current));
      setBannerSuccess(`Signed out ${res.revokedCount ?? 0} other session(s).`);
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError
          ? err.message
          : "Failed to sign out other devices.",
      );
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="rounded-md border border-border bg-card p-5 shadow-xs">
        <h1 className="text-xl font-bold tracking-tight text-foreground">
          My Account
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Manage your personal profile, authenticator device, recovery codes,
          and active sessions.
        </p>

        <div
          role="tablist"
          aria-label="Account sections"
          className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4"
        >
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
              >
                <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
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

      {bannerSuccess ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-md border border-success/40 bg-success/15 p-3 text-xs text-success"
        >
          {bannerSuccess}
        </div>
      ) : null}

      {loadingMe ? (
        <div aria-busy="true" className="space-y-4">
          <Skeleton className="h-64 w-full rounded-md" />
        </div>
      ) : null}

      {/* PROFILE TAB */}
      {!loadingMe && activeTab === "profile" && meData ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs lg:col-span-4">
            <h2 className="text-sm font-semibold text-foreground">
              Profile Photo
            </h2>
            <div className="flex items-center gap-4">
              <UserAvatar
                name={meData.user.fullName || meData.user.username}
                src={avatarPreview ?? meData.user.profileImageUrl ?? undefined}
                size="md"
                className="h-14 w-14 text-sm"
              />
              <div className="space-y-1 text-xs text-muted-foreground">
                <p className="font-medium text-foreground">
                  {meData.user.fullName}
                </p>
                <p>PNG, JPEG, or WebP up to 1 MB</p>
              </div>
            </div>

            {avatarError ? (
              <p role="alert" className="text-xs text-destructive">
                {avatarError}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
                <Camera aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{uploadingAvatar ? "Uploading..." : "Upload photo"}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploadingAvatar}
                  onChange={(e) => void handleAvatarSelected(e)}
                  className="sr-only"
                />
              </label>

              {meData.user.profileImageUrl || avatarPreview ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingAvatar}
                  onClick={() => void handleRemoveAvatar()}
                  className="rounded-md text-xs text-destructive"
                >
                  <Trash2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                  Remove
                </Button>
              ) : null}
            </div>
          </section>

          <form
            onSubmit={handleProfileSave}
            className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs lg:col-span-8"
          >
            <h2 className="text-sm font-semibold text-foreground">
              Account Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  Username (read-only)
                </Label>
                <Input
                  readOnly
                  value={meData.user.username}
                  className="rounded-md bg-muted font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  Staff ID (read-only)
                </Label>
                <Input
                  readOnly
                  value={meData.user.staffId ?? "—"}
                  className="rounded-md bg-muted font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  Rank (read-only)
                </Label>
                <Input
                  readOnly
                  value={meData.user.rank ?? "—"}
                  className="rounded-md bg-muted text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="acct-fullname">Full name</Label>
                <Input
                  id="acct-fullname"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={savingProfile}
                  className="rounded-md"
                  required
                />
                {profileErrors.fullName ? (
                  <p role="alert" className="text-xs text-destructive">
                    {profileErrors.fullName}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="acct-phone">Phone number</Label>
                <Input
                  id="acct-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={savingProfile}
                  className="rounded-md"
                />
                {profileErrors.phone ? (
                  <p role="alert" className="text-xs text-destructive">
                    {profileErrors.phone}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="acct-email">Email address</Label>
              <Input
                id="acct-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={savingProfile}
                className="rounded-md"
              />
              <p className="text-[11px] text-muted-foreground">
                Changing your email address requires identity re-authentication.
              </p>
              {profileErrors.email ? (
                <p role="alert" className="text-xs text-destructive">
                  {profileErrors.email}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end border-t border-border pt-4">
              <Button
                type="submit"
                disabled={savingProfile}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {savingProfile ? "Saving..." : "Save changes"}
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {/* SECURITY TAB */}
      {!loadingMe && activeTab === "security" && meData ? (
        <div className="space-y-6">
          <form
            onSubmit={handlePasswordSubmit}
            className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs"
          >
            <h2 className="text-sm font-semibold text-foreground">
              Change Password
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="sec-cur-pwd">Current password</Label>
                <Input
                  id="sec-cur-pwd"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={savingPwd}
                  className="rounded-md"
                  required
                />
                {pwdErrors.currentPassword ? (
                  <p role="alert" className="text-xs text-destructive">
                    {pwdErrors.currentPassword}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sec-new-pwd">New password</Label>
                <Input
                  id="sec-new-pwd"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={savingPwd}
                  className="rounded-md"
                  required
                />
                {pwdErrors.newPassword ? (
                  <p role="alert" className="text-xs text-destructive">
                    {pwdErrors.newPassword}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sec-conf-pwd">Confirm new password</Label>
                <Input
                  id="sec-conf-pwd"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={savingPwd}
                  className="rounded-md"
                  required
                />
                {pwdErrors.confirmPassword ? (
                  <p role="alert" className="text-xs text-destructive">
                    {pwdErrors.confirmPassword}
                  </p>
                ) : null}
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={savingPwd}
                className="rounded-md bg-primary text-primary-foreground"
              >
                {savingPwd ? "Updating..." : "Update password"}
              </Button>
            </div>
          </form>

          {/* Authenticator & Recovery Codes (No Disable MFA for privileged roles) */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Authenticator App
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Required for all administrative accounts.
                  </p>
                </div>
                <StatusPill
                  label={
                    meData.security.mfaEnabled ? "Enabled" : "Not enrolled"
                  }
                  tone={meData.security.mfaEnabled ? "success" : "warning"}
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={reenrolBusy}
                onClick={() => void handleStartReplaceDevice()}
                className="rounded-md text-xs"
              >
                <RefreshCw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                Replace device
              </Button>

              {reenrolError ? (
                <p role="alert" className="text-xs text-destructive">
                  {reenrolError}
                </p>
              ) : null}

              {reenrolData ? (
                <div className="space-y-3 rounded-md border border-border bg-background p-4">
                  <div className="flex justify-center rounded-md border border-border bg-white p-3">
                    <QRCodeSVG
                      value={reenrolData.otpauthUri}
                      size={160}
                      level="M"
                      marginSize={4}
                      bgColor="#FFFFFF"
                      fgColor="#09090B"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      readOnly
                      value={reenrolData.manualKey}
                      className="rounded-md bg-muted font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          reenrolData.manualKey,
                        );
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

                  <form
                    onSubmit={handleVerifyReplaceDevice}
                    className="flex items-center gap-2"
                  >
                    <Input
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      value={reenrolCode}
                      onChange={(e) =>
                        setReenrolCode(e.target.value.replace(/\D/g, ""))
                      }
                      className="rounded-md font-mono"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={reenrolBusy}
                      className="rounded-md"
                    >
                      Verify
                    </Button>
                  </form>
                </div>
              ) : null}
            </section>

            <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Recovery Codes
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {meData.security.recoveryCodesRemaining} unused code(s)
                    remaining.
                  </p>
                </div>
                <KeyRound
                  aria-hidden="true"
                  className="h-4 w-4 text-muted-foreground"
                />
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={regenBusy}
                onClick={() => void handleRegenerateCodes()}
                className="rounded-md text-xs"
              >
                {regenBusy ? "Generating..." : "Regenerate recovery codes"}
              </Button>

              {freshRecoveryCodes.length > 0 ? (
                <div className="grid grid-cols-2 gap-1.5 rounded-md border border-border bg-muted/40 p-3 font-mono text-xs">
                  {freshRecoveryCodes.map((c) => (
                    <div
                      key={c}
                      className="rounded-md border border-border bg-card px-2 py-1 text-center"
                    >
                      {c}
                    </div>
                  ))}
                </div>
              ) : null}
            </section>
          </div>
        </div>
      ) : null}

      {/* SIGNATURE TAB */}
      {!loadingMe && activeTab === "signature" && !isPrivilegedAdmin ? (
        <div className="rounded-md border border-border bg-card p-5 shadow-xs">
          <SignatureSettingsCard />
        </div>
      ) : null}

      {/* SESSIONS TAB */}
      {!loadingMe && activeTab === "sessions" ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Active Sessions
              </h2>
              <p className="text-xs text-muted-foreground">
                Devices currently signed into your account.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleRevokeOthers()}
              className="rounded-md text-xs text-destructive"
            >
              Sign out all other devices
            </Button>
          </div>

          {loadingSessions ? (
            <Skeleton className="h-40 w-full rounded-md" />
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {sessions.map((s) => (
                <div
                  key={s.sessionRef}
                  className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {s.device}
                      </span>
                      {s.current ? (
                        <StatusPill label="This device" tone="success" />
                      ) : null}
                    </div>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      IP: {s.ipAddress} &bull; Last active: {s.lastActiveAt}
                    </p>
                  </div>

                  {!s.current ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void handleRevokeSession(s.sessionRef)}
                      className="h-7 rounded-md px-2.5 text-xs text-destructive"
                    >
                      Revoke
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* ACTIVITY TAB */}
      {!loadingMe && activeTab === "activity" ? (
        <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-foreground">
            Recent Security Activity
          </h2>
          {loadingActivity ? (
            <Skeleton className="h-40 w-full rounded-md" />
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {activities.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 p-3.5 text-xs"
                >
                  <div>
                    <div className="font-semibold text-foreground">
                      {ev.action}
                    </div>
                    {ev.description ? (
                      <div className="text-muted-foreground">
                        {ev.description}
                      </div>
                    ) : null}
                  </div>
                  <div className="text-right font-mono text-[11px] text-muted-foreground">
                    <div>{ev.createdAt}</div>
                    {ev.ipAddress ? <div>{ev.ipAddress}</div> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
