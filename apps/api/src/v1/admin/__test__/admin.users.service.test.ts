import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  findDepartment: vi.fn(),
  findStation: vi.fn(),
  findRoles: vi.fn(),
  transaction: vi.fn(),
  updateUser: vi.fn(),
  updateRoles: vi.fn(),
  createRole: vi.fn(),
  record: vi.fn(),
  destroyUserSessions: vi.fn(),
}));

vi.mock("../../../lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.findUser },
    department: { findUnique: mocks.findDepartment },
    station: { findUnique: mocks.findStation },
    role: { findMany: mocks.findRoles },
    $transaction: mocks.transaction,
  },
}));

vi.mock("../../../shared/audit/audit.service", () => ({
  getRequestMeta: () => ({ actorId: "admin-id" }),
  record: mocks.record,
}));

vi.mock("../../../shared/audit/audit.types", () => ({
  AuditAction: { ROLE_ASSIGN: "ROLE_ASSIGN" },
  AuditModule: { ROLES: "ROLES" },
  AuditResult: { SUCCESS: "SUCCESS" },
}));

vi.mock("../../../shared/services/session.store.service", () => ({
  destroyUserSessions: mocks.destroyUserSessions,
}));

import { adminUsersService } from "../users/admin.users.service";
import { assignRolesSchema } from "../users/admin.users.schema";

describe("adminUsersService.assignRoles", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUser.mockResolvedValue({
      id: "user-id",
      username: "staff",
      departmentId: null,
      stationId: null,
      deletedAt: null,
      userRoles: [],
    });
    mocks.findDepartment.mockResolvedValue({
      id: "f511d74a-f863-4d34-8d20-67a0df8f7224",
      status: "ACTIVE",
      deletedAt: null,
    });
    mocks.findStation.mockResolvedValue({
      id: "4054a2ee-b7fa-4da7-b07e-1fbbec82492c",
      isActive: true,
    });
    mocks.findRoles.mockResolvedValue([
      { id: "role-id", code: "SENIOR_STORE_KEEPER", isPrivileged: false },
    ]);
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        user: { update: mocks.updateUser },
        userRole: {
          updateMany: mocks.updateRoles,
          create: mocks.createRole,
        },
      }),
    );
    mocks.updateUser.mockResolvedValue({});
    mocks.updateRoles.mockResolvedValue({});
    mocks.createRole.mockResolvedValue({});
    mocks.record.mockResolvedValue(undefined);
    mocks.destroyUserSessions.mockResolvedValue(undefined);
  });

  it("persists submitted department and station assignments with the role replacement", async () => {
    const input = assignRolesSchema.parse({
      roleCodes: ["SENIOR_STORE_KEEPER"],
      departmentId: "f511d74a-f863-4d34-8d20-67a0df8f7224",
      stationId: "4054a2ee-b7fa-4da7-b07e-1fbbec82492c",
    });

    await adminUsersService.assignRoles({
      req: {} as never,
      targetUserId: "user-id",
      input,
    });

    expect(mocks.updateUser).toHaveBeenCalledWith({
      where: { id: "user-id" },
      data: {
        departmentId: "f511d74a-f863-4d34-8d20-67a0df8f7224",
        stationId: "4054a2ee-b7fa-4da7-b07e-1fbbec82492c",
      },
    });
  });
});
