import { Router } from "express";
import headsRoutes from "./departments-senior-staff/heads.route.index";
import staffsRoutes from "./staffs/staff.routes.index";

const departmentRouter = Router();

departmentRouter.use("/heads", headsRoutes);
departmentRouter.use("/staffs", staffsRoutes);

export default departmentRouter;
