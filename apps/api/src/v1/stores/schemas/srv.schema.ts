/**
 * @file Zod validation schemas for Stores Receipt Voucher (SRV) drafts,
 * lines, and listing queries.
 */
import { z } from "zod";

const isoDateSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Must be a valid ISO date");

export const listSrvsQuerySchema = z.object({
  status: z
    .enum(["DRAFT", "PENDING_VERIFICATION", "POSTED", "CANCELLED"])
    .optional(),
  entrySource: z
    .enum([
      "CONTRACT_DELIVERY",
      "RETURN",
      "TRANSFER_IN",
      "DONATION",
      "OTHER",
      "OPENING_BALANCE",
    ])
    .optional(),
  scope: z.enum(["mine", "station"]).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const createSrvBodySchema = z
  .object({
    entrySource: z.enum([
      "CONTRACT_DELIVERY",
      "RETURN",
      "TRANSFER_IN",
      "DONATION",
      "OTHER",
      "OPENING_BALANCE",
    ]),
    receiptDate: isoDateSchema,
    receivedFrom: z.string().trim().max(200).optional(),
    onAccountOf: z.string().trim().max(300).optional(),
    contractId: z.string().uuid().optional(),
    deliveryNoteNumber: z.string().trim().max(60).optional(),
    returnVoucherRef: z.string().trim().max(60).optional(),
    invoiceNumber: z.string().trim().max(60).optional(),
    invoiceDate: isoDateSchema.optional(),
    supplierTin: z.string().trim().max(40).optional(),
    invoiceExclusiveTotal: z.coerce.number().nonnegative().optional(),
    vatAmount: z.coerce.number().nonnegative().optional(),
    invoiceTotal: z.coerce.number().nonnegative().optional(),
    remarks: z.string().trim().max(1000).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.entrySource === "CONTRACT_DELIVERY" && !val.contractId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contractId"],
        message: "contractId is required for CONTRACT_DELIVERY.",
      });
    }
    if (val.entrySource === "RETURN" && !val.returnVoucherRef) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["returnVoucherRef"],
        message: "returnVoucherRef is required for RETURN receipts.",
      });
    }
  });

export const srvLineInputSchema = z
  .object({
    itemId: z.string().uuid(),
    receiptUnitId: z.string().uuid(),
    quantityReceived: z.coerce.number().min(0),
    quantityAccepted: z.coerce.number().min(0),
    rejectionReason: z.string().trim().max(255).optional(),
    unitPrice: z.coerce.number().min(0),
    contractItemId: z.string().uuid().optional(),
    batchNumber: z.string().trim().max(60).optional(),
    expiryDate: isoDateSchema.optional(),
    creditToGroup: z.string().trim().max(20).optional(),
    creditToHead: z.string().trim().max(20).optional(),
    creditToItem: z.string().trim().max(20).optional(),
    notes: z.string().trim().max(255).optional(),
  })
  .superRefine((line, ctx) => {
    if (line.quantityAccepted > line.quantityReceived) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantityAccepted"],
        message: "quantityAccepted cannot exceed quantityReceived.",
      });
    }
    if (
      line.quantityAccepted < line.quantityReceived &&
      !line.rejectionReason
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message: "rejectionReason is required when items are rejected.",
      });
    }
  });

export const putSrvLinesBodySchema = z.object({
  lines: z.array(srvLineInputSchema).min(1),
});

export type CreateSrvBody = z.infer<typeof createSrvBodySchema>;
export type PutSrvLinesBody = z.infer<typeof putSrvLinesBodySchema>;
export type ListSrvsQuery = z.infer<typeof listSrvsQuerySchema>;
