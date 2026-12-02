// procurement.routes.index.ts
import { Router } from "express";
import procurementStaffRoutes from "./staff/staff.routes";
import procurementHeadStaffRouter from "./head-staff/head.staff.routes";
import procurementAuthRoute from "./shared/auth.route";

const procurementRoutsIndex = Router();

/**
 * Auth routes index
 */
procurementRoutsIndex.use("auth", procurementAuthRoute);

/**
 * All junior staff routes
 */
procurementRoutsIndex.use("/staff", procurementStaffRoutes);

/**
 * All senion staff routes
 */
procurementRoutsIndex.use("/senior", procurementHeadStaffRouter);

export default procurementRoutsIndex;
