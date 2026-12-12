/**
 * @file setup.schemas.ts
 * @description Zod validation schemas for first-login setup steps.
 */
import { z } from "zod";

export const verifyOtpSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app."),
});

export const verifyRecoveryCodeSchema = z.object({
  recoveryCode: z.string().trim().min(6, "Enter a valid recovery code."),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Current temporary password is required."),
    newPassword: z
      .string()
      .min(10, "Must be at least 10 characters long.")
      .regex(/[A-Z]/, "Must include at least one uppercase letter.")
      .regex(/[a-z]/, "Must include at least one lowercase letter.")
      .regex(/\d/, "Must include at least one number.")
      .regex(/[^A-Za-z0-9]/, "Must include at least one special character."),
    confirmPassword: z.string().min(1, "Please confirm your new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "New password and confirmation must match.",
    path: ["confirmPassword"],
  });

export const enrolVerifyCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});
