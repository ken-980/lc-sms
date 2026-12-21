/**
 * @file Express routes for Ledger Books, page views, article lookups, and
 * entry details.
 */
import { Router } from "express";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendCreated, sendList, sendOk } from "../../../shared/http/respond";
import { ADMIN_ROLE_CODES } from "../../../shared/auth/role.constants";
import { resolveStationId } from "../services/ledger.read.service";
import {
  bookContentsQuerySchema,
  createLedgerBookBodySchema,
  listLedgerBooksQuerySchema,
  searchLedgerArticlesQuerySchema,
} from "../schemas/ledger.books.schema";
import {
  createLedgerBook,
  getLedgerBookContents,
  getLedgerBookPageView,
  getLedgerEntryDetails,
  listLedgerBooks,
  searchLedgerArticles,
} from "../services/ledger.books.service";

const ledgerBooksRouter = Router();
ledgerBooksRouter.use(authenticate, requireFullSession);

const GLOBAL_LEDGER_READ_ROLES: ReadonlySet<string> = new Set([
  ...ADMIN_ROLE_CODES,
  "ACCOUNTS_OFFICER",
  "INTERNAL_AUDITOR",
]);

async function resolveLedgerReadStationId(
  req: Parameters<typeof resolveStationId>[0],
): Promise<string | null> {
  if (req.user!.roles.some((role) => GLOBAL_LEDGER_READ_ROLES.has(role))) {
    return null;
  }
  return resolveStationId(req);
}

ledgerBooksRouter.post(
  "/ledger/books",
  requirePermission("ledger:manage-books"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = createLedgerBookBodySchema.parse(req.body);
      const book = await createLedgerBook(req.user!.id, stationId, body);
      sendCreated(res, book);
    } catch (error) {
      next(error);
    }
  },
);

ledgerBooksRouter.get(
  "/ledger/books",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveLedgerReadStationId(req);
      const query = listLedgerBooksQuerySchema.parse(req.query);
      const result = await listLedgerBooks(
        { userId: req.user!.id, stationId, roles: req.user!.roles },
        query,
      );
      sendList(res, result.data, result.meta);
    } catch (error) {
      next(error);
    }
  },
);

ledgerBooksRouter.get(
  "/ledger/books/:id",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveLedgerReadStationId(req);
      const query = bookContentsQuerySchema.parse(req.query);
      const contents = await getLedgerBookContents(
        { userId: req.user!.id, stationId, roles: req.user!.roles },
        String(req.params.id),
        query,
      );
      sendOk(res, contents);
    } catch (error) {
      next(error);
    }
  },
);

ledgerBooksRouter.get(
  "/ledger/books/:id/pages/:pageNumber",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveLedgerReadStationId(req);
      const pageNumber = Number(req.params.pageNumber);
      const view = await getLedgerBookPageView(
        { userId: req.user!.id, stationId, roles: req.user!.roles },
        String(req.params.id),
        pageNumber,
      );
      sendOk(res, view);
    } catch (error) {
      next(error);
    }
  },
);

ledgerBooksRouter.get(
  "/ledger/articles",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveLedgerReadStationId(req);
      const query = searchLedgerArticlesQuerySchema.parse(req.query);
      const matches = await searchLedgerArticles(
        { userId: req.user!.id, stationId, roles: req.user!.roles },
        query,
      );
      sendOk(res, matches);
    } catch (error) {
      next(error);
    }
  },
);

ledgerBooksRouter.get(
  "/ledger/entries/:id/details",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const stationId = await resolveLedgerReadStationId(req);
      const details = await getLedgerEntryDetails(
        { userId: req.user!.id, stationId, roles: req.user!.roles },
        String(req.params.id),
      );
      sendOk(res, details);
    } catch (error) {
      next(error);
    }
  },
);

export default ledgerBooksRouter;
