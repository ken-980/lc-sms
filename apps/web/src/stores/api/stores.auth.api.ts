/**
 * @file stores.auth.api.ts
 * @description API calls for Stores portal login, session inspection, first-login setup, and logout.
 */
import { apiRequest, unwrapData, API_V1_PREFIX } from "@/lib/api";
import type {
  StoresLoginResponse,
  StoresSessionResponse,
  StoresSessionUser,
  StoresSetupStep,
} from "../types/auth.types.stores";

const STORES_ROLE_ALIASES: Record<string, string> = {
  STORE_SENIOR: "SENIOR_STORE_KEEPER",
  SENIOR_STOREKEEPER: "SENIOR_STORE_KEEPER",
  STOREKEEPER: "STORE_KEEPER",
};

export function normalizeStoresRoles(rawRoles: unknown): string[] {
  if (!Array.isArray(rawRoles)) return [];
  const normalized = rawRoles
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        return typeof rec.code === "string"
          ? rec.code
          : typeof rec.name === "string"
            ? rec.name
            : "";
      }
      return "";
    })
    .map((code) => {
      const upper = code
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, "_");
      return STORES_ROLE_ALIASES[upper] ?? upper;
    })
    .filter(Boolean);

  return Array.from(new Set(normalized));
}

function getStoresAvatarUrl(userId: string): string {
  return `${API_V1_PREFIX}/account/avatar/${encodeURIComponent(userId)}`;
}

function normalizeSteps(raw: unknown): StoresSetupStep[] {
  if (!Array.isArray(raw)) return [];
  const valid: StoresSetupStep[] = [
    "CHANGE_PASSWORD",
    "ENROL_MFA",
    "VERIFY_MFA",
  ];
  return raw.filter((s): s is StoresSetupStep =>
    valid.includes(s as StoresSetupStep),
  );
}

function normalizeUser(raw: Record<string, unknown>): StoresSessionUser {
  const station =
    raw.station && typeof raw.station === "object"
      ? (raw.station as Record<string, unknown>)
      : null;

  const userId = String(raw.id ?? "");
  const explicitUrl =
    typeof raw.profileImageUrl === "string" && raw.profileImageUrl.trim()
      ? raw.profileImageUrl.trim()
      : typeof raw.avatarUrl === "string" && raw.avatarUrl.trim()
        ? raw.avatarUrl.trim()
        : null;

  const hasAvatar = raw.hasAvatar === true || Boolean(explicitUrl);

  return {
    id: userId,
    username: String(raw.username ?? ""),
    fullName: String(raw.fullName ?? raw.name ?? raw.username ?? ""),
    email: String(raw.email ?? ""),
    staffId: typeof raw.staffId === "string" ? raw.staffId : null,
    rank: typeof raw.rank === "string" ? raw.rank : null,
    stationId:
      typeof raw.stationId === "string"
        ? raw.stationId
        : typeof station?.id === "string"
          ? station.id
          : null,
    stationName:
      typeof raw.stationName === "string"
        ? raw.stationName
        : typeof station?.name === "string"
          ? station.name
          : null,
    profileImageUrl:
      explicitUrl ?? (hasAvatar && userId ? getStoresAvatarUrl(userId) : null),
    roles: normalizeStoresRoles(raw.roles ?? raw.roleCodes),
    mfaEnabled: Boolean(raw.mfaEnabled ?? raw.totpEnabled),
  };
}

/** Authenticates a Stores user via `POST /api/v1/stores/auth/login`. */
export async function loginStoresUser(payload: {
  identifier: string;
  password: string;
}): Promise<StoresLoginResponse> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: "/stores/auth/login",
    method: "POST",
    data: {
      identifier: payload.identifier.trim(),
      username: payload.identifier.trim(),
      password: payload.password,
    },
  });

  const userRec =
    raw.user && typeof raw.user === "object"
      ? (raw.user as Record<string, unknown>)
      : raw;

  const steps = normalizeSteps(raw.requiredSteps ?? raw.pendingSteps);

  return {
    user: normalizeUser(userRec),
    requiredSteps: steps,
    pendingSteps: steps,
  };
}

/** Fetches the active Stores session and pending onboarding steps via `GET /api/v1/stores/auth/session`. */
export async function fetchStoresSession(): Promise<StoresSessionResponse> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: "/stores/auth/session",
    method: "GET",
  });

  if (!raw || !raw.user || typeof raw.user !== "object") {
    return { user: null, pendingSteps: [], requiredSteps: [] };
  }

  const steps = normalizeSteps(raw.pendingSteps ?? raw.requiredSteps);

  return {
    user: normalizeUser(raw.user as Record<string, unknown>),
    pendingSteps: steps,
    requiredSteps: steps,
  };
}

/** Logs out the Storekeeper / Stores user via `POST /api/v1/stores/auth/logout`. */
export async function logoutStorekeeper(): Promise<void> {
  await apiRequest({
    url: "/stores/auth/logout",
    method: "POST",
  });
}

export const logoutStoresUser = logoutStorekeeper;

/** Step 1 (`CHANGE_PASSWORD`): Updates temporary password during first-login setup. */
export async function setupChangeStoresPassword(payload: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{ pendingSteps?: StoresSetupStep[] }> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: "/stores/auth/setup/change-password",
    method: "POST",
    data: payload,
  });

  const steps = normalizeSteps(raw?.pendingSteps ?? raw?.requiredSteps);
  return { pendingSteps: steps.length > 0 ? steps : undefined };
}

/** Step 2a (`ENROL_MFA`): Initializes TOTP enrollment and returns `otpauth://` URI + base32 secret. */
export async function setupStartStoresMfa(): Promise<{
  otpauthUri: string;
  manualKey: string;
}> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: "/stores/auth/setup/mfa/start",
    method: "POST",
  });

  return {
    otpauthUri: String(raw.otpauthUri ?? raw.qrUri ?? ""),
    manualKey: String(raw.manualKey ?? raw.secret ?? ""),
  };
}

/** Step 2b (`ENROL_MFA`): Confirms TOTP enrollment code and returns one-time recovery codes. */
export async function setupVerifyStoresMfaEnrollment(code: string): Promise<{
  recoveryCodes: string[];
  pendingSteps?: StoresSetupStep[];
}> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: "/stores/auth/setup/mfa/verify",
    method: "POST",
    data: { code: code.trim() },
  });

  const recoveryCodes = Array.isArray(raw?.recoveryCodes)
    ? raw.recoveryCodes.map(String)
    : [];
  const steps = normalizeSteps(raw?.pendingSteps ?? raw?.requiredSteps);

  return {
    recoveryCodes,
    pendingSteps: steps.length > 0 ? steps : undefined,
  };
}

/** Step 3 (`VERIFY_MFA`): Verifies a 6-digit TOTP or recovery code for session elevation. */
export async function setupVerifyStoresMfaChallenge(payload: {
  code?: string;
  recoveryCode?: string;
}): Promise<{ pendingSteps?: StoresSetupStep[] }> {
  const raw = await unwrapData<Record<string, unknown>>({
    url: "/stores/auth/setup/mfa/challenge",
    method: "POST",
    data: payload,
  });

  const steps = normalizeSteps(raw?.pendingSteps ?? raw?.requiredSteps);
  return { pendingSteps: steps.length > 0 ? steps : undefined };
}
