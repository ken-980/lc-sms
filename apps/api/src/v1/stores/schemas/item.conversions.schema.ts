/**
 * @file Zod validation schemas for Item Master updates, unit conversions,
 * categories, and units of measure.
 */
import { z } from "zod";

export const createItemBodySchema = z.object({
  code: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(200),
  categoryId: z.string().uuid(),
  unitOfMeasureId: z.string().uuid(),
  reorderLevel: z.coerce.number().min(0).optional(),
  minimumStock: z.coerce.number().min(0).optional(),
  maximumStock: z.coerce.number().min(0).optional(),
  allowsDecimals: z.boolean().optional(),
});

export const updateItemBodySchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  categoryId: z.string().uuid().optional(),
  reorderLevel: z.coerce.number().min(0).optional(),
  minimumStock: z.coerce.number().min(0).optional(),
  maximumStock: z.coerce.number().min(0).optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});

export const putItemConversionsBodySchema = z.object({
  conversions: z.array(
    z.object({
      unitOfMeasureId: z.string().uuid(),
      factorToBase: z.coerce.number().positive("factorToBase must be > 0"),
      isActive: z.boolean().optional().default(true),
    }),
  ),
});

export const createFolioBodySchema = z.object({
  itemId: z.string().uuid(),
  folioNumber: z.string().trim().min(1).max(32),
});

export const upsertCategoryBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  code: z.string().trim().min(1).max(40).optional(),
});

export const upsertUnitBodySchema = z.object({
  code: z.string().trim().min(1).max(32),
  name: z.string().trim().min(1).max(100),
  allowsDecimals: z.boolean().optional().default(false),
});
