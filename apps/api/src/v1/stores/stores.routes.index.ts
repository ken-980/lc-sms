/**
 * @file Aggregated Express router for the Stores module (`/api/v1/stores`).
 */
import { Router } from "express";
import itemLedgerRouter from "./routes/item.ledger.routes";
import srvRouter from "./routes/srv.routes";
import srvWorkflowRouter from "./routes/srv.workflow.routes";
import storesAuthRoute from "./routes/auth.route";
import sivRouter from "./routes/siv.routes";
import ledgerBooksRouter from "./routes/ledger.books.routes";
import ledgerYearTransferRouter from "./routes/ledger.year-transfer.routes";
import storesDocumentsRouter from "./routes/stores.documents.routes";

const storesRoutesIndex = Router();

storesRoutesIndex.use("/auth", storesAuthRoute);

// Item master, unit conversions, categories/UoMs, and read-only ledger endpoints
storesRoutesIndex.use(itemLedgerRouter);
storesRoutesIndex.use(ledgerBooksRouter);
storesRoutesIndex.use(ledgerYearTransferRouter);

// Store contracts and sharp-backed document photo routes

storesRoutesIndex.use(sivRouter);

// SRV drafts, lines, queries, and print routes
storesRoutesIndex.use(srvRouter);

storesRoutesIndex.use(storesDocumentsRouter);

// SRV submit, return, post, and cancel workflow transitions
storesRoutesIndex.use(srvWorkflowRouter);

export default storesRoutesIndex;
