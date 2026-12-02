import { Router } from 'express';
import staffAutthRoutes from './staff.route.auth';

const staffRoutes = Router();

// /department-staff/auth
staffRoutes.use("/auth", staffAutthRoutes);

export default staffRoutes