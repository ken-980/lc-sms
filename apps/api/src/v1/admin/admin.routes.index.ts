import { Router } from "express";
import superAdminRoutes from "./super-admin-routes/super.admin.routes.index";
import sysAdminRoutes from "./sys-admin-routes/sys.admin.route.index";
import superAndSysAdminAuthRoute from "./shared/admin.auth.route";
import accountRouter from "../account/account.routes";
import reauthRouter from "../reauth/reauth.routes";
import departmentAdminRouter from "./departments/department.routes";
import adminUsersRouter from "./users/admin.users.routes";

const adminRouter = Router();

adminRouter.use("/super-admin", superAdminRoutes);
adminRouter.use("/sys-admin", sysAdminRoutes);

/**
 * admin auth routes for both super and sys admins
 */

adminRouter.use("/auth", superAndSysAdminAuthRoute);

adminRouter.use("/account", accountRouter);
adminRouter.use("/reauth", reauthRouter);
adminRouter.use("/departments", departmentAdminRouter);
adminRouter.use("/users", adminUsersRouter);

export default adminRouter;
