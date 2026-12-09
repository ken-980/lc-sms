import * as OTPAuth from "otpauth";

const ISSUER = "Lands Commission";

/**
 * 1. Call once when enrolling a user in MFA.
 * Store `secretBase32` encrypted in the DB and show `uri` as a QR code.
 */
export function createTotpEnrollment(accountLabel: string) {
  const totp = new OTPAuth.TOTP({
    issuer: ISSUER,
    label: accountLabel,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
  });

  return {
    secretBase32: totp.secret.base32,
    uri: totp.toString(), // e.g. otpauth://totp/Lands%20Commission:user@example.com?secret=...&issuer=Lands%20Commission&algorithm=SHA1&digits=6&period=30
  };
}

/**
 * 2. Generate the current 6-digit code (useful in tests or dev scripts).
 */
export function generateCurrentTotp(secretBase32: string): string {
  const totp = new OTPAuth.TOTP({
    issuer: ISSUER,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });

  return totp.generate();
}

/**
 * 3. Verify a user-submitted 6-digit code with a +-1 step (30s) clock-skew window.
 */
export function verifyTotp(secretBase32: string, token: string): boolean {
  const totp = new OTPAuth.TOTP({
    issuer: ISSUER,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });

  const delta = totp.validate({ token: token.trim(), window: 1 });
  return delta !== null;
}
