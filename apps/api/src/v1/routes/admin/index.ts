import { Router } from 'express';
import superAdminRoutes from './super-admin-routes/super.admin.routes.index';
import sysAdminRoutes from './sys-admin-routes/sys.admin.route.index';

const adminRouter = Router();

adminRouter.use('/superAdmin', superAdminRoutes);
adminRouter.use('/sysAdmin', sysAdminRoutes);

export default adminRouter;
