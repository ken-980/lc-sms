import { AuthenticatedUser } from "../../shared/types/auth";
import type { AuditRouteContext } from "../audit/audit.types";

declare global {
  namespace Express {
    interface Request {
      /** Set by the `requestId()` middleware. */
      requestId?: string;
      /** Set by the `auditContext()` route middleware. */
      auditContext?: AuditRouteContext;

      user: AuthenticatedUser;
      sessionId?: string;
      pendingSteps?: string[];
    }
  }
}

export {};
