import { Router } from "express";

const staffAutthRoutes = Router();

// /department-staff/auth/login
staffAutthRoutes.post("/login", (req, res) => {
    res.send("staff login")
})


export default staffAutthRoutes;