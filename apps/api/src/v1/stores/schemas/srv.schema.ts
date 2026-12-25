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
    deliveryNoteNumber: z.string().trim().max(60).optional(),
    returnVoucherRef: z.string().trim().max(60).optional(),
    invoiceNumber: z.string().trim().max(60).optional(),
    invoiceDate: isoDateSchema.optional(),
    supplierTin: z.string().trim().max(40).optional(),
    remarks: z.string().trim().max(1000).optional(),
  })
  .superRefine((val, ctx) => {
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

const srvEntrySourceSchema = z.enum([
  "CONTRACT_DELIVERY",
  "RETURN",
  "TRANSFER_IN",
  "DONATION",
  "OTHER",
  "OPENING_BALANCE",
]);

export const updateSrvDraftBodySchema = z.object({
  entrySource: srvEntrySourceSchema.optional(),
  receiptDate: isoDateSchema.optional(),
  receivedFrom: z.string().trim().max(200).nullable().optional(),
  onAccountOf: z.string().trim().max(300).nullable().optional(),
  deliveryNoteNumber: z.string().trim().max(60).nullable().optional(),
  receiptVoucherNumber: z.string().trim().max(100).nullable().optional(),
  returnVoucherRef: z.string().trim().max(60).nullable().optional(),
  invoiceNumber: z.string().trim().max(60).nullable().optional(),
  invoiceDate: isoDateSchema.nullable().optional(),
  supplierTin: z.string().trim().max(40).nullable().optional(),
  remarks: z.string().trim().max(1000).nullable().optional(),
});

export const itemIdParamSchema = z.object({
  itemId: z.string().uuid("itemId must be a valid UUID."),
});

export const conversionEntrySchema = z.object({
  fromUnitId: z.string().uuid("fromUnitId must be a valid UUID."),
  toBaseFactor: z.coerce
    .number()
    .positive("toBaseFactor must be greater than 0."),
});

export const STORED_DOCUMENT_KINDS = [
  "CONTRACT",
  "TAX_INVOICE",
  "DELIVERY_NOTE",
  "DONATION_LETTER",
  "ITEM_PHOTO",
  "OTHER",
] as const;

export const srvDocParamSchema = z.object({
  id: z.string().uuid(),
  docId: z.string().uuid(),
});

export type UploadSrvDocumentQuery = z.infer<
  typeof uploadSrvDocumentQuerySchema
>;

export const uploadSrvDocumentQuerySchema = z.object({
  kind: z.enum(STORED_DOCUMENT_KINDS),
  page: z.coerce.number().int().min(1).max(500).default(1),
  description: z.string().trim().max(200).optional(),
});

export const deleteSrvDocumentBodySchema = z
  .object({
    reason: z.string().trim().min(1).max(255).optional(),
  })
  .optional();

export const putItemConversionsBodySchema = z.object({
  conversions: z.array(conversionEntrySchema),
});

export type ItemIdParam = z.infer<typeof itemIdParamSchema>;
export type PutItemConversionsBody = z.infer<
  typeof putItemConversionsBodySchema
>;

export type UpdateSrvDraftBody = z.infer<typeof updateSrvDraftBodySchema>;

export type CreateSrvBody = z.infer<typeof createSrvBodySchema>;
export type PutSrvLinesBody = z.infer<typeof putSrvLinesBodySchema>;
export type ListSrvsQuery = z.infer<typeof listSrvsQuerySchema>;
