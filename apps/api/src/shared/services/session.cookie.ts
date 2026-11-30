import type { Request } from "express";

export const SESSION_COOKIE_NAME = "session-token";

/** Reads the raw session token from the request cookies. */
export function readSessionToken(req: Request): string | null {
  const value = req.cookies?.[SESSION_COOKIE_NAME];
  return typeof value === "string" && value.length > 0 ? value : null;
}
