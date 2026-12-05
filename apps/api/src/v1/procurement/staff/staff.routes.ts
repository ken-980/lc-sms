import { Router } from "express";

const procurementStaffRoutes = Router();

procurementStaffRoutes.get("/staffRoutesIndex", (req, res) => {
  res.send("procurement staff index");
});

export default procurementStaffRoutes;
