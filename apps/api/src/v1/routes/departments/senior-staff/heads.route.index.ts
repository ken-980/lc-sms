import { Router } from "express";
import departmentHeadAuthRoute from "./head.route.auth";


const headsRoutes = Router();



// /departmentHeads/auth
headsRoutes.use("/auth", departmentHeadAuthRoute)

// department heads requisitions 
// /departmentHeads/requisitions
// departmentHeadRoute.use("requisition", departmentHeadRequisitions)

export default headsRoutes;
