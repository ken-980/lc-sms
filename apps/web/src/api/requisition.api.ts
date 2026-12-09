/**
 * @file Typed API client for Requisitions, SIVs, Items, and Re-authentication.
 */

import { apiRequest } from "@/lib/api";
import type { Requisition } from "@/requisitions/types/requisition.types";

export interface Siv {
  id: string;
  [key: string]: unknown;
}

export const requisitionsApi = {
  // Re-authentication (required within 5 mins before any signing action)
  reauthenticate: (payload: { password: string; otp?: string }) =>
    apiRequest({ url: "/auth/reauthenticate", method: "POST", data: payload }),

  // Item Search (for Wizard)
  // api in public
  searchItems: (query: string) =>
    apiRequest({
      url: `/items/search?q=${encodeURIComponent(query)}`,
      method: "GET",
    }),

  // Department Staff & Head Requisitions
  listRequisitions: (scope: "mine" | "approvals" = "mine", status?: string) => {
    const params = new URLSearchParams({ scope });
    if (status) params.set("status", status);
    return apiRequest<{ data: Requisition[] }>({
      url: `/department/staffs/requisitions?${params.toString()}`,
      method: "GET",
    });
  },
  getRequisition: (id: string) =>
    apiRequest<{ data: Requisition }>({
      url: `/department/staffs/requisitions/${id}`,
      method: "GET",
    }),
  createDraft: (payload: {
    purpose: string;
    requiredDate: string;
    items: Array<{
      itemId: string;
      quantity: number;
      worksOrderNumber?: string;
      remarks?: string;
    }>;
  }) =>
    apiRequest<{ data: Requisition }>({
      url: "/department/staffs/requisitions",
      method: "POST",
      data: payload,
    }),
  updateHeader: (
    id: string,
    payload: { purpose?: string; requiredDate?: string },
  ) =>
    apiRequest({
      url: `/department/staffs/requisitions/${id}`,
      method: "PATCH",
      data: payload,
    }),
  updateItems: (
    id: string,
    items: Array<{
      itemId: string;
      quantity: number;
      worksOrderNumber?: string;
      remarks?: string;
    }>,
  ) =>
    apiRequest<{ data: Requisition }>({
      url: `/department/staffs/requisitions/${id}/items`,
      method: "PUT",
      data: { items },
    }),
  copyRequisition: (id: string) =>
    apiRequest<{ data: Requisition }>({
      url: `/department/staffs/requisitions/${id}/copy`,
      method: "POST",
    }),
  discardDraft: (id: string) =>
    apiRequest({
      url: `/department/staffs/requisitions/${id}`,
      method: "DELETE",
    }),
  submitRequisition: (id: string) =>
    apiRequest({
      url: `/department/staffs/requisitions/${id}/submit`,
      method: "POST",
    }),

  // Department Head Exclusive Actions
  approveRequisition: (id: string) =>
    apiRequest({
      url: `/department/heads/requisitions/${id}/approve`,
      method: "POST",
    }),
  returnRequisition: (id: string, note: string) =>
    apiRequest({
      url: `/department/heads/requisitions/${id}/return`,
      method: "POST",
      data: { note },
    }),
  rejectRequisition: (id: string, note: string) =>
    apiRequest({
      url: `/department/heads/requisitions/${id}/reject`,
      method: "POST",
      data: { note },
    }),
  postToStore: (id: string) =>
    apiRequest({
      url: `/department/heads/requisitions/${id}/post-to-store`,
      method: "POST",
    }),
  recallRequisition: (id: string, note: string) =>
    apiRequest({
      url: `/department/heads/requisitions/${id}/recall`,
      method: "POST",
      data: { note },
    }),

  // Collection Confirmation (Staff & Head)
  confirmCollection: (id: string) =>
    apiRequest({
      url: `/stores/requisitions/${id}/confirm-collection`,
      method: "POST",
    }),
  confirmCollectionOnBehalf: (id: string, note: string) =>
    apiRequest({
      url: `/stores/requisitions/${id}/confirm-collection-on-behalf`,
      method: "POST",
      data: { note },
    }),
  reportProblem: (id: string, note: string) =>
    apiRequest({
      url: `/stores/requisitions/${id}/report-problem`,
      method: "POST",
      data: { note },
    }),
};

export const storesApi = {
  getQueue: () =>
    apiRequest<{ data: Requisition[] }>({
      url: "/stores/requisitions/queue",
      method: "GET",
    }),
  startProcessing: (requisitionId: string) =>
    apiRequest<{ data: Siv }>({
      url: `/stores/requisitions/${requisitionId}/start-processing`,
      method: "POST",
    }),
  listSivs: (status?: string) => {
    const query = status ? `?status=${encodeURIComponent(status)}` : "";
    return apiRequest<{ data: Siv[] }>({
      url: `/stores/sivs${query}`,
      method: "GET",
    });
  },
  getSiv: (id: string) =>
    apiRequest<{ data: Siv }>({
      url: `/stores/sivs/${id}`,
      method: "GET",
    }),
  updateSivLine: (
    sivItemId: string,
    payload: {
      quantityIssued: number;
      shortfallReason?:
        | "NOT_IN_STOCK"
        | "INSUFFICIENT_STOCK"
        | "CANNOT_FULFIL"
        | "OTHER";
      notes?: string;
    },
  ) =>
    apiRequest({
      url: `/stores/siv-items/${sivItemId}`,
      method: "PUT",
      data: payload,
    }),
  submitSiv: (id: string) =>
    apiRequest<{ data: Siv }>({
      url: `/stores/sivs/${id}/submit`,
      method: "POST",
    }),
  countersignSiv: (id: string) =>
    apiRequest({ url: `/stores/sivs/${id}/countersign`, method: "POST" }),
};
