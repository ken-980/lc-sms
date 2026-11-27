/**
 * Provides the shared Axios HTTP client and API error class used for
 * authentication requests.
 */
import { ApiError, apiRequest } from "@/lib/api";
import type { Portal } from "../portals";

/**
 * Represents an authenticated user's session information.
 */
export type SessionUser = {
  /** Unique identifier for the user. */
  id: string;
  /** Display name of the user. */
  fullName: string;
  /** Roles assigned to the user. */
  roles: string[];
};

/**
 * Credentials submitted when logging in.
 */
export type LoginInput = {
  /** User identifier, such as a username or email address. */
  identifier: string;
  /** Password associated with the identifier. */
  password: string;
  portal: Portal
};

/**
 * Authenticates a user with the supplied credentials.
 *
 * @param input - Login identifier and password.
 * @returns A promise that resolves to the authenticated session user.
 * @throws {ApiError} When authentication fails or the API request cannot be completed.
 */
export function login(input: LoginInput): Promise<{ user: SessionUser }> {
  return apiRequest<{ user: SessionUser }>({
    url: "/api/auth/login",
    method: "POST",
    data: input,
  });
}

/**
 * Retrieves the currently authenticated session user.
 *
 * @returns The session user when authenticated, or `null` for an unauthenticated
 * (401) session.
 * @throws {ApiError} When a non-401 API error occurs.
 */
export async function getSession(): Promise<SessionUser | null> {
  try {
    const data = await apiRequest<{ user: SessionUser }>({
      url: "/api/auth/me",
      method: "GET",
    });
    return data.user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/**
 * Ends the current authenticated session.
 *
 * @returns A promise that resolves after the server successfully logs out the user.
 * @throws {ApiError} When logout fails or the API request cannot be completed.
 */
export function logout(): Promise<void> {
  return apiRequest<void>({ url: "/api/auth/logout", method: "POST" });
}