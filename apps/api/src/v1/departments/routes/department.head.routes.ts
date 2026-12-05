import { Router } from "express";

const headsRoutes = Router();

/**
 * Department head routes endpoint only
 */

headsRoutes.get("/head", (req, res) => {
  res.send("deapartmend head routes");
});
export default headsRoutes;
