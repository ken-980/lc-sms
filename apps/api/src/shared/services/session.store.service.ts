/**
 * @file Redis-backed session store.
 *
 * Design notes:
 *  - The cookie holds a random SECRET token. Redis keys use its SHA-256 hash, so
 *    a Redis dump or key listing does not reveal usable session tokens.
 *  - Every session has an ABSOLUTE lifetime (TTL). Updates never extend it.
 *  - A per-user index lets us revoke every session of a user at once (password
 *    change, role change, deactivation).
 *  - `sessionRef` is a public identifier for audit rows and logs. The secret
 *    token itself must never be logged or stored in the database.
 */
import { createHash } from "node:crypto";
import type { CookieOptions } from "express";
import { getRedisClient } from "./redis.service";

/** Name of the session cookie. Import this everywhere; never hard-code it. */
export const SESSION_COOKIE_NAME = "session-token";

/** Redis key prefix for sessions. */
const SESSION_KEY_PREFIX = "sms:session:";

/** Redis key prefix for the per-user set of session key hashes. */
const USER_SESSIONS_PREFIX = "sms:user-sessions:";

/** Absolute lifetime of a full session: 8 hours. */
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

/** Absolute lifetime of a limited (setup-only) session: 15 minutes. */
export const LIMITED_SESSION_TTL_SECONDS = 15 * 60;

/** Steps that must be completed before a session becomes a full session. */
export type SessionStep = "VERIFY_MFA" | "CHANGE_PASSWORD" | "ENROL_MFA";

/**
 * Data stored in Redis for an active session.
 *
 * @typedef {object} RedisSession
 * @property {string} userId
 * @property {string} username
 * @property {string[]} roles Role codes at login time. Revoke sessions when roles change.
 * @property {string} sessionRef Public reference for audit rows. NOT the cookie token.
 * @property {string | null} loginIpAddress
 * @property {string | null} userAgentHash SHA-256 of the login user agent.
 * @property {string} createdAt ISO timestamp.
 * @property {string} lastActiveAt ISO timestamp. Use it for idle-timeout checks.
 * @property {boolean} mfaVerified True only after a TOTP code was verified.
 * @property {SessionStep[]} pendingSteps Outstanding steps. Empty means a full session.
 */
export type RedisSession = {
  userId: string;
  username: string;
  roles: string[];
  email: string;
  profileImageUrl: string | null;
  sessionRef: string;
  fullName: string;
  loginIpAddress: string | null;
  userAgentHash: string | null;
  createdAt: string;
  lastActiveAt: string;
  mfaVerified: boolean;
  pendingSteps: SessionStep[];
};

/** Fields that may change after a session is created. Everything else is fixed. */
export type SessionUpdates = Partial<
  Pick<RedisSession, "lastActiveAt" | "mfaVerified" | "pendingSteps">
>;

/**
 * Cookie attributes shared by setting and clearing the session cookie.
 * Add `maxAge` (milliseconds) when setting it.
 *
 * @returns {CookieOptions}
 */
export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
}

/**
 * @param {string} sessionId Secret session token.
 * @returns {string} Its SHA-256 hash (hex).
 */
function hashToken(sessionId: string): string {
  return createHash("sha256").update(sessionId).digest("hex");
}

/**
 * @param {string} tokenHash Hash of the session token.
 * @returns {string} The Redis key of the session.
 */
function sessionKeyFromHash(tokenHash: string): string {
  return `${SESSION_KEY_PREFIX}${tokenHash}`;
}

/**
 * @param {string} userId
 * @returns {string} The Redis key of the user's session index.
 */
function userIndexKey(userId: string): string {
  return `${USER_SESSIONS_PREFIX}${userId}`;
}

/**
 * Runtime check that parsed JSON has the shape of a session.
 *
 * @param {unknown} value
 * @returns {value is RedisSession}
 */
function isRedisSession(value: unknown): value is RedisSession {
  if (typeof value !== "object" || value === null) return false;
  const s = value as Partial<RedisSession>;
  return (
    typeof s.userId === "string" &&
    typeof s.username === "string" &&
    Array.isArray(s.roles) &&
    typeof s.sessionRef === "string" &&
    typeof s.lastActiveAt === "string" &&
    typeof s.mfaVerified === "boolean" &&
    Array.isArray(s.pendingSteps)
  );
}

/**
 * Creates a session in Redis and adds it to the user's session index.
 *
 * @param {string} sessionId Secret token issued to the client (random UUID).
 * @param {RedisSession} session Session data.
 * @param {number} [ttlSeconds=SESSION_TTL_SECONDS] Absolute lifetime.
 * @returns {Promise<RedisSession>} The stored session.
 */
