/**
 * @file Service layer for department creation, updates, head assignment, and
 * activation/deactivation with transactional audit logging.
 */
import type { Request } from "express";
import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { diffValues } from "../../../shared/audit/audit.sanitize";
import { getRequestMeta, record } from "../../../shared/audit/audit.service";
import {
  AuditAction,
  AuditModule,
  AuditResult,
} from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import { destroyUserSessions } from "../../../shared/services/session.store.service";
import type {
  CreateDepartmentInput as CreateDepartmentBodyInput,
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

async function validateStation(stationId: string | null | undefined) {
  if (!stationId) return null;

  const station = await prisma.station.findUnique({
    where: { id: stationId },
    select: { id: true, code: true, name: true, isActive: true },
  });

  if (!station || !station.isActive) {
    throw HttpError.badRequest("Station must reference an active station.", {
      code: ErrorCode.INVALID_REFERENCE,
    });
  }

  return station;
}

const departmentSelect = {
  id: true,
  code: true,
  name: true,
  shortName: true,
  status: true,
  stationId: true,
  station: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
  headId: true,
  head: {
    select: {
      id: true,
      username: true,
      fullName: true,
      email: true,
    },
  },
  createdAt: true,
  updatedAt: true,
} as const;

type DepartmentRecord = Prisma.DepartmentGetPayload<{
  select: typeof departmentSelect;
}>;

export type DepartmentDto = Omit<DepartmentRecord, "shortName"> & {
  shortName: string | null;
};

export interface CreateDepartmentInput {
  code: string;
  name: string;
  shortName?: string | null;
  isActive?: boolean;
  headId?: string;
}

function serializeDepartment<T extends DepartmentRecord>(
  dept: T,
): Omit<T, "shortName"> & { shortName: string | null } {
  return { ...dept, shortName: dept.shortName ?? null };
}

export function toDepartmentDto(
  dept: Pick<
    DepartmentRecord,
    "id" | "code" | "name" | "shortName" | "status" | "headId"
  >,
) {
  return {
    id: dept.id,
    code: dept.code,
    name: dept.name,
    shortName: dept.shortName ?? null,
    isActive: dept.status === "ACTIVE",
    headId: dept.headId,
  };
}

export async function createDepartment(
  actorId: string,
  input: CreateDepartmentInput,
) {
  if (input.headId !== undefined) {
    throw HttpError.unprocessable(
      "Create the department first, then assign a head after it has members.",
      ErrorCode.VALIDATION_ERROR,
    );
  }

  return prisma.$transaction(async (tx) => {
    const department = await tx.department.create({
      data: {
        code: input.code,
        name: input.name,
        shortName: input.shortName ?? null,
        status: input.isActive === false ? "INACTIVE" : "ACTIVE",
        createdById: actorId,
      },
      select: {
        id: true,
        code: true,
        name: true,
        shortName: true,
        status: true,
        headId: true,
      },
    });

    await record(
      {
        actorId,
        action: "DEPARTMENT_CREATED",
        module: AuditModule.DEPARTMENT,
        recordType: "Department",
        recordId: department.id,
        newValues: {
          code: department.code,
          name: department.name,
          shortName: department.shortName,
          isActive: department.status === "ACTIVE",
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return toDepartmentDto(department);
  });
}

export const departmentService = {
  async listDepartments(includeInactive = false) {
    const departments = await prisma.department.findMany({
      where: includeInactive
        ? { deletedAt: null }
        : { status: "ACTIVE", deletedAt: null },
      orderBy: { name: "asc" },
      select: {
        ...departmentSelect,
        _count: {
          select: { members: { where: { deletedAt: null } } },
        },
      },
    });
    return departments.map(serializeDepartment);
  },

  async getDepartmentById(departmentId: string) {
    const dept = await prisma.department.findUnique({
      where: { id: departmentId },
      select: {
        ...departmentSelect,
        deletedAt: true,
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
      },
    });

    if (!dept || dept.deletedAt) {
      throw HttpError.notFound("Department not found.");
    }

    const { deletedAt: _deletedAt, ...result } = dept;
    return serializeDepartment(result);
  },

  async createDepartment(params: {
    req: Request;
    input: CreateDepartmentBodyInput;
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

    const meta = getRequestMeta(req);
    if (!req.user) {
      throw HttpError.unauthorized();
    }

    return prisma.$transaction(async (tx) => {
      const created = await tx.department.create({
        data: {
          code: input.code,
          name: input.name,
          shortName: input.shortName ?? null,
          status: input.isActive ? "ACTIVE" : "INACTIVE",
          createdById: req.user!.id,
        },
        select: departmentSelect,
      });
      const department = serializeDepartment(created);

      await record(
        {
          ...meta,
          action: AuditAction.CREATE,
          module: AuditModule.DEPARTMENT,
          recordType: "Department",
          recordId: department.id,
          newValues: department,
          result: AuditResult.SUCCESS,
        },
        tx,
      );

      return department;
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
        shortName: true,
        stationId: true,
        headId: true,
        status: true,
        deletedAt: true,
      },
    });

    if (!existing || existing.deletedAt) {
      throw HttpError.notFound("Department not found.");
    }

    if (input.headId !== undefined && input.headId !== null) {
      await validateHeadUser(input.headId);
    }

    if (input.stationId !== undefined && input.stationId !== null) {
      await validateStation(input.stationId);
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
    const nextShortName =
      input.shortName !== undefined ? input.shortName : existing.shortName;
    const nextStationId =
      input.stationId !== undefined ? input.stationId : existing.stationId;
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
        shortName: existing.shortName,
        stationId: existing.stationId,
        headId: existing.headId,
        isActive: existing.status === "ACTIVE",
      },
      {
        name: nextName,
        shortName: nextShortName,
        stationId: nextStationId,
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
          shortName: nextShortName,
          stationId: nextStationId,
          headId: nextHeadId,
          status: nextStatus,
        },
        select: departmentSelect,
      });
      const department = serializeDepartment(updated);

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

      return department;
    });
  },
};

