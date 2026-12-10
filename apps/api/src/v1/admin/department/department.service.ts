/**
 * @file Service layer for department creation, updates, head assignment, and
 * activation/deactivation with transactional audit logging.
 */
import type { Request } from "express";
import { prisma } from "../../../lib/prisma";
import { diffValues } from "../../../shared/audit/audit.sanitize";
import { getRequestMeta, record } from "../../../shared/audit/audit.service";
import {
  AuditAction,
  AuditModule,
  AuditResult,
} from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
} from "./department.schema";

async function validateHeadUser(headId: string | null | undefined) {
  if (!headId) return null;

  const head = await prisma.user.findUnique({
    where: { id: headId },
    select: {
      id: true,
      username: true,
      fullName: true,
      status: true,
      deletedAt: true,
    },
  });

  if (!head || head.deletedAt || head.status !== "ACTIVE") {
    throw HttpError.badRequest(
      "Department head must reference an active, non-deleted user.",
      { code: ErrorCode.INVALID_REFERENCE },
    );
  }

  return head;
}

export const departmentService = {
  async listDepartments(includeInactive = false) {
    return prisma.department.findMany({
      where: includeInactive
        ? { deletedAt: null }
        : { status: "ACTIVE", deletedAt: null },
      orderBy: { name: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        headId: true,
        head: {
          select: {
            id: true,
            username: true,
            fullName: true,
            email: true,
          },
        },
        _count: {
          select: { members: { where: { deletedAt: null } } },
        },
        createdAt: true,
        updatedAt: true,
      },
    });
  },

  async getDepartmentById(departmentId: string) {
    const dept = await prisma.department.findUnique({
      where: { id: departmentId },
      select: {
        id: true,
        code: true,
        name: true,
        status: true,
        headId: true,
        head: {
          select: {
            id: true,
            username: true,
            fullName: true,
            email: true,
          },
        },
        members: {
          where: { deletedAt: null },
          select: {
            id: true,
            username: true,
            fullName: true,
            email: true,
            status: true,
          },
        },
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!dept) {
      throw HttpError.notFound("Department not found.");
    }

    return dept;
  },

  async createDepartment(params: {
    req: Request;
    input: CreateDepartmentInput;
  }) {
    const { req, input } = params;

    const existing = await prisma.department.findFirst({
      where: {
        OR: [
          { code: { equals: input.code, mode: "insensitive" } },
          { name: { equals: input.name, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    });

    if (existing) {
      throw HttpError.conflict(
        "A department with this code or name already exists.",
      );
    }

    await validateHeadUser(input.headId);

    const meta = getRequestMeta(req);
    if (!req.user) {
      throw HttpError.unauthorized();
    }
    return prisma.$transaction(async (tx) => {
      const created = await tx.department.create({
        data: {
          code: input.code,
          name: input.name,
          headId: input.headId ?? null,
          status: "ACTIVE",
          createdById: req.user!.id,
        },
        select: {
          id: true,
          code: true,
          name: true,
          status: true,
          headId: true,
          createdAt: true,
        },
      });

      await record(
        {
          ...meta,
          action: AuditAction.CREATE,
          module: AuditModule.DEPARTMENT,
          recordType: "Department",
          recordId: created.id,
          newValues: created,
          result: AuditResult.SUCCESS,
        },
        tx,
      );

      return created;
    });
  },

  async updateDepartment(params: {
    req: Request;
    departmentId: string;
    input: UpdateDepartmentInput;
  }) {
    const { req, departmentId, input } = params;
    const existing = await prisma.department.findUnique({
      where: { id: departmentId },
      select: {
        id: true,
        code: true,
        name: true,
        headId: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing) {
      throw HttpError.notFound("Department not found.");
    }

    if (input.headId !== undefined && input.headId !== null) {
      await validateHeadUser(input.headId);
    }

    if (input.name && input.name !== existing.name) {
      const duplicateName = await prisma.department.findFirst({
        where: {
          name: { equals: input.name, mode: "insensitive" },
          id: { not: existing.id },
        },
        select: { id: true },
      });
      if (duplicateName) {
        throw HttpError.conflict("A department with this name already exists.");
      }
    }

    const nextName = input.name ?? existing.name;
    const nextHeadId =
      input.headId !== undefined ? input.headId : existing.headId;
    const nextStatus =
      input.isActive !== undefined
        ? input.isActive
          ? "ACTIVE"
          : "INACTIVE"
        : existing.status;

    const { oldValues, newValues } = diffValues(
      {
        name: existing.name,
        headId: existing.headId,
        isActive: existing.status === "ACTIVE",
      },
      {
        name: nextName,
        headId: nextHeadId,
        isActive: nextStatus === "ACTIVE",
      },
    );

    const meta = getRequestMeta(req);
    return prisma.$transaction(async (tx) => {
      const updated = await tx.department.update({
        where: { id: existing.id },
        data: {
          name: nextName,
          headId: nextHeadId,
          status: nextStatus,
        },
        select: {
          id: true,
          code: true,
          name: true,
          headId: true,
          status: true,
          updatedAt: true,
        },
      });

      await record(
        {
          ...meta,
          action: AuditAction.UPDATE,
          module: AuditModule.DEPARTMENT,
          recordType: "Department",
          recordId: existing.id,
          oldValues,
          newValues,
          result: AuditResult.SUCCESS,
        },
        tx,
      );

      return updated;
    });
  },
};
