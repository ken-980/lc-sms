import { Router } from 'express';
import adminRoutes from './admin';
import departmentRoutes from './department';

const v1Router = Router();

v1Router.use('/admin', adminRoutes);
v1Router.use('/department', departmentRoutes);

export default v1Router;
