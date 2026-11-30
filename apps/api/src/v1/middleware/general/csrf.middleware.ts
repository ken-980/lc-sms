/**
 * @file CSRF protection using the signed double-submit cookie pattern.
 *
 * Flow: the client calls `GET /api/v1/csrf`, receives a signed token in the
 * response body and in the `csrf-token` cookie, then sends the token back in the
 * `X-CSRF-Token` header on every state-changing request. The server accepts a
 * request only if the header equals the cookie AND the token carries a valid
 * signature, which proves the server issued it.
 */
import type { NextFunction, Request, Response } from "express";
import crypto from "node:crypto";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import { sendOk } from "../../../shared/http/respond";

const COOKIE_NAME = "csrf-token";
const HEADER_NAME = "x-csrf-token";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const COOKIE_MAX_AGE_MS = 12 * 60 * 60 * 1000; // 12 hours

/** Server-side signing secret. The app refuses to start without it. */
const CSRF_SECRET = process.env.CSRF_SECRET;
if (!CSRF_SECRET || CSRF_SECRET.length < 32) {
  throw new Error(
    "CSRF_SECRET must be set to a random string of at least 32 characters.",
  );
}

/**
 * Computes the HMAC-SHA256 signature of a value.
 * @param {string} value Value to sign.
 * @returns {string} Hex-encoded signature.
 */
function sign(value: string): string {
  return crypto
    .createHmac("sha256", CSRF_SECRET as string)
    .update(value)
    .digest("hex");
}

/**
 * Compares two strings in constant time.
 * @param {string} a
 * @param {string} b
 * @returns {boolean} True when both strings are identical.
 */
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Creates a new signed token in the form `<random>.<signature>`.
 * @returns {string}
 */
function createToken(): string {
  const random = crypto.randomBytes(32).toString("hex");
  return `${random}.${sign(random)}`;
}

/**
 * Checks that a token has the expected format and a valid signature.
 * @param {string} token
 * @returns {boolean}
 */
function isValidToken(token: string): boolean {
  const [random, signature, ...rest] = token.split(".");
  if (!random || !signature || rest.length > 0) return false;
  return safeEqual(signature, sign(random));
}

/**
 * Issues a CSRF token. Reuses the existing cookie token when it is valid,
 * otherwise creates and sets a new one.
 *
 * Responds with `{ data: { csrfToken } }`. The frontend should keep the token
 * from the response body (not read the cookie), so it also works when the API
 * and the app are on different domains.
 *
 * @param {Request} req
 * @param {Response} res
 * @returns {void}
 *
 * @example
 * GET /api/v1/csrf  →  { "data": { "csrfToken": "…" } }
 */
export function getCsrfToken(req: Request, res: Response): void {
  const existing = req.cookies?.[COOKIE_NAME];
  const token =
    typeof existing === "string" && isValidToken(existing)
      ? existing
      : createToken();

  if (token !== existing) {
    res.cookie(COOKIE_NAME, token, {
      httpOnly: false, // value is also returned in the body; JS may read it
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE_MS,
    });
  }

  res.setHeader("Cache-Control", "no-store");
  sendOk(res, { csrfToken: token });
}

/**
 * Rejects state-changing requests (anything except GET, HEAD, OPTIONS) whose
 * `X-CSRF-Token` header does not match a validly signed `csrf-token` cookie.
 *
 * GET, HEAD and OPTIONS requests must never change data, or this check is bypassed.
 *
 * @param {Request} req
 * @param {Response} _res
 * @param {NextFunction} next
 * @returns {void}
 * @throws {HttpError} 403 `CSRF_INVALID` (passed to `next`, handled by the global error handler).
 */
export function verifyCsrfToken(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (SAFE_METHODS.has(req.method)) return next();

  const cookieToken = req.cookies?.[COOKIE_NAME];
  const headerToken = req.get(HEADER_NAME);

  const valid =
    typeof cookieToken === "string" &&
    typeof headerToken === "string" &&
    safeEqual(cookieToken, headerToken) &&
    isValidToken(headerToken);

  if (!valid) {
    return next(
      HttpError.forbidden(
        "Invalid or missing CSRF token.",
        ErrorCode.CSRF_INVALID,
      ),
    );
  }

  next();
}
