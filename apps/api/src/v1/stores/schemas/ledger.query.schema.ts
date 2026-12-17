/**
 * @file Zod validation schemas for read-only Stores Ledger query parameters.
 */
import { z } from "zod";

const isoDateOptionalSchema = z
  .string()
  .trim()
  .optional()
  .refine(
    (val) => !val || !Number.isNaN(Date.parse(val)),
    "Must be a valid ISO date string",
  );

/** Query schema for `GET /ledger/folios`. */
export const listFoliosQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid("Invalid categoryId").optional(),
  status: z.enum(["in_stock", "zero", "below_reorder"]).optional(),
  sort: z
    .enum(["folio", "name", "balance", "lastMovement"])
    .optional()
    .default("folio"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

/** Query schema for `GET /ledger/folios/:id/entries`. */
export const listFolioEntriesQuerySchema = z.object({
  from: isoDateOptionalSchema,
  to: isoDateOptionalSchema,
  type: z
    .enum(["RECEIPT", "ISSUE", "RETURN", "ADJUSTMENT", "OPENING_BALANCE"])
    .optional(),
  q: z.string().trim().max(120).optional(),
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

/** Query schema for `GET /ledger/balances`. */
export const listLedgerBalancesQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid("Invalid categoryId").optional(),
  status: z.enum(["ok", "reorder", "zero"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type ListFoliosQuery = z.infer<typeof listFoliosQuerySchema>;
export type ListFolioEntriesQuery = z.infer<typeof listFolioEntriesQuerySchema>;
export type ListLedgerBalancesQuery = z.infer<
  typeof listLedgerBalancesQuerySchema
>;
