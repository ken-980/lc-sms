/**
 * @file admin.departments.api.ts
 * @description API wrappers for department creation, detail fetching, and head assignment.
 */
import { API_V1_PREFIX, unwrapData } from "@/lib/api";
import { requestWithReauth } from "@/lib/reauth/requestWithReauth";
import type {
  CreateDepartmentPayload,
  DepartmentDetail,
  DepartmentMember,
} from "../types/department.types";

export async function createDepartment(
  payload: CreateDepartmentPayload,
): Promise<DepartmentDetail> {
  return unwrapData<DepartmentDetail>({
    url: `${API_V1_PREFIX}/admin/departments`,
    method: "POST",
    data: {
      name: payload.name.trim(),
      shortName: payload.shortName?.trim() || null,
      code: payload.code?.trim() || null,
    },
  });
}

export async function fetchDepartmentDetail(
  departmentId: string,
): Promise<DepartmentDetail> {
  return unwrapData<DepartmentDetail>({
    url: `${API_V1_PREFIX}/admin/departments/${encodeURIComponent(departmentId)}`,
    method: "GET",
  });
}

export async function fetchDepartmentMembers(
  departmentId: string,
): Promise<DepartmentMember[]> {
  return unwrapData<DepartmentMember[]>({
    url: `${API_V1_PREFIX}/admin/departments/${encodeURIComponent(departmentId)}/members`,
    method: "GET",
  });
}

export async function assignDepartmentHead(
  departmentId: string,
  headUserId: string,
): Promise<DepartmentDetail> {
  return requestWithReauth<DepartmentDetail>({
    url: `${API_V1_PREFIX}/admin/departments/${encodeURIComponent(departmentId)}/head`,
    method: "PUT",
    data: { headUserId },
  });
}
