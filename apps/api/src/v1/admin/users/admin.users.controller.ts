/**
 * @file Controller for admin user management endpoints.
 */
import type { Request, Response } from "express";
import { HttpError } from "../../../shared/errors/http.errors";
import { sendCreated, sendOk } from "../../../shared/http/respond";
import {
  adminResetPasswordSchema,
  assignRolesSchema,
  createUserSchema,
  setUserStatusSchema,
  updateUserSchema,
} from "./admin.users.schema";
import { adminUsersService } from "./admin.users.service";

function requireParamId(req: Request): string {
  const id = String(req.params.id ?? "");
  if (!id) {
    throw HttpError.badRequest("User ID is required.");
  }
  return id;
}

export const adminUsersController = {
  async list(req: Request, res: Response): Promise<void> {
    const data = await adminUsersService.listUsers({
      search:
        typeof req.query.search === "string" ? req.query.search : undefined,
      status:
        typeof req.query.status === "string" ? req.query.status : undefined,
      departmentId:
        typeof req.query.departmentId === "string"
          ? req.query.departmentId
          : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
    });
    sendOk(res, data);
  },

  async getById(req: Request, res: Response): Promise<void> {
    const id = requireParamId(req);
    const user = await adminUsersService.getUserById(id);
    sendOk(res, { user });
  },

  async create(req: Request, res: Response): Promise<void> {
    const input = createUserSchema.parse(req.body);
    const user = await adminUsersService.createUser({ req, input });
    sendCreated(res, { user });
  },

  async update(req: Request, res: Response): Promise<void> {
    const targetUserId = requireParamId(req);
    const input = updateUserSchema.parse(req.body);
    const user = await adminUsersService.updateUser({
      req,
      targetUserId,
      input,
    });
    sendOk(res, { user });
  },

  async assignRoles(req: Request, res: Response): Promise<void> {
    const targetUserId = requireParamId(req);
    const input = assignRolesSchema.parse(req.body);
    const data = await adminUsersService.assignRoles({
      req,
      targetUserId,
      input,
    });
    sendOk(res, data);
  },

  async setStatus(req: Request, res: Response): Promise<void> {
    const targetUserId = requireParamId(req);
    const input = setUserStatusSchema.parse(req.body);
    const user = await adminUsersService.setUserStatus({
      req,
      targetUserId,
      input,
    });
    sendOk(res, { user });
  },

  async resetPassword(req: Request, res: Response): Promise<void> {
    const targetUserId = requireParamId(req);
    const input = adminResetPasswordSchema.parse(req.body);
    const data = await adminUsersService.resetUserPassword({
      req,
      targetUserId,
      input,
    });
    sendOk(res, data);
  },

  async unlock(req: Request, res: Response): Promise<void> {
    const targetUserId = requireParamId(req);
    const data = await adminUsersService.unlockUser({ req, targetUserId });
    sendOk(res, data);
  },

  async resetMfa(req: Request, res: Response): Promise<void> {
    const targetUserId = requireParamId(req);
    const data = await adminUsersService.resetUserMfa({ req, targetUserId });
    sendOk(res, data);
  },

  async revokeSessions(req: Request, res: Response): Promise<void> {
    const targetUserId = requireParamId(req);
    const data = await adminUsersService.revokeUserSessions({
      req,
      targetUserId,
    });
    sendOk(res, data);
  },
};
