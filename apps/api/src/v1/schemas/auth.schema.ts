/**
 * @file Zod validation schema for user authentication.
 */
import { z } from "zod";

export const loginBodySchema = z.object({
  identifier: z.string().min(1, "Identifier (email or staff ID) is required"),
  password: z.string().min(1, "Password is required"),
  expectedRole: z
    .enum([
      "SUPER_ADMIN",
      "SYSTEM_ADMIN",
      "DEPARTMENT_HEAD",
      "DEPARTMENT_STAFF",
      "STORE_KEEPER",
      "STOCK_CONTROL_OFFICER",
      "STORES_APPROVER",
      "ACCOUNTS_OFFICER",
      "INTERNAL_AUDITOR",
      "TECHNICAL_INSPECTOR",
      "BOARD_OF_SURVEY_MEMBER",
    ])
    .optional(),
});

export type LoginBody = z.infer<typeof loginBodySchema>;