async function revokeActiveUserRole(
  tx: Prisma.TransactionClient,
  userId: string,
  roleId: string,
  actorId: string,
  reason: string,
): Promise<void> {
  await tx.userRole.updateMany({
    where: { userId, roleId, status: "ACTIVE" },
    data: {
      status: "REVOKED",
      revokedById: actorId,
      revokedAt: new Date(),
      revokeReason: reason,
    },
  });
}

async function grantActiveUserRole(
  tx: Prisma.TransactionClient,
  userId: string,
  roleId: string,
  actorId: string,
): Promise<boolean> {
  const activeRole = await tx.userRole.findFirst({
    where: { userId, roleId, status: "ACTIVE" },
    select: { id: true },
  });
  if (activeRole) return false;

  await tx.userRole.create({
    data: {
      userId,
      roleId,
      status: "ACTIVE",
      assignedById: actorId,
    },
  });
  return true;
}

export async function assignDepartmentHead(
  actorId: string,
  departmentId: string,
  newHeadId: string,
  sessionMeta?: { sessionId?: string; ipAddress?: string; userAgent?: string },
) {
  const result = await prisma.$transaction(async (tx) => {
    const department = await tx.department.findUnique({
      where: { id: departmentId },
      select: { id: true, headId: true },
    });
    if (!department) throw HttpError.notFound("Department not found.");

    const candidate = await tx.user.findUnique({
      where: { id: newHeadId },
      select: {
        id: true,
        departmentId: true,
        status: true,
        deletedAt: true,
      },
    });
    if (
      !candidate ||
      candidate.departmentId !== departmentId ||
      candidate.status !== "ACTIVE" ||
      candidate.deletedAt !== null
    ) {
      throw HttpError.unprocessable(
        "Department head must be an active member of this department.",
        ErrorCode.VALIDATION_ERROR,
      );
    }

    const [headRole, staffRole] = await Promise.all([
      tx.role.findUniqueOrThrow({ where: { code: "DEPARTMENT_HEAD" } }),
      tx.role.findUniqueOrThrow({ where: { code: "DEPARTMENT_STAFF" } }),
    ]);

    const changedUserIds = new Set<string>();
    if (department.headId !== newHeadId) {
      if (department.headId) {
        await revokeActiveUserRole(
          tx,
          department.headId,
          headRole.id,
          actorId,
          "Department head reassigned",
        );
        await grantActiveUserRole(
          tx,
          department.headId,
          staffRole.id,
          actorId,
        );
        changedUserIds.add(department.headId);
      }

      await revokeActiveUserRole(
        tx,
        newHeadId,
        staffRole.id,
        actorId,
        "Promoted to department head",
      );
      await grantActiveUserRole(tx, newHeadId, headRole.id, actorId);
      changedUserIds.add(newHeadId);
    }

    const updated = await tx.department.update({
      where: { id: departmentId },
      data: { headId: newHeadId },
      select: {
        id: true,
        code: true,
        name: true,
        shortName: true,
        status: true,
        headId: true,
      },
    });

    await record(
      {
        actorId,
        action: "DEPARTMENT_HEAD_ASSIGNED",
        module: AuditModule.DEPARTMENT,
        recordType: "Department",
        recordId: departmentId,
        newValues: { previousHeadId: department.headId, headId: newHeadId },
        result: AuditResult.SUCCESS,
        sessionId: sessionMeta?.sessionId,
        ipAddress: sessionMeta?.ipAddress,
        userAgent: sessionMeta?.userAgent,
      },
      tx,
    );

    return { department: updated, changedUserIds: [...changedUserIds] };
  });

  await Promise.all(
    result.changedUserIds.map((userId) => destroyUserSessions(userId)),
  );
  return result.department;
}
