import { z } from "zod";

export const staffLoginSchema = z.object({
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

export type StaffLoginInput = z.infer<typeof staffLoginSchema>;
