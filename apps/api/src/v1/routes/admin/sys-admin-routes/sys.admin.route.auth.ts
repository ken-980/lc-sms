
import { Router } from "express";



const sysAdminAuthRoutes = Router();

// sysAdmin/auth/login
sysAdminAuthRoutes.post("/login", (req, res) => {
    res.send("Sys admin auth route hit");
})

export default sysAdminAuthRoutes;


