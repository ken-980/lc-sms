/**
 * @file Zod validation schemas for LedgerYear rollover, article transfers,
 * and SIV numbering configuration.
 */
import { z } from "zod";
import { ledgerTypeSchema } from "./ledger.books.schema";

const isoDateSchema = z
  .string()
  .trim()
  .refine(
    (v) =>
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      !Number.isNaN(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    "Must be a valid ISO date",
  );

export const currentLedgerYearQuerySchema = z.object({
  stationId: z.string().uuid("Invalid station ID.").optional(),
});

export const yearOpenPreviewQuerySchema = z.object({
  openedOn: isoDateSchema,
});

export const openLedgerYearBodySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  openedOn: isoDateSchema,
});

export const transferArticleBodySchema = z.object({
  toLedgerType: ledgerTypeSchema,
  reason: z.string().trim().min(3, "Reason is required").max(255),
});

export const putSivNumberingBodySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100),
  lastNumber: z.coerce.number().int().min(0),
});

export type OpenLedgerYearBody = z.infer<typeof openLedgerYearBodySchema>;
export type TransferArticleBody = z.infer<typeof transferArticleBodySchema>;
export type PutSivNumberingBody = z.infer<typeof putSivNumberingBodySchema>;
