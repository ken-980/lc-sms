import { apiRequest } from "@/lib/api";
import type { StoresSessionUser } from "../types/auth.types.stores";

interface SessionEnvelope {
  data: {
    user: StoresSessionUser | null;
    pendingSteps: string[];
  };
}

/**
 * Reads the current storekeeper session from the API.
 */
export async function getStorekeeperSession(): Promise<StoresSessionUser | null> {
  try {
    const response = await apiRequest<SessionEnvelope>({
      url: "/stores/auth/session",
      method: "GET",
      withCredentials: true,
    });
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
