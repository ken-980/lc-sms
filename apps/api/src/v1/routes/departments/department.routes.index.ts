import { Router } from "express";
import headsRoutes from "./senior-staff/heads.route.index";
import staffsRoutes from "./staff/staff.routes.index";
import departmentAuthRoute from "./shared/auth.routes";

const departmentRouter = Router();

departmentRouter.use("/auth", departmentAuthRoute);

departmentRouter.use("/heads", headsRoutes);

departmentRouter.use("/staffs", staffsRoutes);

export default departmentRouter;
