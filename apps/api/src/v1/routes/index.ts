import { Router } from 'express';
import adminRoutes from './admin';
import departmentRoutes from './department';
import { getCsrfToken, verifyCsrfToken } from '../middleware/general/csrf.middleware';

const v1Router = Router();


// csrf token
v1Router.get("/csrf", getCsrfToken);

v1Router.use(verifyCsrfToken);

v1Router.use('/admin', adminRoutes);
v1Router.use('/department', departmentRoutes);

export default v1Router;
