/**
 * @file Request validation schemas for admin authentication.
 */
import { z } from "zod";
import { loginPasswordSchema } from "../../../../shared/validation/password";

/**
 * Body of `POST /admin/auth/login`.
 * `expectedRole` only selects the portal. The service still checks it against
 * the user's real roles in the database, so it grants nothing by itself.
 */
export const adminLoginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: loginPasswordSchema,
  expectedRole: z.enum(["SUPER_ADMIN", "SYSTEM_ADMIN"]),
});

/** Validated login body. */
export type AdminLoginBody = z.infer<typeof adminLoginSchema>;
