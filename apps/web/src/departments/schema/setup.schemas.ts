/**
 * @file setup.schemas.ts
 * @description Validation schemas for department first-login password change and TOTP MFA verification.
 */
import { z } from "zod";
import { validateTemporaryPassword } from "@/admin/helpers/temporaryPassword";

export const departmentChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required."),
    newPassword: z.string().min(1, "New password is required."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .superRefine((val, ctx) => {
    const policyIssue = validateTemporaryPassword(val.newPassword);
    if (policyIssue) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: policyIssue,
      });
    }
    if (val.newPassword !== val.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "New password and confirmation do not match.",
      });
    }
  });

export const departmentMfaCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
});
