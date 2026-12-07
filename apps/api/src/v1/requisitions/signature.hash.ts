/**
 * @file Deterministic canonical JSON canonicalizer and SHA-256 content hash generator
 * for tamper-evident document signing.
 */
import { createHash } from "node:crypto";

/**
 * Recursively sorts object keys and produces a deterministic JSON string representation,
 * ensuring identical document content always hashes to the same SHA-256 digest regardless
 * of object property insertion order.
 *
 * @param {unknown} obj The document data structure.
 * @returns {string} Canonical JSON string.
 */
export function canonicalizeJson(obj: unknown): string {
  return JSON.stringify(obj, (key, value) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.keys(value)
        .sort()
        .reduce((sorted: Record<string, unknown>, k) => {
          sorted[k] = value[k];
          return sorted;
        }, {});
    }
    return value;
  });
}

/**
 * Generates a SHA-256 content hash from a document object's canonical form.
 *
 * @param {unknown} documentData The document payload (requisition or SIV with lines).
 * @returns {string} Hex-encoded SHA-256 hash string.
 */
export function generateDocumentContentHash(documentData: unknown): string {
  const canonicalString = canonicalizeJson(documentData);
  return createHash("sha256").update(canonicalString).digest("hex");
}
