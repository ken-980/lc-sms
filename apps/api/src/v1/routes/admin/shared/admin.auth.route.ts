/**
 * @file Admin authentication routes (`/api/v1/admin/auth/*`).
 *
 * Assumes these run BEFORE this router (mounted in the v1 router):
 *   requestId → helmet/CORS → body parsers → cookies → verifyCsrfToken → loadSession
 * so `req.user` is already filled when a valid session cookie exists. These
 * routes allow limited (setup-only) sessions, so they are mounted BEFORE the
 * `requireFullSession` guard that protects the rest of the API.
 */
import { Router } from "express";

import { auditContext } from "../../../../shared/audit/audit.context";
import { AuditModule } from "../../../../shared/audit/audit.types";
import { loginRateLimiter } from "../../../../shared/http/rate.limt";
import { adminAuthController } from "../controllers/admin.auth.controller";

const superAndSysAdminAuthRoute = Router();

/**
 * POST /login
 * Labelling first, so even a rate-limited or invalid request is audited with the
 * right module and action. The limiter runs before the controller does any work.
 */
superAndSysAdminAuthRoute.post(
  "/login",
  auditContext({
    module: AuditModule.AUTH,
    action: "auth.admin.login",
    recordType: "User",
  }),
  loginRateLimiter,
  adminAuthController.login,
);

/**
 * POST /logout
 * No "require authentication" guard: logout must always work, even with an
 * expired or missing session. It is still a POST, so CSRF protection applies.
 */
superAndSysAdminAuthRoute.post(
  "/logout",
  auditContext({
    module: AuditModule.AUTH,
    action: "auth.logout",
    recordType: "Session",
  }),
  adminAuthController.logout,
);

/**
 * GET /session
 * Returns the current user (or `user: null`). Deliberately not guarded, so the
 * frontend can check on page load without producing 401 failures.
 */
superAndSysAdminAuthRoute.get("/session", adminAuthController.getSession);

export default superAndSysAdminAuthRoute;
