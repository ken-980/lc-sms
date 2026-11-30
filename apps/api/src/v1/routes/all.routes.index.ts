import { Router } from "express";
import adminRoutes from "./admin/admin.routes.index";
import departmentRoutes from "./departments/department.routes.index";
import {
  getCsrfToken,
  verifyCsrfToken,
} from "../middleware/general/csrf.middleware";
import storesRoutesIndex from "./stores/stores.routes.index";
import { loadSession } from "../../shared/middleware/load.session";

const v1Router = Router();

// csrf token
v1Router.get("/csrf", getCsrfToken);

v1Router.use(verifyCsrfToken);
v1Router.use(loadSession);

v1Router.use("/admin", adminRoutes);
v1Router.use("/department", departmentRoutes);

/**
 * stores routes
 * stores is also a department
 */
v1Router.use("/stores", storesRoutesIndex);

export default v1Router;
