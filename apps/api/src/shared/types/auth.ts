/**
 * @file Authentication and department context types shared across middleware and services.
 */
import type { SessionStep } from "../services/session.store.service";

/**
 * Minimal authenticated principal attached to an Express request.
 * `sessionId` holds the public `sessionRef` for audit/log correlation; the raw
 * secret session token lives on `request.sessionToken` for Redis operations.
 */
export type AuthenticatedUser = {
  /** Stable database identifier for the authenticated user. */
  id: string;

  /** Username used for authentication and audit references. */
  username: string;

  /** Public session reference (`sessionRef`), never the secret cookie token. */
  sessionId: string;

  fullName: string;

  email: string;

  profileImageUrl: string | null;

  /** Role codes assigned to the user. */
  roles: string[];

  /** Pending first-login / MFA setup steps on the current session. */
  pendingSteps?: SessionStep[];
};

/**
 * Department context that may be resolved for a user when required.
 */
export type UserDepartmentContext = {
  departmentId: string;
  departmentName: string;
  isDepartmentHead: boolean;
};

/**
 * Context supplied to a request that operates on a specific department.
 */
export type DepartmentRequestContext = {
  /** Department explicitly targeted by the request. */
  departmentId: string;

  /** Authenticated user performing the request. */
  user: AuthenticatedUser;

  /** Department membership or leadership context, when applicable. */
  membership: UserDepartmentContext | null;
};
