import { Router } from "express";

const storesJuniorStaffAuthRoutes = Router();

/**
 * request path: /auth/login
 */
storesJuniorStaffAuthRoutes.post("/login", (req, res) => {
  res.send("Stores junior staff route");
});

export default storesJuniorStaffAuthRoutes;
