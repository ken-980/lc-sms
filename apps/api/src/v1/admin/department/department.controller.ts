import {
  createDepartmentSchema,
  updateDepartmentSchema,
} from "./department.schema";
/**
 * @file Controller for department management routes.
 */
import type { Request, Response } from "express";
import { HttpError } from "../../../shared/errors/http.errors";
import { sendCreated, sendOk } from "../../../shared/http/respond";
import { departmentService } from "./department.service";

export const departmentController = {
  async list(req: Request, res: Response): Promise<void> {
    const includeInactive = req.query.includeInactive === "true";
    const departments =
      await departmentService.listDepartments(includeInactive);
    sendOk(res, { departments });
  },

  async getById(req: Request, res: Response): Promise<void> {
    const departmentId = String(req.params.id ?? "");
    if (!departmentId) {
      throw HttpError.badRequest("Department ID is required.");
    }
    const department = await departmentService.getDepartmentById(departmentId);
    sendOk(res, { department });
  },

  async create(req: Request, res: Response): Promise<void> {
    const input = createDepartmentSchema.parse(req.body);
    const department = await departmentService.createDepartment({ req, input });
    sendCreated(res, { department });
  },

  async update(req: Request, res: Response): Promise<void> {
    const departmentId = String(req.params.id ?? "");
    if (!departmentId) {
      throw HttpError.badRequest("Department ID is required.");
    }
    const input = updateDepartmentSchema.parse(req.body);
    const department = await departmentService.updateDepartment({
      req,
      departmentId,
      input,
    });
    sendOk(res, { department });
  },
};
