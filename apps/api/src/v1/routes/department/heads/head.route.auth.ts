import { Router } from "express";

const departmentHeadAuthRoute = Router();


departmentHeadAuthRoute.post("/login", (req, res) => {
    res.send("Department head login");
})

export default departmentHeadAuthRoute;