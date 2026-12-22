/**
 * @file Zod validation schemas for Ledger Books, page views, article search,
 * and ledger entry details.
 */
import { z } from "zod";

export const ledgerTypeSchema = z.enum([
  "IT",
  "PRINTING",
  "STATIONERY",
  "GENERAL",
]);

export const createLedgerBookBodySchema = z.object({
  ledgerType: ledgerTypeSchema,
});

export const listLedgerBooksQuerySchema = z.object({
  ledgerType: ledgerTypeSchema.optional(),
  status: z.enum(["OPEN", "FULL", "ARCHIVED"]).optional(),
  stationId: z.string().uuid("Invalid station ID.").optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const bookContentsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(["ACTIVE", "CARRIED"]).optional(),
});

export const searchLedgerArticlesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
});

export type CreateLedgerBookBody = z.infer<typeof createLedgerBookBodySchema>;
export type ListLedgerBooksQuery = z.infer<typeof listLedgerBooksQuerySchema>;
export type BookContentsQuery = z.infer<typeof bookContentsQuerySchema>;
export type SearchLedgerArticlesQuery = z.infer<
  typeof searchLedgerArticlesQuerySchema
>;
