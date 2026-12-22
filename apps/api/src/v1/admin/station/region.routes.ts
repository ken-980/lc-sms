import { Router } from "express";
import { sendOk } from "../../../shared/http/respond";
// import { requirePermission } from "../middleware";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { listRegions } from "./region.service";

export const regionRouter = Router();

regionRouter.get(
  "/regions",
  requirePermission("station:read"),
  async (_req, res, next) => {
    try {
      const regions = await listRegions();
      return sendOk(res, { data: regions });
    } catch (err) {
      return next(err);
    }
  },
);
