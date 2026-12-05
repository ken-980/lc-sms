/**
 * Minimal authenticated principal attached to an Express request.
 *
 * These fields represent verified session identity and role assignments.
 * They must be populated only by trusted authentication middleware.
 */
export type AuthenticatedUser = {
  /** Stable database identifier for the authenticated user. */
  id: string;

  /** Username used for authentication and audit references. */
  username: string;

  /** Active session identifier, used for revocation and audit correlation. */
  sessionId: string;

  fullName: string;

  email: string;

  profileImageUrl: string | null;

  /** Role codes assigned to the user. */
  roles: string[];
};

/**
 * Department context that may be resolved for a user when required.
 *
 * This is intentionally separate from `AuthenticatedUser` because department
 * membership is business context, not core authentication identity.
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
