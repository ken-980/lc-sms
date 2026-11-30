/**
 * @file Rate limiters. Rejections go through the global error handler, so they
 * use the standard error body (`code: TOO_MANY_REQUESTS`) and carry a requestId.
 *
 * Requires `app.set("trust proxy", n)` to match the deployment, otherwise every
 * client behind a proxy shares one IP and one limit.
 *
 * The default in-memory store resets on restart and is not shared between
 * server instances. Before running more than one instance, switch to a Redis
 * store (`rate-limit-redis`).
 */
import { rateLimit } from "express-rate-limit";
import { HttpError } from "../errors/http.errors";

/**
 * Limits login attempts per IP: 10 FAILED attempts per 15 minutes
 * (successful logins are not counted). This is a coarse first defence that also
 * slows guessing against usernames that don't exist. Per-account lockout is a
 * separate control inside the login service.
 *
 * @type {import("express").RequestHandler}
 */
export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7", // sends RateLimit and Retry-After headers
  legacyHeaders: false,
  handler: (_req, _res, next) => next(HttpError.tooManyRequests()),
});
