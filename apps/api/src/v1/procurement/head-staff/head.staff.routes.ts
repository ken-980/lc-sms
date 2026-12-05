import { Router } from "express";

const procurementHeadStaffRouter = Router();

procurementHeadStaffRouter.get("/head-staff-index", (req, res) => {
  res.send("Head staff routes index");
});

export default procurementHeadStaffRouter;
