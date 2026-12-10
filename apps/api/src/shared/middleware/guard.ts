/**
 * @file Session state and role guard middleware.
 */
import type { NextFunction, Request, Response } from "express";
import { ErrorCode, HttpError } from "../errors/http.errors";
import type { SessionStep } from "../services/session.store.service";

/** Canonical completion order for first-login / setup steps. */
export const STEP_ORDER: readonly SessionStep[] = [
  "VERIFY_MFA",
  "CHANGE_PASSWORD",
  "ENROL_MFA",
] as const;

/**
 * Returns the earliest pending step in canonical order (`VERIFY_MFA` ->
 * `CHANGE_PASSWORD` -> `ENROL_MFA`), or `null` if none remain.
 *
 * @param {readonly SessionStep[] | undefined} pendingSteps
 * @returns {SessionStep | null}
 */
export function getNextPendingStep(
  pendingSteps: readonly SessionStep[] | undefined,
): SessionStep | null {
  if (!pendingSteps || pendingSteps.length === 0) return null;
  for (const step of STEP_ORDER) {
    if (pendingSteps.includes(step)) return step;
  }
  return pendingSteps[0] ?? null;
}

/**
 * Rejects requests with no authenticated user, and requests whose session is
 * still limited (setup steps pending). Run after `authenticate`.
 *
 * @param {Request} req
 * @param {Response} _res
 * @param {NextFunction} next
 * @returns {void}
 */
export function requireFullSession(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    return next(HttpError.unauthorized());
  }

  const steps = req.pendingSteps ?? req.user.pendingSteps ?? [];
  if (steps.length > 0) {
    return next(
      new HttpError(403, "Complete account setup before continuing.", {
        code: ErrorCode.FORBIDDEN,
        details: { pendingSteps: steps, nextStep: getNextPendingStep(steps) },
      }),
    );
  }

  next();
}

/**
 * Allows a request from a full session OR from a limited session ONLY when
 * `requiredStep` is the very next pending step in order (`VERIFY_MFA` ->
 * `CHANGE_PASSWORD` -> `ENROL_MFA`).
 *
 * @param {SessionStep} requiredStep Step unlocked by this endpoint.
 * @returns {import("express").RequestHandler}
 */
export function allowPendingStep(requiredStep: SessionStep) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(HttpError.unauthorized());
    }

    const steps = req.pendingSteps ?? req.user.pendingSteps ?? [];
    if (steps.length === 0) {
      return next();
    }

    const nextStep = getNextPendingStep(steps);
    if (nextStep !== requiredStep) {
      return next(
        new HttpError(403, `Complete ${nextStep} before ${requiredStep}.`, {
          code: ErrorCode.FORBIDDEN,
          details: { pendingSteps: steps, nextStep, requiredStep },
        }),
      );
    }

    next();
  };
}

/**
 * Allows the request only if the user holds at least one of the given role codes.
 * Run after `authenticate`, which refreshes `req.user.roles` from the database.
 *
 * @param {...string[]} allowedRoles
 * @returns {import("express").RequestHandler}
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(HttpError.unauthorized());
    }

    const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));
    if (!hasRole) {
      return next(
        HttpError.forbidden("You do not have access to this resource."),
      );
    }

    next();
  };
}
