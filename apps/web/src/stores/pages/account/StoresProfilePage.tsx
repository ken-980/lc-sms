/**
 * @file StoresProfilePage.tsx
 * @description Deep-linkable `/storekeeper/profile` page with Profile, Security, Signature, Sessions, and Activity tabs.
 */
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Camera,
  Check,
  Copy,
  KeyRound,
  MonitorSmartphone,
  PenTool,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User,
  Warehouse,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useSearchParams } from "react-router";
import { ApiError, extractFieldErrors } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  changeDepartmentAccountPassword,
  deleteDepartmentAvatar,
  fetchDepartmentAccountMe,
  fetchDepartmentSecurityActivity,
  fetchDepartmentSessions,
  getAccountAvatarUrl,
  regenerateDepartmentRecoveryCodes,
  revokeAllOtherDepartmentSessions,
  revokeDepartmentSession,
  startDepartmentMfaReenrol,
  updateDepartmentProfile,
  uploadDepartmentAvatar,
  verifyDepartmentMfaReenrol,
  type DepartmentAccountMe,
  type DepartmentSecurityActivity,
  type DepartmentSessionItem,
} from "@/departments/api/department.account.api";
import {
  departmentChangePasswordSchema,
  departmentMfaCodeSchema,
} from "@/departments/schema/setup.schemas";
import { AuthenticatedImage } from "@/admin/components/media/AuthenticatedImage";
import { SignatureSettingsCard } from "@/components/SignatureSettingsCard";

type ProfileTab =
  | "profile"
  | "security"
  | "signature"
  | "sessions"
  | "activity";

const TABS: { id: ProfileTab; label: string; icon: typeof User }[] = [
  { id: "profile", label: "Profile", icon: User },
  { id: "security", label: "Security", icon: ShieldCheck },
  { id: "signature", label: "Signature", icon: PenTool },
  { id: "sessions", label: "Sessions", icon: MonitorSmartphone },
  { id: "activity", label: "Activity", icon: Activity },
];

const ALLOWED_AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_AVATAR_BYTES = 1024 * 1024; // 1 MB

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SK";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Renders the `/storekeeper/profile` workspace for Storekeepers and Senior Storekeepers.
 */
