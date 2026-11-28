/**
 * stores senior staff routes
 */

import { Router } from "express";
import storesSeniorStaffAuthRoutes from "./stores.senior.staff.auth.routes";

const storesSeniorStaffRouter = Router();

/**
 * request path: stores-senior/auth
 */
storesSeniorStaffRouter.use("/auth", storesSeniorStaffAuthRoutes);

export default storesSeniorStaffRouter;
