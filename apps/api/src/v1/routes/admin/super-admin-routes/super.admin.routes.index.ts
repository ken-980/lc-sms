import { Router } from 'express';
import superAdminAuthRoutes from './super.admin.route.auth';

const superAdminRouter = Router();

// /superAdmin/auth
superAdminRouter.use('/auth', superAdminAuthRoutes);

export default superAdminRouter;
