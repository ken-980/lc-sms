/**
 * @file Zod validation schemas for department management endpoints.
 */
import { z } from "zod";

const deptCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2, "Department code must be at least 2 characters")
  .max(24, "Department code must be at most 24 characters")
  .regex(/^[A-Z0-9_-]+$/, "Department code may only contain A-Z, 0-9, _ and -");

export const createDepartmentSchema = z.object({
  code: deptCodeSchema,
  name: z.string().trim().min(2).max(120),
  shortName: z.string().trim().min(1).max(40).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  stationId: z.string().uuid("Invalid station ID format").nullable().optional(),
  headId: z.string().trim().min(1).nullable().optional(),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  shortName: z.string().trim().min(1).max(40).nullable().optional(),
  description: z.string().trim().max(500).nullable().optional(),
  stationId: z.string().uuid("Invalid station ID format").nullable().optional(),
  headId: z.string().trim().min(1).nullable().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;
