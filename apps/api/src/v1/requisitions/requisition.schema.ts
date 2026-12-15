/**
 * @file Zod validation schemas for requisition creation, line item management,
 * copying, and workflow status transitions.
 */
import { z } from "zod";

/**
 * Normalizes a Date or date-like input to midnight UTC (`00:00:00.000Z`)
 * for calendar-day comparison.
 *
 * @param {Date | string | number} value
 * @returns {Date}
 */
export function normalizeToUtcStartOfDay(value: Date | string | number): Date {
  if (typeof value === "string") {
    const trimmed = value.trim();
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]) - 1;
      const day = Number(dateOnlyMatch[3]);
      return new Date(Date.UTC(year, month, day, 0, 0, 0, 0));
    }
  }

  const parsed =
    value instanceof Date ? new Date(value.getTime()) : new Date(value);
  return new Date(
    Date.UTC(
      parsed.getUTCFullYear(),
      parsed.getUTCMonth(),
      parsed.getUTCDate(),
      0,
      0,
      0,
      0,
    ),
  );
}

/**
 * Schema for `requiredDate` accepting `YYYY-MM-DD` or ISO strings/Dates,
 * normalized to start-of-day UTC, allowing today or future dates.
 */
export const requiredDateSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null || val === "") return val;
    if (
      val instanceof Date ||
      typeof val === "string" ||
      typeof val === "number"
    ) {
      return normalizeToUtcStartOfDay(val);
    }
    return val;
  },
  z
    .date({ error: "Required date must be a valid date" })
    .refine((d) => !Number.isNaN(d.getTime()), {
      message: "Required date must be a valid date",
    })
    .refine(
      (d) => d.getTime() >= normalizeToUtcStartOfDay(new Date()).getTime(),
      {
        message: "Required date cannot be in the past",
      },
    ),
);

/** Schema for a single requisition line item input. */
const rawRequisitionLineSchema = z
  .object({
    itemId: z.string().trim().min(1, "Item ID is required"),
    quantity: z.coerce.number().finite().optional(),
    quantityRequested: z.coerce.number().finite().optional(),
    worksOrderNo: z.string().trim().max(50).optional().nullable(),
    worksOrderNumber: z.string().trim().max(50).optional().nullable(),
    remarks: z.string().trim().max(255).optional().nullable(),
  })
  .superRefine((line, ctx) => {
    const qty = line.quantity ?? line.quantityRequested;
    if (qty === undefined || Number.isNaN(qty) || qty < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "Quantity must be at least 1",
      });
    }
  })
  .transform((line) => ({
    itemId: line.itemId,
    quantity: line.quantity ?? line.quantityRequested!,
    worksOrderNumber: line.worksOrderNo ?? line.worksOrderNumber ?? null,
    remarks: line.remarks ?? null,
  }));

export const requisitionLineSchema = rawRequisitionLineSchema;

/** Schema for creating a requisition draft (`POST /api/v1/department/staffs/requisitions`). */
export const createRequisitionSchema = z.object({
  purpose: z
    .string()
    .trim()
    .min(3, "Purpose must be at least 3 characters")
    .max(500, "Purpose cannot exceed 500 characters"),
  requiredDate: requiredDateSchema,
  items: z
    .array(requisitionLineSchema)
    .max(50, "A requisition cannot exceed 50 item lines")
    .optional()
    .default([]),
});

/** Schema for updating requisition header details (`PATCH /api/v1/department/staffs/requisitions/:id`). */
export const updateRequisitionSchema = z.object({
  purpose: z
    .string()
    .trim()
    .min(3, "Purpose must be at least 3 characters")
    .max(500, "Purpose cannot exceed 500 characters")
    .optional(),
  requiredDate: requiredDateSchema.optional(),
});

/** Schema for replacing all requisition lines (`PUT /api/v1/department/staffs/requisitions/:id/items`). */
export const updateRequisitionItemsSchema = z.object({
  items: z
    .array(requisitionLineSchema)
    .min(1, "A requisition must contain at least one item line")
    .max(50, "A requisition cannot exceed 50 item lines"),
});

/** Schema for actions requiring a note (Return, Reject, Cancel, Recall). */
export const requisitionActionWithNoteSchema = z.object({
  note: z
    .string()
    .trim()
    .min(3, "A note explaining this action is required")
    .max(500, "Note cannot exceed 500 characters"),
});

/** Schema for confirming receipt of issued items. */
export const confirmCollectionSchema = z.object({
  problemReported: z.boolean().optional(),
  problemNote: z.string().trim().max(500).optional().nullable(),
});

export type CreateRequisitionInput = z.infer<typeof createRequisitionSchema>;
export type UpdateRequisitionInput = z.infer<typeof updateRequisitionSchema>;
export type UpdateRequisitionItemsInput = z.infer<
  typeof updateRequisitionItemsSchema
>;
export type RequisitionActionWithNoteInput = z.infer<
  typeof requisitionActionWithNoteSchema
>;
