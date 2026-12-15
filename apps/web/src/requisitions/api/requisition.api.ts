/**
 * @file requisition.api.ts
 * @description API service methods for department requisitions, item catalog search, and document signing.
 */

import { apiRequest } from "@/lib/api";
import type {
  ItemMaster,
  Requisition,
  RequisitionItemInput,
} from "@/requisitions/types/requisition.types";

function unwrapEntity<T>(res: unknown): T {
  if (res && typeof res === "object" && "data" in res) {
    const data = (res as { data?: unknown }).data;
    if (data && typeof data === "object" && "requisition" in data) {
      return (data as { requisition: T }).requisition;
    }
    return data as T;
  }
  return res as T;
}

function normalizeDateOnly(rawDate?: string): string | undefined {
  if (!rawDate) return undefined;
  const trimmed = rawDate.trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString().slice(0, 10);
}

export interface RequisitionDraftPayload {
  purpose: string;
  requiredDate?: string;
  neededBy?: string;
  items: RequisitionItemInput[];
}

export const requisitionApi = {
  /** Search active items in the item master (excludes quantities for requesters). */
  searchItems: async (query: string): Promise<ItemMaster[]> => {
    const res = await apiRequest<{
      data: ItemMaster[] | { items: ItemMaster[] };
    }>({
      url: `/department/staffs/items/search?q=${encodeURIComponent(query)}`,
      method: "GET",
    });
    if (Array.isArray(res?.data)) return res.data;
    if (res?.data && Array.isArray(res.data.items)) return res.data.items;
    return [];
  },

  /** Get list of department requisitions. */
  getMyRequisitions: async (): Promise<Requisition[]> => {
    const res = await apiRequest<{
      data: Requisition[] | { items: Requisition[] };
    }>({
      url: "/department/staffs/requisitions",
      method: "GET",
    });
    if (Array.isArray(res?.data)) return res.data;
    if (res?.data && Array.isArray(res.data.items)) return res.data.items;
    return [];
  },

  /** Get single requisition by ID. */
  getRequisitionById: async (id: string): Promise<Requisition> => {
    const res = await apiRequest<unknown>({
      url: `/department/staffs/requisitions/${encodeURIComponent(id)}`,
      method: "GET",
    });
    return unwrapEntity<Requisition>(res);
  },

  /** Create a new draft requisition with normalized fields and items. */
  createDraft: async (data: RequisitionDraftPayload): Promise<Requisition> => {
    const normalizedPurpose = data.purpose.trim();
    const normalizedDate = normalizeDateOnly(
      data.requiredDate ?? data.neededBy,
    );
    const normalizedItems = Array.isArray(data.items) ? data.items : [];

    const payload: Record<string, unknown> = {
      purpose: normalizedPurpose,
      items: normalizedItems,
    };
    if (normalizedDate) {
      payload.requiredDate = normalizedDate;
    }

    const res = await apiRequest<unknown>({
      url: "/department/staffs/requisitions",
      method: "POST",
      data: payload,
    });
    const created = unwrapEntity<Requisition>(res);

    if (
      created?.id &&
      normalizedItems.length > 0 &&
      (!Array.isArray(created.items) || created.items.length === 0)
    ) {
      try {
        const itemsRes = await apiRequest<unknown>({
          url: `/department/staffs/requisitions/${encodeURIComponent(created.id)}/items`,
          method: "PUT",
          data: { items: normalizedItems },
        });
        return unwrapEntity<Requisition>(itemsRes) ?? created;
      } catch {
        return created;
      }
    }

    return created;
  },

  /** Update an existing draft or returned requisition header and item lines. */
  updateDraft: async (
    id: string,
    data: RequisitionDraftPayload,
  ): Promise<Requisition> => {
    const normalizedPurpose = data.purpose.trim();
    const normalizedDate = normalizeDateOnly(
      data.requiredDate ?? data.neededBy,
    );
    const normalizedItems = Array.isArray(data.items) ? data.items : [];

    const patchPayload: Record<string, unknown> = {
      purpose: normalizedPurpose,
      items: normalizedItems,
    };
    if (normalizedDate) {
      patchPayload.requiredDate = normalizedDate;
    }

    const patchRes = await apiRequest<unknown>({
      url: `/department/staffs/requisitions/${encodeURIComponent(id)}`,
      method: "PATCH",
      data: patchPayload,
    });

    try {
      const itemsRes = await apiRequest<unknown>({
        url: `/department/staffs/requisitions/${encodeURIComponent(id)}/items`,
        method: "PUT",
        data: { items: normalizedItems },
      });
      return unwrapEntity<Requisition>(itemsRes);
    } catch {
      return unwrapEntity<Requisition>(patchRes);
    }
  },

  /** Submit requisition to Department Head. */
  submitRequisition: async (id: string): Promise<Requisition> => {
    const res = await apiRequest<unknown>({
      url: `/department/staffs/requisitions/${encodeURIComponent(id)}/submit`,
      method: "POST",
    });
    return unwrapEntity<Requisition>(res);
  },

  /** Approve requisition (Department Head). */
  approveRequisition: async (id: string): Promise<Requisition> => {
    const res = await apiRequest<unknown>({
      url: `/department/heads/requisitions/${encodeURIComponent(id)}/approve`,
      method: "POST",
    });
    return unwrapEntity<Requisition>(res);
  },

  /** Return requisition to staff with feedback note (Department Head). */
  returnRequisition: async (id: string, note: string): Promise<Requisition> => {
    const res = await apiRequest<unknown>({
      url: `/department/heads/requisitions/${encodeURIComponent(id)}/return`,
      method: "POST",
      data: { note },
    });
    return unwrapEntity<Requisition>(res);
  },

  /** Reject requisition with reason (Department Head). */
  rejectRequisition: async (
    id: string,
    reason: string,
  ): Promise<Requisition> => {
    const res = await apiRequest<unknown>({
      url: `/department/heads/requisitions/${encodeURIComponent(id)}/reject`,
      method: "POST",
      data: { reason },
    });
    return unwrapEntity<Requisition>(res);
  },

  /** Post approved requisition directly to Stores (Head). */
  postToStore: async (id: string): Promise<Requisition> => {
    const res = await apiRequest<unknown>({
      url: `/department/heads/requisitions/${encodeURIComponent(id)}/post-to-store`,
      method: "POST",
    });
    return unwrapEntity<Requisition>(res);
  },

  /** Cancel / recall a requisition. */
  cancelRequisition: async (
    id: string,
    reason: string,
  ): Promise<Requisition> => {
    const res = await apiRequest<unknown>({
      url: `/department/heads/requisitions/${encodeURIComponent(id)}/recall`,
      method: "POST",
      data: { note: reason, reason },
    });
    return unwrapEntity<Requisition>(res);
  },

  /** Confirm collection of issued items. */
  confirmCollection: async (sivId: string): Promise<void> => {
    await apiRequest({
      url: `/stores/sivs/${encodeURIComponent(sivId)}/confirm-collection`,
      method: "POST",
    });
  },
};
