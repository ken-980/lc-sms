import { Router } from "express";

const storesSeniorStaffAuthRoutes = Router();

/**
 * request path: /auth/login
 */
storesSeniorStaffAuthRoutes.post("/login", (req, res) => {
  res.send("Stores head");
});

export default storesSeniorStaffAuthRoutes;
