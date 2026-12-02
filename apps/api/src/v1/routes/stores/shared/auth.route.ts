import { Router } from "express";

import { storeAuthController } from "../../../../shared/auth/staff.auth.controller";

const storesAuthRoute = Router();

storesAuthRoute.post("/login", storeAuthController.login);
storesAuthRoute.post("/logout", storeAuthController.logout);
storesAuthRoute.get("/session", storeAuthController.getSession);

export default storesAuthRoute;
