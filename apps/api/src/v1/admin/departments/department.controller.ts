/**
 * @file Controller for department management routes.
 */
import type { Request, Response } from "express";
import { z } from "zod";
import { prisma } from "../../../lib/prisma";
import { HttpError } from "../../../shared/errors/http.errors";
import { sendCreated, sendOk } from "../../../shared/http/respond";
import {
  createDepartmentSchema,
  updateDepartmentSchema,
} from "./department.schema";
import { departmentService } from "./department.service";

const departmentIdSchema = z
  .string()
  .trim()
  .uuid("Invalid department ID format.");

function parseDepartmentId(rawId: unknown): string {
  const parsed = departmentIdSchema.safeParse(rawId);
  if (!parsed.success) {
    throw HttpError.badRequest("Invalid department ID format.");
  }
  return parsed.data;
}

export const departmentController = {
  async list(req: Request, res: Response): Promise<void> {
    const includeInactive = req.query.includeInactive === "true";
    const departments =
      await departmentService.listDepartments(includeInactive);
    sendOk(res, { departments });
  },

  async listStations(_req: Request, res: Response): Promise<void> {
    const stations = await prisma.station.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, isActive: true },
    });
    sendOk(res, { stations });
  },

  async getById(req: Request, res: Response): Promise<void> {
    const departmentId = parseDepartmentId(req.params.id);
    const department = await departmentService.getDepartmentById(departmentId);
    sendOk(res, { department });
  },

  async create(req: Request, res: Response): Promise<void> {
    const input = createDepartmentSchema.parse(req.body);
    const department = await departmentService.createDepartment({ req, input });
    sendCreated(res, { department });
  },

  async update(req: Request, res: Response): Promise<void> {
    const departmentId = parseDepartmentId(req.params.id);
    const input = updateDepartmentSchema.parse(req.body);
    const department = await departmentService.updateDepartment({
      req,
      departmentId,
      input,
    });
    sendOk(res, { department });
  },
};
