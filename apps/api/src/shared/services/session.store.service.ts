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
  userAgentLabel?: string | null;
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
    | "userAgentLabel"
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

/**
 * Fetches `lastReauthAt` from the active Redis session addressed by `sessionToken`.
 *
 * @param {string | undefined} sessionToken
 * @returns {Promise<Date | null>}
 */
export async function getSessionReauthTimestamp(
  sessionToken: string | undefined,
): Promise<Date | null> {
  if (!sessionToken) return null;
  const session = await getSession(sessionToken);
  if (!session?.lastReauthAt) return null;

  const parsed = new Date(session.lastReauthAt);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Derives a compact, human-readable device/browser label from a User-Agent string.
 *
 * @param {string | undefined} userAgent
 * @returns {string | null}
 */
export function summarizeUserAgent(
  userAgent: string | undefined,
): string | null {
  if (!userAgent) return null;
  const ua = userAgent.trim();
  if (!ua) return null;

  const browser = ua.includes("Edg/")
    ? "Edge"
    : ua.includes("Chrome/") && !ua.includes("Chromium/")
      ? "Chrome"
      : ua.includes("Firefox/")
        ? "Firefox"
        : ua.includes("Safari/") && !ua.includes("Chrome/")
          ? "Safari"
          : "Browser";

  const os = ua.includes("Windows")
    ? "Windows"
    : ua.includes("Mac OS X") || ua.includes("Macintosh")
      ? "macOS"
      : ua.includes("Android")
        ? "Android"
        : ua.includes("iPhone") || ua.includes("iPad")
          ? "iOS"
          : ua.includes("Linux")
            ? "Linux"
            : "Device";

  return `${browser} on ${os}`;
}

export type ActiveSessionSummary = {
  sessionRef: string;
  createdAt: string;
  lastActiveAt: string;
  ipAddress: string | null;
  device: string | null;
  current: boolean;
};

/**
 * Lists active sessions for a user by reading only that user's session index.
 * Prunes any stale/expired hashes found in the set.
 *
 * @param {string} userId
 * @param {string} currentSessionRef
 * @returns {Promise<ActiveSessionSummary[]>}
 */
export async function listUserSessions(
  userId: string,
  currentSessionRef: string,
): Promise<ActiveSessionSummary[]> {
  const redis = await getRedisClient();
  const indexKey = userIndexKey(userId);
  const hashes = await redis.sMembers(indexKey);
  const sessions: ActiveSessionSummary[] = [];
  const staleHashes: string[] = [];

  for (const tokenHash of hashes) {
    const raw = await redis.get(sessionKeyFromHash(tokenHash));
    if (!raw) {
      staleHashes.push(tokenHash);
      continue;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRedisSession(parsed) && parsed.userId === userId) {
        sessions.push({
          sessionRef: parsed.sessionRef,
          createdAt: parsed.createdAt,
          lastActiveAt: parsed.lastActiveAt,
          ipAddress: parsed.loginIpAddress ?? null,
          device: parsed.userAgentLabel ?? null,
          current: parsed.sessionRef === currentSessionRef,
        });
      } else {
        staleHashes.push(tokenHash);
      }
    } catch {
      staleHashes.push(tokenHash);
    }
  }

  if (staleHashes.length > 0) {
    await redis.sRem(indexKey, staleHashes);
  }

  return sessions.sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
}

/**
 * Destroys a specific session belonging to `userId` by matching `sessionRef`
 * exclusively within that user's session index.
 *
 * @param {string} userId
 * @param {string} targetSessionRef
 * @returns {Promise<boolean>} True if a matching active session was destroyed.
 */
export async function destroyUserSessionByRef(
  userId: string,
  targetSessionRef: string,
): Promise<boolean> {
  const redis = await getRedisClient();
  const indexKey = userIndexKey(userId);
  const hashes = await redis.sMembers(indexKey);

  for (const tokenHash of hashes) {
    const key = sessionKeyFromHash(tokenHash);
    const raw = await redis.get(key);
    if (!raw) {
      await redis.sRem(indexKey, tokenHash);
      continue;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (
        isRedisSession(parsed) &&
        parsed.userId === userId &&
        parsed.sessionRef === targetSessionRef
      ) {
        await redis.multi().del(key).sRem(indexKey, tokenHash).exec();
        return true;
      }
    } catch {
      // ignore malformed entry
    }
  }

  return false;
}

/**
 * Destroys all sessions for `userId` except the session matching `keepSessionRef`.
 *
 * @param {string} userId
 * @param {string} keepSessionRef
 * @returns {Promise<number>} Count of revoked sessions.
 */
export async function destroyOtherUserSessions(
  userId: string,
  keepSessionRef: string,
): Promise<number> {
  const redis = await getRedisClient();
  const indexKey = userIndexKey(userId);
  const hashes = await redis.sMembers(indexKey);
  const keysToDelete: string[] = [];
  const hashesToRemove: string[] = [];

  for (const tokenHash of hashes) {
    const key = sessionKeyFromHash(tokenHash);
    const raw = await redis.get(key);
    if (!raw) {
      hashesToRemove.push(tokenHash);
      continue;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isRedisSession(parsed) && parsed.userId === userId) {
        if (parsed.sessionRef !== keepSessionRef) {
          keysToDelete.push(key);
          hashesToRemove.push(tokenHash);
        }
      } else {
        hashesToRemove.push(tokenHash);
      }
    } catch {
      hashesToRemove.push(tokenHash);
    }
  }

  if (keysToDelete.length > 0 || hashesToRemove.length > 0) {
    const multi = redis.multi();
    if (keysToDelete.length > 0) multi.del(keysToDelete);
    if (hashesToRemove.length > 0) multi.sRem(indexKey, hashesToRemove);
    await multi.exec();
  }

  return keysToDelete.length;
}
