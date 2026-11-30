import { apiRequest } from "@/lib/api";
import type { SessionUser } from "@/admin/types/auth";

/**
 * Reads the current admin session from the API.
 * Assumes the endpoint responds with `{ data: { user: SessionUser | null, pendingSteps: string[] } }`.
 *
 * @returns The signed-in user, or `null` when there is no session.
 */
export async function getAdminSession(): Promise<SessionUser | null> {
  const data = await apiRequest<{
    data: {
      user: SessionUser | null;
      pendingSteps: string[];
    };
  }>({
    url: "/admin/auth/session",
    method: "GET",
    withCredentials: true,
  });

  return data.data.user;
}
