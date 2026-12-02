import { randomUUID, createHash } from "node:crypto";
import type { Request, Response } from "express";

import { getRequestMeta, record, recordSafe } from "../audit/audit.service";
import { AuditModule, AuditResult } from "../audit/audit.types";
import { sendNoContent, sendOk } from "../http/respond";
import {
  LIMITED_SESSION_TTL_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSession,
  destroySession,
  sessionCookieOptions,
} from "../services/session.store.service";
import {
  staffAuthService,
  type StaffPortal,
} from "./../services/staff.auth.service";
import { staffLoginSchema } from "./staff.auth.schema";

function readSessionToken(req: Request): string | undefined {
  const value = req.cookies?.[SESSION_COOKIE_NAME];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function createStaffAuthController(portal: StaffPortal) {
  return {
    async login(req: Request, res: Response): Promise<void> {
      const input = staffLoginSchema.parse(req.body);
      const { user, requiredSteps } = await staffAuthService.login(
        req,
        input,
        portal,
      );

      const previousToken = readSessionToken(req);
      if (previousToken) await destroySession(previousToken);

      const limited = requiredSteps.length > 0;
      const ttlSeconds = limited
        ? LIMITED_SESSION_TTL_SECONDS
        : SESSION_TTL_SECONDS;

      const sessionId = randomUUID();
      const sessionRef = randomUUID();
      const now = new Date().toISOString();

      await createSession(
        sessionId,
        {
          userId: user.id,
          username: user.username,
          roles: user.roles,
          sessionRef,
          loginIpAddress: req.ip ?? null,
          userAgentHash: createHash("sha256")
            .update(req.get("user-agent") ?? "")
            .digest("hex"),
          createdAt: now,
          lastActiveAt: now,
          mfaVerified: false,
          pendingSteps: requiredSteps,
        },
        ttlSeconds,
      );

      try {
        await record({
          ...getRequestMeta(req),
          actorId: user.id,
          actorUsername: user.username,
          sessionId: sessionRef,
          action: "auth.session.create",
          module: AuditModule.AUTH,
          recordType: "Session",
          recordId: sessionRef,
          newValues: {
            limited,
            pendingSteps: requiredSteps,
            ttlSeconds,
            portal,
          },
          result: AuditResult.SUCCESS,
        });
      } catch (error) {
        await destroySession(sessionId);
        throw error;
      }

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...sessionCookieOptions(),
        maxAge: ttlSeconds * 1000,
      });

      sendOk(res, { user, requiredSteps });
    },

    async logout(req: Request, res: Response): Promise<void> {
      const token = readSessionToken(req);
      if (token) await destroySession(token);

      if (req.user) {
        await recordSafe({
          ...getRequestMeta(req),
          action: "auth.logout",
          module: AuditModule.AUTH,
          recordType: "Session",
          result: AuditResult.SUCCESS,
        });
      }

      res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions());
      sendNoContent(res);
    },

    async getSession(req: Request, res: Response): Promise<void> {
      if (!req.user) {
        sendOk(res, { user: null, pendingSteps: [] });
        return;
      }

      sendOk(res, {
        user: {
          id: req.user.id,
          username: req.user.username,
          roles: req.user.roles,
        },
        pendingSteps:
          (req.user as typeof req.user & { pendingSteps?: string[] })
            .pendingSteps ?? [],
      });
    },
  };
}

export const departmentAuthController = createStaffAuthController("department");
export const procurementAuthController =
  createStaffAuthController("procurement");
export const storeAuthController = createStaffAuthController("store");
