import { Router } from 'express';
import sysAdminAuthRoutes from './sys.admin.route.auth';

const superAdminRouter = Router();

// /sys-admin/auth
superAdminRouter.use('/auth', sysAdminAuthRoutes);

export default superAdminRouter;