export async function createSession(
  sessionId: string,
  session: RedisSession,
  ttlSeconds: number = SESSION_TTL_SECONDS,
): Promise<RedisSession> {
  const redis = await getRedisClient();
  const tokenHash = hashToken(sessionId);
  const indexKey = userIndexKey(session.userId);

  await redis
    .multi()
    .set(sessionKeyFromHash(tokenHash), JSON.stringify(session), {
      EX: ttlSeconds,
    })
    .sAdd(indexKey, tokenHash)
    .expire(indexKey, SESSION_TTL_SECONDS)
    .exec();

  return session;
}

/**
 * Reads an active session. A corrupted or outdated entry is deleted and treated
 * as "no session" instead of crashing the request.
 *
 * @param {string} sessionId Secret token from the cookie.
 * @returns {Promise<RedisSession | null>} The session, or null when missing or expired.
 */
export async function getSession(
  sessionId: string,
): Promise<RedisSession | null> {
  const redis = await getRedisClient();
  const key = sessionKeyFromHash(hashToken(sessionId));
  const raw = await redis.get(key);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (isRedisSession(parsed)) return parsed;
  } catch {
    // fall through: treat unreadable data as no session
  }

  await redis.del(key);
  return null;
}

/**
 * Updates mutable session fields WITHOUT extending the absolute lifetime and
 * WITHOUT recreating a session that was destroyed in the meantime (`XX` writes
 * only if the key still exists, `KEEPTTL` keeps the remaining lifetime;
 * requires Redis 6.0 or newer).
 *
 * Use it for `lastActiveAt` (throttle to about once a minute). For security
 * changes (MFA completed, password changed, roles changed) do NOT update in
 * place: create a new session with a new token and destroy the old one.
 *
 * @param {string} sessionId Secret token.
 * @param {SessionUpdates} updates Fields to change.
 * @returns {Promise<void>}
 */
export async function updateSession(
  sessionId: string,
  updates: SessionUpdates,
): Promise<void> {
  const existing = await getSession(sessionId);
  if (!existing) return;

  const redis = await getRedisClient();
  await redis.set(
    sessionKeyFromHash(hashToken(sessionId)),
    JSON.stringify({ ...existing, ...updates }),
    { XX: true, KEEPTTL: true },
  );
}

/**
 * Destroys one session immediately. Call it after logout, IP-change rejection,
 * password change, role change or suspected compromise.
 *
 * @param {string} sessionId Secret token.
 * @returns {Promise<void>}
 */
export async function destroySession(sessionId: string): Promise<void> {
  const redis = await getRedisClient();
  const tokenHash = hashToken(sessionId);
  const existing = await getSession(sessionId);

  const pipeline = redis.multi().del(sessionKeyFromHash(tokenHash));
  if (existing) pipeline.sRem(userIndexKey(existing.userId), tokenHash);
  await pipeline.exec();
}

/**
 * Destroys every session of a user (immediate deactivation, role change,
 * password reset, account lock).
 *
 * @param {string} userId
 * @param {string} [exceptSessionId] Secret token of a session to keep, e.g. the
 * one that just changed the password.
 * @returns {Promise<number>} How many session keys were targeted.
 */
export async function destroyUserSessions(
  userId: string,
  exceptSessionId?: string,
): Promise<number> {
  const redis = await getRedisClient();
  const indexKey = userIndexKey(userId);
  const keepHash = exceptSessionId ? hashToken(exceptSessionId) : undefined;

  const hashes = (await redis.sMembers(indexKey)).filter((h) => h !== keepHash);
  if (hashes.length > 0) {
    await redis
      .multi()
      .del(hashes.map(sessionKeyFromHash))
      .sRem(indexKey, hashes)
      .exec();
  }
  return hashes.length;
}

/**
 * Updates the `lastReauthAt` timestamp for an active session stored in Redis.
 *
 * @param {string} sessionRef The session reference token/ID.
 * @param {Date} [timestamp=new Date()] The new re-authentication timestamp.
 * @returns {Promise<void>}
 */
export async function updateSessionLastReauth(
  sessionRef: string,
  timestamp: Date = new Date(),
): Promise<void> {
  // 1. Get the Redis client instance (awaiting if getRedisClient is async)
  const redis = await getRedisClient(); // Adjust based on how your redis service is exported

  const sessionKey = `session:${sessionRef}`;
  const sessionData = await redis.get(sessionKey);

  if (sessionData) {
    // Parse existing session data (handling both string and object cases depending on storage)
    const parsed =
      typeof sessionData === "string" ? JSON.parse(sessionData) : sessionData;

    parsed.lastReauthAt = timestamp.toISOString();

    // Save back to Redis (preserve TTL if your Redis setup requires it, or use standard set)
    await redis.set(sessionKey, JSON.stringify(parsed));
  }
}
