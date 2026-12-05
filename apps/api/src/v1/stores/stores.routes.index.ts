/**
 * All stores routes (including junior staff)
 */

import { Router } from "express";
import storesSeniorStaffRouter from "./routes/headStaff.routes";
import storesJuniorStaffRouter from "./routes/juniorStaff.routes.index";
import storesAuthRoute from "./routes/auth.route";

const storesRoutesIndex = Router();

/**
 * Stores Senior staff request path
 */

storesRoutesIndex.use("/auth", storesAuthRoute);

/**
 * request path: /senior-staff
 */
storesRoutesIndex.use("/senior-staff", storesSeniorStaffRouter);

/**
 * request path: /junior-staff
 */
storesRoutesIndex.use("/junior-staff", storesJuniorStaffRouter);

export default storesRoutesIndex;
