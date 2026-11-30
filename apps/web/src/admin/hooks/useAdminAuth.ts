import type { SessionUser } from "@/admin/types/auth";

/**
 * Current authentication state for the administrative mini-app.
 */
export type AdminAuthState = {
  /** Whether an authenticated session exists. */
  isAuthenticated: boolean;
  /** The authenticated administrative user, or `null` when unauthenticated. */
  user: SessionUser | null;
};

/**
 * Returns the current authentication state for admin routes.
 *
 * Replace the mock implementation with real session state after the admin
 * login and session endpoints are connected. This hook is for client-side
 * navigation only; the API remains responsible for authorization.
 *
 * @returns The current admin authentication state.
 */
export function useAdminAuth(): AdminAuthState {
  // Temporary mock: no administrative user is signed in yet.
  return {
    isAuthenticated: false,
    user: null,
  };
}
