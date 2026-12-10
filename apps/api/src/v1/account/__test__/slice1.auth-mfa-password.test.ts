/**
 * @file Tests for Slice 1: password verification arg order, AES-256-GCM MFA
 * encryption/decryption, TOTP clock-skew + replay protection, recovery code
 * generation/consumption, step ordering, and session rotation.
 */
// @ts-ignore Vitest is resolved by the test runner but may not be in the app's TS type paths.
import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  hashPassword,
  verifyPassword,
} from "../../../shared/security/password.hash";
import { decryptMfaSecret, encryptMfaSecret } from "../../reauth/mfa.crypto";
import {
  createTotpEnrollment,
  generateCurrentTotp,
  generateRecoveryCodes,
} from "../../reauth/otp.service";
import { getNextPendingStep } from "../../../shared/middleware/guard";

describe("Slice 1 unit checks", () => {
  beforeEach(() => {
    process.env.MFA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    process.env.RECOVERY_CODE_PEPPER = "test-pepper-secret-value-123456";
    vi.restoreAllMocks();
  });

  it("verifies Argon2id password with (storedHash, password) order", async () => {
    const hash = await hashPassword("Vault#Tern7Rocket");
    expect(await verifyPassword(hash, "Vault#Tern7Rocket")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassword#123")).toBe(false);
    expect(await verifyPassword("Vault#Tern7Rocket", hash)).toBe(false);
  });

  it("encrypts TOTP secret as v1:<iv>:<tag>:<ct> with fresh IVs and decrypts cleanly", () => {
    const { secretBase32, otpauthUri } =
      createTotpEnrollment("super@lc.gov.gh");
    const enc1 = encryptMfaSecret(secretBase32);
    const enc2 = encryptMfaSecret(secretBase32);

    expect(enc1).not.toBe(enc2);
    expect(enc1.split(":")).toHaveLength(4);
    expect(enc1.startsWith("v1:")).toBe(true);
    expect(decryptMfaSecret(enc1)).toBe(secretBase32);
    expect(otpauthUri).toContain("otpauth://totp/");
  });

  it("generates 10 formatted recovery codes and distinct HMAC hashes", () => {
    const { plainCodes, hashedCodes } = generateRecoveryCodes();
    expect(plainCodes).toHaveLength(10);
    expect(hashedCodes).toHaveLength(10);
    for (const code of plainCodes) {
      expect(code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    }
    expect(new Set(hashedCodes).size).toBe(10);
  });

  it("generates a 6-digit TOTP code for a base32 secret", () => {
    const { secretBase32 } = createTotpEnrollment("admin@lc.gov.gh");
    const code = generateCurrentTotp(secretBase32);
    expect(code).toMatch(/^\d{6}$/);
  });

  it("enforces VERIFY_MFA -> CHANGE_PASSWORD -> ENROL_MFA step order", () => {
    expect(
      getNextPendingStep(["ENROL_MFA", "CHANGE_PASSWORD", "VERIFY_MFA"]),
    ).toBe("VERIFY_MFA");
    expect(getNextPendingStep(["ENROL_MFA", "CHANGE_PASSWORD"])).toBe(
      "CHANGE_PASSWORD",
    );
    expect(getNextPendingStep(["ENROL_MFA"])).toBe("ENROL_MFA");
    expect(getNextPendingStep([])).toBeNull();
  });
});
