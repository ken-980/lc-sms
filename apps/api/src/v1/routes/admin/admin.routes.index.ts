import { Router } from "express";
import superAdminRoutes from "./super-admin-routes/super.admin.routes.index";
import sysAdminRoutes from "./sys-admin-routes/sys.admin.route.index";
import superAndSysAdminAuthRoute from "./shared/admin.auth.route";

const adminRouter = Router();

adminRouter.use("/super-admin", superAdminRoutes);
adminRouter.use("/sys-admin", sysAdminRoutes);

// app.use("/api/admin", requireValidSession, adminRouter);
// app.use("/api/departments", requireValidSession, departmentRouter);
// app.use("/api/stores", requireValidSession, storesRouter);

/**
 * admin auth routes for both super and sys admins
 */

adminRouter.use("/auth", superAndSysAdminAuthRoute);

export default adminRouter;
