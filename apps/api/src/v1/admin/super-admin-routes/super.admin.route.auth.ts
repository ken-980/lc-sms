import { Router } from "express";



const superAdminAuthRoutes = Router();

// superAdmin/auth/login
superAdminAuthRoutes.post("/login", (req, res) => {
    res.send("Super admin auth route hit");
})

export default superAdminAuthRoutes;


