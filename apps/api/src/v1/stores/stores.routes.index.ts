/**
 * All stores routes (including junior staff)
 */

import { Router } from "express";
import storesSeniorStaffRouter from "./routes/headStaff.routes";
import storesJuniorStaffRouter from "./routes/staff.routes.index";
import storesAuthRoute from "./routes/auth.route";
import sivRouter from "./routes/siv.routes";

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

// storesRoutesIndex.use(itemLedgerRouter);

storesRoutesIndex.use(sivRouter);

export default storesRoutesIndex;
