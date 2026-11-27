

import { Router } from 'express';
import headsRoutes from './heads/heads.route.index';
import staffsRoutes from './staffs/staff.routes.index';

const departmentRouter = Router();

departmentRouter.use('/heads', headsRoutes);
departmentRouter.use('/staffs', staffsRoutes);

export default departmentRouter;
