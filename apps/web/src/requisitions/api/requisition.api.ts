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

export const requisitionApi = {
  /** Search active items in the item master (excludes quantities for requesters). */
  searchItems: async (query: string): Promise<ItemMaster[]> => {
    const res = await apiRequest<{ data: ItemMaster[] }>({
      url: `/api/v1/items/search?q=${encodeURIComponent(query)}`,
      method: "GET",
    });
    return res.data;
  },

  /** Get list of department requisitions. */
  getMyRequisitions: async (): Promise<Requisition[]> => {
    const res = await apiRequest<{ data: Requisition[] }>({
      url: "/api/v1/department/requisitions",
      method: "GET",
    });
    return res.data;
  },

  /** Get single requisition by ID. */
  getRequisitionById: async (id: string): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: `/api/v1/department/requisitions/${id}`,
      method: "GET",
    });
    return res.data;
  },

  /** Create a new draft requisition. */
  createDraft: async (data: {
    purpose: string;
    requiredDate: string;
    items: RequisitionItemInput[];
  }): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: "/api/v1/department/requisitions",
      method: "POST",
      data,
    });
    return res.data;
  },

  /** Update an existing draft or returned requisition. */
  updateDraft: async (
    id: string,
    data: {
      purpose: string;
      requiredDate: string;
      items: RequisitionItemInput[];
    },
  ): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: `/api/v1/department/requisitions/${id}`,
      method: "PUT",
      data,
    });
    return res.data;
  },

  /** Submit requisition to Department Head. */
  submitRequisition: async (id: string): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: `/api/v1/department/requisitions/${id}/submit`,
      method: "POST",
    });
    return res.data;
  },

  /** Approve requisition (Department Head). */
  approveRequisition: async (id: string): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: `/api/v1/department/requisitions/${id}/approve`,
      method: "POST",
    });
    return res.data;
  },

  /** Return requisition to staff with feedback note (Department Head). */
  returnRequisition: async (id: string, note: string): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: `/api/v1/department/requisitions/${id}/return`,
      method: "POST",
      data: { note },
    });
    return res.data;
  },

  /** Reject requisition with reason (Department Head). */
  rejectRequisition: async (
    id: string,
    reason: string,
  ): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: `/api/v1/department/requisitions/${id}/reject`,
      method: "POST",
      data: { reason },
    });
    return res.data;
  },

  /** Post approved requisition directly to Stores (Head or Staff depending on workflow). */
  postToStore: async (id: string): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: `/api/v1/department/requisitions/${id}/post-to-store`,
      method: "POST",
    });
    return res.data;
  },

  /** Cancel a requisition. */
  cancelRequisition: async (
    id: string,
    reason: string,
  ): Promise<Requisition> => {
    const res = await apiRequest<{ data: Requisition }>({
      url: `/api/v1/department/requisitions/${id}/cancel`,
      method: "POST",
      data: { reason },
    });
    return res.data;
  },

  /** Confirm collection of issued items. */
  confirmCollection: async (sivId: string): Promise<void> => {
    await apiRequest({
      url: `/api/v1/stores/sivs/${sivId}/confirm-collection`,
      method: "POST",
    });
  },
};
