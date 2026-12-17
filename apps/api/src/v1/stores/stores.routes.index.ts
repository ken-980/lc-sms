/**
 * All stores routes (including junior staff)
 */

import { Router } from "express";
import storesAuthRoute from "./routes/auth.route";
import sivRouter from "./routes/siv.routes";
import ledgerRouter from "./routes/item.ledger.routes";

const storesRoutesIndex = Router();

storesRoutesIndex.use("/auth", storesAuthRoute);

storesRoutesIndex.use(ledgerRouter);

storesRoutesIndex.use(sivRouter);

export default storesRoutesIndex;
