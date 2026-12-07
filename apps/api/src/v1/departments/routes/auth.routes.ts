/**
 * Reads from the global shared manager
 */
// departments/routes/auth.route.ts

import { Router } from "express";

/**
 * From global auth manager
 */
import { departmentAuthController } from "../../../shared/auth/staff.auth.controller";

const departmentAuthRoute = Router();

departmentAuthRoute.post("/login", departmentAuthController.login);

/**
 * reauth routes should be mounted here
 * /department/auth/reauth
 */

departmentAuthRoute.post("/logout", departmentAuthController.logout);
departmentAuthRoute.get("/session", departmentAuthController.getSession);

export default departmentAuthRoute;
