import { Router } from "express";

const departmentHeadAuthRoute = Router();

// controller for just authentications here

departmentHeadAuthRoute.post("/login", (req, res) => {
  res.send("Department head login");
});

export default departmentHeadAuthRoute;
