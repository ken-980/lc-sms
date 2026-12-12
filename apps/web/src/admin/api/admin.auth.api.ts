/**
 * @file admin.auth.api.ts
 * @description Session retrieval helper for the admin portal, preserving `pendingSteps`.
 */
import { apiRequest } from "@/lib/api";
import type { SessionUser } from "@/admin/types/auth";
import type { SetupStepCode } from "@/admin/types/setup.types";

export interface AdminSessionPayload {
  user: SessionUser;
  pendingSteps: SetupStepCode[];
}

interface RawSessionEnvelope {
  data?:
    | (SessionUser & {
        user?: SessionUser | null;
        pendingSteps?: SetupStepCode[];
        requiredSteps?: SetupStepCode[];
      })
    | null;
  user?: SessionUser | null;
  pendingSteps?: SetupStepCode[];
  requiredSteps?: SetupStepCode[];
}

/**
 * Reads the current admin session and pending setup steps from `/admin/auth/session`.
 * Supports both flat `{ data: { ...user, pendingSteps } }` and nested `{ data: { user, pendingSteps } }`.
 *
 * @returns Session user and pending steps, or `null` when unauthenticated.
 */
export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const response = await apiRequest<RawSessionEnvelope>({
    url: "/admin/auth/session",
    method: "GET",
    withCredentials: true,
  });

  const payload = response?.data ?? response;
  if (!payload || typeof payload !== "object") {
    return null;
  }

  const nestedUser = "user" in payload ? payload.user : undefined;
  const user: SessionUser | null =
    nestedUser !== undefined
      ? nestedUser
      : "id" in payload && payload.id
        ? (payload as unknown as SessionUser)
        : null;

  if (!user) {
    return null;
  }

  const pendingSteps =
    payload.pendingSteps ??
    payload.requiredSteps ??
    (user as unknown as { pendingSteps?: SetupStepCode[] }).pendingSteps ??
    [];

  return {
    user,
    pendingSteps,
  };
}
