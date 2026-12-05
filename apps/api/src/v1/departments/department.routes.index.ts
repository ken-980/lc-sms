/**
 * @file Department mini-app router index.
 * Applies independent department session/portal guards after public `/auth` routes.
 */
import { Router } from "express";
import headsRoutes from "./routes/department.head.routes";
import staffsRoutes from "./routes/department.staff.routes";
import departmentAuthRoute from "./routes/auth.routes";
import {
  requireDepartmentAccess,
  requireDepartmentRole,
} from "./middleware/department.guards";

const departmentRouter = Router();

// Public/session auth endpoints for the department portal
departmentRouter.use("/auth", departmentAuthRoute);

// All subsequent routes require an active, full-session Department user
departmentRouter.use(requireDepartmentAccess);

// Department Head exclusive routes (approvals, rejections, department-wide oversight)
departmentRouter.use(
  "/heads",
  requireDepartmentRole("DEPARTMENT_HEAD"),
  headsRoutes,
);

// Department Staff & Head operational routes (own requisitions, catalogue, returns)
departmentRouter.use(
  "/staffs",
  requireDepartmentRole("DEPARTMENT_STAFF", "DEPARTMENT_HEAD"),
  staffsRoutes,
);

export default departmentRouter;
