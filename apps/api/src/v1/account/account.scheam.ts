/**
 * @file Validation schemas for account MFA and password change endpoints.
 */
import { z } from "zod";
import { changePasswordSchema } from "../../shared/validation/password";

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

export const verifyEnrolMfaSchema = z.object({
  code: z
    .string()
    .trim()
    .length(6, "MFA code must be 6 digits")
    .regex(/^\d+$/, "MFA code must contain only digits"),
});

export { changePasswordSchema };
