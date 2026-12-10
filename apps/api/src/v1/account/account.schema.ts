/**
 * @file Validation schemas for account profile, MFA, and password endpoints.
 */
import { z } from "zod";
import { changePasswordSchema } from "../../shared/validation/password";

/**
 * Normalises optional Ghana phone numbers to E.164 (`+233XXXXXXXXX`), or
 * returns `null` when empty/cleared.
 *
 * @param {string | null | undefined} raw
 * @returns {string | null}
 */
export function normalizeGhanaPhone(
  raw: string | null | undefined,
): string | null {
  if (raw === undefined || raw === null) return null;
  const cleaned = raw.trim().replace(/[\s()-]/g, "");
  if (cleaned === "") return null;

  let normalized = cleaned;
  if (normalized.startsWith("00233")) {
    normalized = `+${normalized.slice(2)}`;
  } else if (/^233\d{9}$/.test(normalized)) {
    normalized = `+${normalized}`;
  } else if (/^0\d{9}$/.test(normalized)) {
    normalized = `+233${normalized.slice(1)}`;
  }

  if (!/^\+233\d{9}$/.test(normalized)) {
    throw new Error(
      "Phone number must be a valid Ghana number (+233XXXXXXXXX)",
    );
  }
  return normalized;
}

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  phone: z
    .string()
    .trim()
    .max(32)
    .nullable()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined) return undefined;
      try {
        return normalizeGhanaPhone(val);
      } catch (err) {
        ctx.addIssue({
          code: "custom",
          message:
            err instanceof Error
              ? err.message
              : "Invalid Ghana phone number format",
        });
        return z.NEVER;
      }
    }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .pipe(z.email())
    .optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const verifyLoginMfaSchema = z
  .object({
    code: z
      .string()
      .trim()
      .length(6, "MFA code must be 6 digits")
      .regex(/^\d+$/, "MFA code must contain only digits")
      .optional(),
    recoveryCode: z.string().trim().min(10).max(16).optional(),
  })
  .refine((v) => Boolean(v.code) !== Boolean(v.recoveryCode), {
    message: "Provide either a 6-digit TOTP code or a recovery code",
  });

export type VerifyLoginMfaInput = z.infer<typeof verifyLoginMfaSchema>;

export const verifyEnrolMfaSchema = z.object({
  code: z
    .string()
    .trim()
    .length(6, "MFA code must be 6 digits")
    .regex(/^\d+$/, "MFA code must contain only digits"),
});

export type VerifyEnrolMfaInput = z.infer<typeof verifyEnrolMfaSchema>;

export const disableMfaSchema = z.object({
  reason: z.string().trim().max(255).optional(),
});

export type DisableMfaInput = z.infer<typeof disableMfaSchema>;

export const regenerateRecoveryCodesSchema = z.object({
  acknowledge: z.boolean().optional(),
});

export { changePasswordSchema };
