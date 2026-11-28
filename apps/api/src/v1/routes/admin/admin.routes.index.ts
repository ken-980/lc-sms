import { Router } from "express";
import superAdminRoutes from "./super-admin-routes/super.admin.routes.index";
import sysAdminRoutes from "./sys-admin-routes/sys.admin.route.index";

const adminRouter = Router();

adminRouter.use("/super-admin", superAdminRoutes);
adminRouter.use("/sys-admin", sysAdminRoutes);

export default adminRouter;
