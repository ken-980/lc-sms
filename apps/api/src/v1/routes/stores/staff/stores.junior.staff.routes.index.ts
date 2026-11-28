/**
 * stores junior staff routes
 */

import { Router } from "express";
import storesJuniorStaffAuthRoutes from "./stores.junior.staff.routes.auth";

const storesJuniorStaffRouter = Router();

/**
 * request path: stores-junior/auth
 */
storesJuniorStaffRouter.use("/auth", storesJuniorStaffAuthRoutes);

export default storesJuniorStaffRouter;
