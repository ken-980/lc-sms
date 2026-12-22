/**
 * @file Zod validation schemas for admin user management endpoints.
 */
import { z } from "zod";
import { normalizeGhanaPhone } from "../../account/account.schema";
import { passwordSchema } from "../../../shared/validation/password";

export const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9._-]+$/, "Username may only contain a-z, 0-9, ., _, -"),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  fullName: z.string().trim().min(2).max(150),
  phone: z
    .string()
    .trim()
    .max(32)
    .nullable()
    .optional()
    .transform((val, ctx) => {
      if (val === undefined) return null;
      try {
        return normalizeGhanaPhone(val);
      } catch (err) {
        ctx.addIssue({
          code: "custom",
          message:
            err instanceof Error ? err.message : "Invalid Ghana phone number",
        });
        return z.NEVER;
      }
    }),
  staffId: z.string().trim().max(50).nullable().optional(),
  rank: z.string().trim().max(80).nullable().optional(),
  departmentId: z.string().trim().min(1).nullable().optional(),
  stationId: z.string().trim().min(1).nullable().optional(),
  roleCodes: z.array(z.string().trim().min(1)).min(1).optional(),
  temporaryPassword: passwordSchema,
});

export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()).optional(),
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
            err instanceof Error ? err.message : "Invalid Ghana phone number",
        });
        return z.NEVER;
      }
    }),
  staffId: z.string().trim().max(50).nullable().optional(),
  rank: z.string().trim().max(80).nullable().optional(),
  stationId: z.string().uuid("Invalid station ID.").nullable().optional(),
  departmentId: z.string().uuid("Invalid department ID.").nullable().optional(),
});

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const assignRolesSchema = z.object({
  roleCodes: z
    .array(z.string().trim().min(1))
    .min(1, "At least one role is required"),
  departmentId: z.string().uuid("Invalid department ID.").nullable().optional(),
  stationId: z.string().uuid("Invalid station ID.").nullable().optional(),
});

export type AssignRolesInput = z.infer<typeof assignRolesSchema>;

export const setUserStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
  reason: z.string().trim().max(255).optional(),
});

export type SetUserStatusInput = z.infer<typeof setUserStatusSchema>;

export const adminResetPasswordSchema = z.object({
  temporaryPassword: passwordSchema,
});

export type AdminResetPasswordInput = z.infer<typeof adminResetPasswordSchema>;