export function StoresProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get("tab") as ProfileTab | null;
  const activeTab: ProfileTab =
    rawTab && TABS.some((t) => t.id === rawTab) ? rawTab : "profile";

  const [meData, setMeData] = useState<DepartmentAccountMe | null>(null);
  const [loadingMe, setLoadingMe] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);
  const [avatarRevision, setAvatarRevision] = useState(0);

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

  // Password change state (secrets stay in component state only)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdErrors, setPwdErrors] = useState<Record<string, string>>({});
  const [savingPwd, setSavingPwd] = useState(false);

  // MFA device replacement state
  const [reenrolData, setReenrolData] = useState<{
    otpauthUri: string;
    manualKey: string;
  } | null>(null);
  const [reenrolCode, setReenrolCode] = useState("");
  const [reenrolError, setReenrolError] = useState<string | null>(null);
  const [reenrolBusy, setReenrolBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Recovery codes state (in memory only)
  const [freshRecoveryCodes, setFreshRecoveryCodes] = useState<string[]>([]);
  const [regenBusy, setRegenBusy] = useState(false);

  // Sessions & security activity state
  const [sessions, setSessions] = useState<DepartmentSessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [activities, setActivities] = useState<DepartmentSecurityActivity[]>(
    [],
  );
  const [loadingActivity, setLoadingActivity] = useState(false);

  const loadAccount = useCallback(async () => {
    setLoadingMe(true);
    setPageError(null);
    try {
      const data = await fetchDepartmentAccountMe();
      setMeData(data);
      setFullName(data.user.fullName);
      setPhone(data.user.phone ?? "");
      setEmail(data.user.email);
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError
          ? err.message
          : "Failed to load your storekeeper account details.",
      );
    } finally {
      setLoadingMe(false);
    }
  }, []);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const list = await fetchDepartmentSessions();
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
      const list = await fetchDepartmentSecurityActivity();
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

  const setTab = (tab: ProfileTab) => {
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
      const updated = await updateDepartmentProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: email.trim(),
      });
      setMeData((prev) =>
        prev ? { ...prev, user: { ...prev.user, ...updated } } : prev,
      );
      setBannerSuccess("Profile details updated.");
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
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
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
      const res = await uploadDepartmentAvatar(file);
      setMeData((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                profileImageUrl:
                  res.profileImageUrl ?? getAccountAvatarUrl(prev.user.id),
              },
            }
          : prev,
      );
      setAvatarPreview(null);
      setAvatarRevision((r) => r + 1);
      setBannerSuccess("Profile photo updated.");
    } catch (err: unknown) {
      setAvatarPreview(null);
      if (err instanceof ApiError) {
        if (err.status === 413 || err.code === "PAYLOAD_TOO_LARGE") {
          setAvatarError("Profile photo exceeds the 1 MB server limit.");
        } else if (
          err.status === 415 ||
          err.code === "UNSUPPORTED_MEDIA_TYPE"
        ) {
          setAvatarError(
            "Unsupported image format. Upload a PNG, JPEG, or WebP file.",
          );
        } else {
          setAvatarError(err.message);
        }
      } else {
        setAvatarError("Failed to upload profile photo.");
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setBannerSuccess(null);
    setUploadingAvatar(true);
    try {
      await deleteDepartmentAvatar();
      setAvatarPreview(null);
      setMeData((prev) =>
        prev
          ? { ...prev, user: { ...prev.user, profileImageUrl: null } }
          : prev,
      );
      setBannerSuccess("Profile photo removed.");
    } catch (err: unknown) {
      setAvatarError(
        err instanceof ApiError
          ? err.message
          : "Failed to remove profile photo.",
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

    const parsed = departmentChangePasswordSchema.safeParse({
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
      await changeDepartmentAccountPassword(parsed.data);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setBannerSuccess(
        "Password updated successfully. Other active sessions have been signed out.",
      );
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setPwdErrors(extractFieldErrors(err));
        setPageError(err.message);
      } else {
        setPageError("Failed to update password.");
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
      const res = await startDepartmentMfaReenrol();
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
    const parsed = departmentMfaCodeSchema.safeParse({ code: reenrolCode });
    if (!parsed.success) {
      setReenrolError(
        parsed.error.issues[0]?.message ?? "Enter a valid 6-digit code.",
      );
      return;
    }

    setReenrolBusy(true);
    try {
      const res = await verifyDepartmentMfaReenrol(parsed.data.code);
      setReenrolData(null);
      setReenrolCode("");
      if (res.recoveryCodes?.length) {
        setFreshRecoveryCodes(res.recoveryCodes);
      }
      setBannerSuccess("Authenticator device updated successfully.");
    } catch (err: unknown) {
      setReenrolError(
        err instanceof ApiError
          ? err.message
          : "Verification code was rejected.",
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
      const res = await regenerateDepartmentRecoveryCodes();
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
        "New recovery codes generated. Save them now—they will disappear when you leave or refresh.",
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
      await revokeDepartmentSession(sessionRef);
      setSessions((prev) => prev.filter((s) => s.sessionRef !== sessionRef));
      setBannerSuccess("Session signed out.");
    } catch (err: unknown) {
      setPageError(
        err instanceof ApiError ? err.message : "Failed to revoke session.",
      );
    }
  };

  const handleRevokeOthers = async () => {
    setPageError(null);
    try {
      const res = await revokeAllOtherDepartmentSessions();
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
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Storekeeper Profile &amp; Security
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Manage your profile details, Store Issue Voucher signature,
              authenticator device, and active sessions.
            </p>
          </div>

          {meData?.user.stationName ? (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
              <Warehouse
                aria-hidden="true"
                className="h-3.5 w-3.5 text-primary"
              />
              {meData.user.stationName}
            </span>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="Storekeeper profile sections"
          className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4"
        >
          {TABS.map((tab) => {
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
        <div aria-busy="true">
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
              <AuthenticatedImage
                src={
                  avatarPreview ??
                  (meData.user.profileImageUrl && meData.user.id
                    ? getAccountAvatarUrl(meData.user.id)
                    : null)
                }
                revisionKey={avatarRevision}
                alt={meData.user.fullName || meData.user.username}
                className="h-14 w-14 rounded-full border border-border object-cover"
                fallback={
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-border bg-primary/10 text-sm font-semibold text-primary">
                    {getInitials(meData.user.fullName || meData.user.username)}
                  </div>
                }
              />

              <div className="min-w-0 space-y-1 text-xs text-muted-foreground">
                <p className="truncate font-medium text-foreground">
                  {meData.user.fullName}
                </p>
                <p className="font-mono text-[11px]">
                  {meData.user.roles.join(", ") || "STORE_KEEPER"}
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
              Officer Details
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  Username
                </Label>
                <Input
                  readOnly
                  value={meData.user.username}
                  className="rounded-md bg-muted font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  Staff ID
                </Label>
                <Input
                  readOnly
                  value={meData.user.staffId ?? "—"}
                  className="rounded-md bg-muted font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Rank</Label>
                <Input
                  readOnly
                  value={meData.user.rank ?? "—"}
                  className="rounded-md bg-muted text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">
                  Assigned Station
                </Label>
                <Input
                  readOnly
                  value={meData.user.stationName ?? "—"}
                  className="rounded-md bg-muted text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Role</Label>
                <Input
                  readOnly
                  value={meData.user.roles.join(", ") || "—"}
                  className="rounded-md bg-muted font-mono text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="stores-prof-fullname">Full name</Label>
                <Input
                  id="stores-prof-fullname"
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
                <Label htmlFor="stores-prof-phone">Phone number</Label>
                <Input
                  id="stores-prof-phone"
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
              <Label htmlFor="stores-prof-email">Email address</Label>
              <Input
                id="stores-prof-email"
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
                <Label htmlFor="stores-sec-cur-pwd">Current password</Label>
                <Input
                  id="stores-sec-cur-pwd"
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
                <Label htmlFor="stores-sec-new-pwd">New password</Label>
                <Input
                  id="stores-sec-new-pwd"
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
                <Label htmlFor="stores-sec-conf-pwd">
                  Confirm new password
                </Label>
                <Input
                  id="stores-sec-conf-pwd"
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

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <section className="space-y-4 rounded-md border border-border bg-card p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Authenticator App
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Used to verify sign-ins and authorize Store Issue Vouchers.
                  </p>
                </div>
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 text-xs font-medium",
                    meData.security.mfaEnabled
                      ? "bg-success/15 text-success"
                      : "bg-warning/20 text-warning-foreground dark:text-warning",
                  )}
                >
                  {meData.security.mfaEnabled ? "Enabled" : "Not enrolled"}
                </span>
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
      {!loadingMe && activeTab === "signature" ? (
        <SignatureSettingsCard />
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
                Devices currently signed into your storekeeper account.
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
          ) : sessions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No active sessions found.
            </p>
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
                        <span className="rounded-md bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success">
                          This device
                        </span>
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
          ) : activities.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No recent security events recorded.
            </p>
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
