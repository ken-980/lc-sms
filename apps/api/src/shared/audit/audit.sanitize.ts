// src/shared/audit/audit.sanitize.ts

/**
 * @file Makes arbitrary values safe to store in an audit `Json` column:
 * redacts secrets, converts non-JSON types, and bounds size.
 */
import { Prisma } from "../../generated/prisma/client";

const REDACTED = "[REDACTED]";
const MAX_DEPTH = 6;
const MAX_STRING = 2000;
const MAX_PAYLOAD_BYTES = 64 * 1024;

/** Normalised (lowercase, no `_`/`-`) keys that must never be stored. */
const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "newpassword",
  "currentpassword",
  "confirmpassword",
  "temporarypassword",
  "secret",
  "mfasecret",
  "mfasecretencrypted",
  "totpsecret",
  "otpauthuri",
  "manualkey",
  "recoverycode",
  "recoverycodes",
  "codehash",
  "otp",
  "mfacode",
  "token",
  "sessiontoken",
  "sessionid",
  "accesstoken",
  "refreshtoken",
  "authorization",
  "cookie",
  "apikey",
]);

/**
 * @param {string} key
 * @returns {boolean} True if a value under this key must be redacted.
 */
function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key.toLowerCase().replace(/[_-]/g, ""));
}

/**
 * Recursively converts a value to plain JSON types. Dates become ISO strings,
 * BigInt and Decimal become strings, binary becomes a placeholder, and
 * sensitive keys are redacted.
 *
 * @param {unknown} value
 * @param {number} [depth=0] Current recursion depth (internal).
 * @returns {unknown} A JSON-safe value.
 */
export function toJsonSafe(value: unknown, depth = 0): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") {
    return value.length > MAX_STRING
      ? `${value.slice(0, MAX_STRING)}…[truncated]`
      : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "function" || typeof value === "symbol") return null;
  if (value instanceof Date) return value.toISOString();
  if (Prisma.Decimal.isDecimal(value)) return value.toString();
  if (Buffer.isBuffer(value)) return "[binary]";
  if (depth >= MAX_DEPTH) return "[max depth]";
  if (Array.isArray(value)) return value.map((v) => toJsonSafe(v, depth + 1));

  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[key] = isSensitiveKey(key) ? REDACTED : toJsonSafe(v, depth + 1);
  }
  return out;
}

/**
 * Prepares a value for an audit `Json` column.
 *
 * @param {unknown} value
 * @returns {Prisma.InputJsonValue | undefined} `undefined` when there is
 * nothing to store, so the column stays NULL.
 */
export function sanitizeForAudit(
  value: unknown,
): Prisma.InputJsonValue | undefined {
  if (value === undefined) return undefined;
  const safe = toJsonSafe(value);
  if (safe === null) return undefined;
  if (JSON.stringify(safe).length > MAX_PAYLOAD_BYTES) {
    return { _truncated: true, reason: "Payload exceeded audit size limit" };
  }
  return safe as Prisma.InputJsonValue;
}

/**
 * Keeps only the top-level fields that changed between two states, so audit
 * rows stay small and readable.
 *
 * @param {Record<string, unknown>} before
 * @param {Record<string, unknown>} after
 * @returns {{ oldValues: Record<string, unknown>, newValues: Record<string, unknown> }}
 *
 * @example
 * const { oldValues, newValues } = diffValues(existing, updated);
 */
export function diffValues(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { oldValues: Record<string, unknown>; newValues: Record<string, unknown> } {
  const oldValues: Record<string, unknown> = {};
  const newValues: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of keys) {
    const a = JSON.stringify(toJsonSafe(before[key]));
    const b = JSON.stringify(toJsonSafe(after[key]));
    if (a !== b) {
      oldValues[key] = before[key];
      newValues[key] = after[key];
    }
  }
  return { oldValues, newValues };
}
