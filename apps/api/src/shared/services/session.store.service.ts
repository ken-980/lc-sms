/**
 * @file Redis-backed session store with rotation and re-authentication support.
 */
import { createHash, randomUUID } from "node:crypto";
import type { CookieOptions } from "express";
import { getRedisClient } from "./redis.service";

export const SESSION_COOKIE_NAME = "session-token";
const SESSION_KEY_PREFIX = "sms:session:";
const USER_SESSIONS_PREFIX = "sms:user-sessions:";

/** Absolute lifetime of a full session: 8 hours. */
export const SESSION_TTL_SECONDS = 8 * 60 * 60;

/** Lifetime of a limited (setup-only) session: 20 minutes (restarted per step). */
export const LIMITED_SESSION_TTL_SECONDS = 20 * 60;

export type SessionStep = "VERIFY_MFA" | "CHANGE_PASSWORD" | "ENROL_MFA";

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
  lastReauthAt?: string;
  mfaVerified: boolean;
  pendingSteps: SessionStep[];
};

export type SessionUpdates = Partial<
  Pick<
    RedisSession,
    | "lastActiveAt"
    | "lastReauthAt"
    | "mfaVerified"
    | "pendingSteps"
    | "roles"
    | "fullName"
    | "email"
    | "profileImageUrl"
  >
>;

export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
}

function hashToken(sessionToken: string): string {
  return createHash("sha256").update(sessionToken).digest("hex");
}

function sessionKeyFromHash(tokenHash: string): string {
  return `${SESSION_KEY_PREFIX}${tokenHash}`;
}

function userIndexKey(userId: string): string {
  return `${USER_SESSIONS_PREFIX}${userId}`;
}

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

export async function createSession(
  sessionToken: string,
  session: RedisSession,
  ttlSeconds: number = SESSION_TTL_SECONDS,
): Promise<RedisSession> {
  const redis = await getRedisClient();
  const tokenHash = hashToken(sessionToken);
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

export async function getSession(
  sessionToken: string,
): Promise<RedisSession | null> {
  const redis = await getRedisClient();
  const key = sessionKeyFromHash(hashToken(sessionToken));
  const raw = await redis.get(key);
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (isRedisSession(parsed)) return parsed;
  } catch {
    // fall through
  }

  await redis.del(key);
  return null;
}

export async function getSessionTtlSeconds(
  sessionToken: string,
): Promise<number> {
  const redis = await getRedisClient();
  const ttl = await redis.ttl(sessionKeyFromHash(hashToken(sessionToken)));
  return typeof ttl === "number" && ttl > 0 ? ttl : SESSION_TTL_SECONDS;
}

export async function updateSession(
  sessionToken: string,
  updates: SessionUpdates,
): Promise<void> {
  const existing = await getSession(sessionToken);
  if (!existing) return;

  const redis = await getRedisClient();
  await redis.set(
    sessionKeyFromHash(hashToken(sessionToken)),
    JSON.stringify({ ...existing, ...updates }),
    { XX: true, KEEPTTL: true },
  );
}

export async function destroySession(sessionToken: string): Promise<void> {
  const redis = await getRedisClient();
  const tokenHash = hashToken(sessionToken);
  const existing = await getSession(sessionToken);

  const pipeline = redis.multi().del(sessionKeyFromHash(tokenHash));
  if (existing) pipeline.sRem(userIndexKey(existing.userId), tokenHash);
  await pipeline.exec();
}

export async function destroyUserSessions(
  userId: string,
  exceptSessionToken?: string,
): Promise<number> {
  const redis = await getRedisClient();
  const indexKey = userIndexKey(userId);
  const keepHash = exceptSessionToken
    ? hashToken(exceptSessionToken)
    : undefined;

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
 * Updates `lastReauthAt` on an active session addressed by its secret cookie token.
 * Preserves existing TTL (`XX` + `KEEPTTL`).
 *
 * @param {string} sessionToken Secret session cookie token.
 * @param {Date} [timestamp=new Date()] Re-authentication timestamp.
 * @returns {Promise<void>}
 */
export async function updateSessionLastReauth(
  sessionToken: string,
  timestamp: Date = new Date(),
): Promise<void> {
  await updateSession(sessionToken, {
    lastReauthAt: timestamp.toISOString(),
  });
}

/**
 * Rotates a session: creates a new session with a new secret token while keeping
 * `sessionRef`, destroys the old session token, and sets the appropriate TTL:
 * - If `pendingSteps` is non-empty: `LIMITED_SESSION_TTL_SECONDS` (20 min).
 * - If `pendingSteps` just became empty (upgrading from limited): `SESSION_TTL_SECONDS` (8 h).
 * - If already a full session (`wasFullSession === true` and `pendingSteps` empty): preserves remaining TTL.
 *
 * @param {string} currentSessionToken Current secret cookie token.
 * @param {RedisSession} currentSession Current session payload.
 * @param {SessionUpdates & { pendingSteps: SessionStep[] }} updates Updated security state.
 * @param {{ wasFullSession?: boolean }} [options]
 * @returns {Promise<{ newSessionToken: string; ttlSeconds: number; session: RedisSession }>}
 */
export async function rotateSession(
  currentSessionToken: string,
  currentSession: RedisSession,
  updates: SessionUpdates & { pendingSteps: SessionStep[] },
  options: { wasFullSession?: boolean } = {},
): Promise<{
  newSessionToken: string;
  ttlSeconds: number;
  session: RedisSession;
}> {
  const now = new Date().toISOString();
  const remainingTtl = await getSessionTtlSeconds(currentSessionToken);

  const ttlSeconds =
    updates.pendingSteps.length > 0
      ? LIMITED_SESSION_TTL_SECONDS
      : options.wasFullSession
        ? remainingTtl
        : SESSION_TTL_SECONDS;

  const nextSession: RedisSession = {
    ...currentSession,
    ...updates,
    lastActiveAt: now,
  };

  const newSessionToken = randomUUID();
  await createSession(newSessionToken, nextSession, ttlSeconds);
  await destroySession(currentSessionToken);

  return { newSessionToken, ttlSeconds, session: nextSession };
}
