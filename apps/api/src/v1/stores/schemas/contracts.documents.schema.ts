/**
 * @file Zod validation schemas for Store Contracts and StoredDocument routes.
 */
import { z } from "zod";

const isoDateSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Must be a valid ISO date");

export const contractLineInputSchema = z.object({
  description: z.string().trim().min(1).max(300),
  quantity: z.coerce.number().positive("Quantity must be > 0"),
  unitOfMeasureId: z.string().uuid().optional(),
  itemId: z.string().uuid().optional(),
});

export const createContractBodySchema = z.object({
  referenceNumber: z.string().trim().min(1).max(80),
  contractDate: isoDateSchema,
  title: z.string().trim().min(1).max(300),
  supplierName: z.string().trim().min(1).max(200),
  supplierAddress: z.string().trim().max(300).optional(),
  supplierTin: z.string().trim().max(40).optional(),
  quotationDate: isoDateSchema.optional(),
  amount: z.coerce.number().nonnegative().optional(),
  amountIncludesTax: z.boolean().optional().default(true),
  notes: z.string().trim().max(1000).optional(),
  lines: z.array(contractLineInputSchema).min(1),
});

export const patchContractBodySchema = z.object({
  referenceNumber: z.string().trim().min(1).max(80).optional(),
  contractDate: isoDateSchema.optional(),
  title: z.string().trim().min(1).max(300).optional(),
  supplierName: z.string().trim().min(1).max(200).optional(),
  supplierAddress: z.string().trim().max(300).nullable().optional(),
  supplierTin: z.string().trim().max(40).nullable().optional(),
  quotationDate: isoDateSchema.nullable().optional(),
  amount: z.coerce.number().nonnegative().nullable().optional(),
  amountIncludesTax: z.boolean().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  status: z.enum(["ACTIVE", "CLOSED", "CANCELLED"]).optional(),
  lines: z.array(contractLineInputSchema).min(1).optional(),
});

export const reasonBodySchema = z.object({
  reason: z.string().trim().min(3, "Reason is required").max(255),
});

export const listContractsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(["ACTIVE", "CLOSED", "CANCELLED"]).optional(),
  supplier: z.string().trim().max(120).optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const uploadDocumentQuerySchema = z.object({
  kind: z
    .enum(["TAX_INVOICE", "DELIVERY_NOTE", "CONTRACT", "OTHER"])
    .default("OTHER"),
  page: z.coerce.number().int().min(1).default(1),
  description: z.string().trim().max(200).optional(),
});
