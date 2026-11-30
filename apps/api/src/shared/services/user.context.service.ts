import { prisma } from "../../lib/prisma";

import { HttpError } from "../errors/http.errors";
import type {
  AuthenticatedUser,
  DepartmentRequestContext,
  UserDepartmentContext,
} from "../types/auth";

/**
 * Resolves the authenticated user's department context.
 *
 * A user belongs to at most one department through `User.departmentId`.
 * Department leadership is determined by `Department.headId`.
 *
 * This function uses the verified `user.id`; it never trusts a client-supplied
 * `userId` as the identity of the caller.
 *
 * @param user - Authenticated principal from `request.user`.
 * @returns Department context, or `null` when the user has no department.
 */
export async function resolveUserDepartmentContext(
  user: AuthenticatedUser,
): Promise<UserDepartmentContext | null> {
  const departmentUser = await prisma.user.findUnique({
    where: {
      id: user.id,
    },
    select: {
      id: true,
      status: true,
      deletedAt: true,
      departmentId: true,
      department: {
        select: {
          id: true,
          name: true,
          status: true,
          deletedAt: true,
          headId: true,
        },
      },
    },
  });

  if (
    !departmentUser ||
    departmentUser.status !== "ACTIVE" ||
    departmentUser.deletedAt !== null ||
    !departmentUser.department ||
    departmentUser.department.status !== "ACTIVE" ||
    departmentUser.department.deletedAt !== null
  ) {
    return null;
  }

  return {
    departmentId: departmentUser.department.id,
    departmentName: departmentUser.department.name,
    isDepartmentHead: departmentUser.department.headId === user.id,
  };
}

/**
 * Resolves context for a request that targets a specific department.
 *
 * The `departmentId` is the department targeted by the request, not proof that
 * the caller belongs to it. Callers must still apply an authorization rule
 * after this context is resolved.
 *
 * @param user - Authenticated principal from `request.user`.
 * @param departmentId - Department targeted by the request.
 * @returns Department request context.
 * @throws {HttpError} When the department does not exist or is unavailable.
 */
export async function resolveDepartmentRequestContext(
  user: AuthenticatedUser,
  departmentId: string,
): Promise<DepartmentRequestContext> {
  const department = await prisma.department.findFirst({
    where: {
      id: departmentId,
      status: "ACTIVE",
      deletedAt: null,
    },
    select: {
      id: true,
      name: true,
      headId: true,
    },
  });

  if (!department) {
    throw HttpError.notFound("Department not found");
  }

  const membership = await resolveUserDepartmentContext(user);

  return {
    departmentId: department.id,
    user,
    membership,
  };
}
