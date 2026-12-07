/**
 * @file Zod validation schemas for requisition creation, line item management,
 * copying, and workflow status transitions.
 */
import { z } from "zod";

/** Schema for a single requisition line item input. */
const requisitionLineSchema = z.object({
  itemId: z.string().uuid("Invalid item ID format"),
  quantity: z
    .number()
    .positive("Quantity requested must be greater than zero")
    .finite(),
  worksOrderNumber: z.string().trim().max(50).optional().nullable(),
  remarks: z.string().trim().max(255).optional().nullable(),
});

/** Schema for creating a new requisition draft. */
export const createRequisitionSchema = z.object({
  purpose: z
    .string()
    .trim()
    .min(3, "Purpose must be at least 3 characters")
    .max(500, "Purpose cannot exceed 500 characters"),
  requiredDate: z.coerce.date().refine((date) => date.getTime() > Date.now(), {
    message: "Required date must be in the future",
  }),
  items: z
    .array(requisitionLineSchema)
    .min(1, "A requisition must contain at least one item line")
    .max(50, "A requisition cannot exceed 50 item lines"),
});

/** Schema for updating requisition header details (draft/returned only). */
export const updateRequisitionSchema = createRequisitionSchema.partial();

/** Schema for updating the entire set of requisition lines (draft/returned only). */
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
