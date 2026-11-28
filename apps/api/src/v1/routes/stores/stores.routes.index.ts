/**
 * All stores routes (including junior staff)
 */

import { Router } from "express";
import storesSeniorStaffRouter from "./store-senior-staff/stores.senior.staff.route.index";
import storesJuniorStaffRouter from "./staff/stores.junior.staff.routes.index";

const storesRoutesIndex = Router();

/**
 * Stores Senior staff request path
 *
 */

/**
 * request path: /senior-staff
 */
storesRoutesIndex.use("/senior-staff", storesSeniorStaffRouter);

/**
 * Stores Junior staff request path
 */

/**
 * request path: /junior-staff
 */
storesRoutesIndex.use("/junior-staff", storesJuniorStaffRouter);

export default storesRoutesIndex;
