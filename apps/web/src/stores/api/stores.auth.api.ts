import { apiRequest } from "@/lib/api";
import type { SessionUser } from "@/admin/types/auth";

interface SessionEnvelope {
  data: {
    user: SessionUser | null;
    pendingSteps: string[];
  };
}

/**
 * Reads the current storekeeper session from the API.
 * Update the URL if your backend uses a shared `/auth/session` endpoint.
 */
export async function getStorekeeperSession(): Promise<SessionUser | null> {
  try {
    const response = await apiRequest<SessionEnvelope>({
      url: "/stores/auth/session",
      method: "GET",
      withCredentials: true,
    });
    console.log(response.data.user);
    return response.data.user;
  } catch {
    return null;
  }
}

/**
 * Ends the active session on the backend.
 */
export async function logoutStorekeeper(): Promise<void> {
  await apiRequest({
    url: "/stores/auth/logout",
    method: "POST",
    withCredentials: true,
  });
}
