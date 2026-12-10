/**
 * @file Express request extensions for request IDs, audit metadata, and session state.
 */
import type { AuditRouteContext } from "../../shared/audit/audit.types";
import type { SessionStep } from "../../shared/services/session.store.service";
import type { AuthenticatedUser } from "../../shared/types/auth";

declare global {
  namespace Express {
    interface Request {
      /** Set by the `requestId()` middleware. */
      requestId?: string;
      /** Set by the `auditContext()` route middleware. */
      auditContext?: AuditRouteContext;
      /** Authenticated user principal (when a valid session is present). */
      user?: AuthenticatedUser;
      /** Secret session token from the cookie (for Redis session operations). */
      sessionToken?: string;
      /** Public session reference (`sessionRef`) for audit correlation. */
      sessionRef?: string;
      /** Pending setup steps on the current Redis session. */
      pendingSteps?: SessionStep[];
    }
  }
}

export {};
