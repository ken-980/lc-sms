// procurement/shared/auth.route.ts
import { Router } from "express";

import { procurementAuthController } from "../../../../shared/auth/staff.auth.controller";

const procurementAuthRoute = Router();

procurementAuthRoute.post("/login", procurementAuthController.login);
procurementAuthRoute.post("/logout", procurementAuthController.logout);
procurementAuthRoute.get("/session", procurementAuthController.getSession);

export default procurementAuthRoute;
