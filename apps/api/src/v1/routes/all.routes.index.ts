// all.routes.index.ts
import { Router } from "express";
import adminRoutes from "../admin/admin.routes.index";
import departmentRoutes from "../departments/department.routes.index";
import {
  getCsrfToken,
  verifyCsrfToken,
} from "../middleware/general/csrf.middleware";
import storesRoutesIndex from "../stores/stores.routes.index";
import { loadSession } from "../../shared/middleware/load.session";
import procurementRoutsIndex from "../procurement/procurement.routes.index.";
import notificationRouter from "../notification/notification.routes";
import accountRouter from "../account/account.routes";
import reauthRouter from "../reauth/auth.routes";
import departmentAdminRouter from "../admin/department/department.routes";
import adminUsersRouter from "../admin/users/admin.users.routes";

const v1Router = Router();

// csrf token
v1Router.get("/csrf", getCsrfToken);

v1Router.use(verifyCsrfToken);
v1Router.use(loadSession);

/**
 * All admin routes
 */
v1Router.use("/admin", adminRoutes);

/**
 * All department routes
 */

v1Router.use("/department", departmentRoutes);

v1Router.use("/account", accountRouter);
v1Router.use("/auth", reauthRouter);
v1Router.use("/admin/departments", departmentAdminRouter);
v1Router.use("/admin/users", adminUsersRouter);

/**
 * Notifications route
 */
v1Router.use("/notifications", notificationRouter);

/**
 * Procurements routes
 *
 */

v1Router.use("/procurement", procurementRoutsIndex);

/**
 * stores routes
 * stores is also a department
 */
v1Router.use("/stores", storesRoutesIndex);

export default v1Router;
