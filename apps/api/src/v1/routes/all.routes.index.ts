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
import reauthRouter from "../reauth/reauth.routes";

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

/**
 * Reauth routes
 */
v1Router.use("/auth", reauthRouter);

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
