/**
 * @file Express routes for LedgerYear rollover, article transfers, and SIV numbering.
 */
import { Router } from "express";
import { authenticate } from "../../../shared/middleware/authenticate";
import { requireFullSession } from "../../../shared/middleware/guard";
import { requirePermission } from "../../../shared/middleware/permission.guard";
import { sendOk } from "../../../shared/http/respond";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import {
  SESSION_COOKIE_NAME,
  getSessionReauthTimestamp,
} from "../../../shared/services/session.store.service";
import {
  resolveLedgerReadStationId,
  resolveStationId,
} from "../services/ledger.read.service";
import {
  currentLedgerYearQuerySchema,
  openLedgerYearBodySchema,
  putSivNumberingBodySchema,
  transferArticleBodySchema,
  yearOpenPreviewQuerySchema,
} from "../schemas/ledger.year-transfer.schema";
import {
  closeLedgerYear,
  getCurrentLedgerYear,
  getYearClosePreview,
  getYearOpenPreview,
  openLedgerYear,
  previewArticleTransfer,
  transferArticleLedgerType,
} from "../services/ledger.year-transfer.service";
import { setInitialSivNumbering } from "../services/siv.numbering.service";

const ledgerYearTransferRouter = Router();
ledgerYearTransferRouter.use(authenticate, requireFullSession);

function readSessionToken(req: {
  sessionToken?: string;
  cookies?: Record<string, unknown>;
}): string | undefined {
  return (
    req.sessionToken ??
    (typeof req.cookies?.[SESSION_COOKIE_NAME] === "string"
      ? req.cookies[SESSION_COOKIE_NAME]
      : undefined)
  );
}

async function buildActor(req: Parameters<typeof resolveStationId>[0]) {
  const stationId = await resolveStationId(req);
  const lastReauthAt = await getSessionReauthTimestamp(readSessionToken(req));
  return {
    actorId: req.user!.id,
    sessionId: req.user!.sessionId,
    lastReauthAt,
    stationId,
    roles: req.user!.roles,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  };
}

// Year-end & rollover
ledgerYearTransferRouter.get(
  "/ledger/year",
  requirePermission("ledger:read"),
  async (req, res, next) => {
    try {
      const query = currentLedgerYearQuerySchema.parse(req.query);
      const stationId = await resolveLedgerReadStationId(req, query.stationId);
      if (!stationId) {
        throw HttpError.badRequest(
          "stationId is required for a global ledger-year lookup.",
          ErrorCode.VALIDATION_ERROR,
        );
      }
      sendOk(res, await getCurrentLedgerYear(stationId));
    } catch (error) {
      next(error);
    }
  },
);

ledgerYearTransferRouter.get(
  "/ledger/years/open-preview",
  requirePermission("ledger:manage-years"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const query = yearOpenPreviewQuerySchema.parse(req.query);
      sendOk(res, await getYearOpenPreview(stationId, query.openedOn));
    } catch (error) {
      next(error);
    }
  },
);

ledgerYearTransferRouter.get(
  "/ledger/years/close-preview",
  requirePermission("ledger:manage-years"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      sendOk(res, await getYearClosePreview(stationId));
    } catch (error) {
      next(error);
    }
  },
);

ledgerYearTransferRouter.post(
  "/ledger/years/close",
  requirePermission("ledger:manage-years"),
  async (req, res, next) => {
    try {
      const actor = await buildActor(req);
      sendOk(res, await closeLedgerYear(actor));
    } catch (error) {
      next(error);
    }
  },
);

ledgerYearTransferRouter.post(
  "/ledger/years/open",
  requirePermission("ledger:manage-years"),
  async (req, res, next) => {
    try {
      const actor = await buildActor(req);
      const body = openLedgerYearBodySchema.parse(req.body);
      sendOk(res, await openLedgerYear(actor, body));
    } catch (error) {
      next(error);
    }
  },
);

// Article transfer
ledgerYearTransferRouter.get(
  "/ledger/articles/:folioId/preview",
  requirePermission("ledger:transfer-article"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const toLedgerType = String(req.query.toLedgerType ?? "");
      sendOk(
        res,
        await previewArticleTransfer(
          stationId,
          String(req.params.folioId),
          toLedgerType as never,
        ),
      );
    } catch (error) {
      next(error);
    }
  },
);

ledgerYearTransferRouter.post(
  "/ledger/articles/:folioId/transfer",
  requirePermission("ledger:transfer-article"),
  async (req, res, next) => {
    try {
      const actor = await buildActor(req);
      const body = transferArticleBodySchema.parse(req.body);
      sendOk(
        res,
        await transferArticleLedgerType(
          actor,
          String(req.params.folioId),
          body,
        ),
      );
    } catch (error) {
      next(error);
    }
  },
);

// SIV numbering
ledgerYearTransferRouter.put(
  "/siv-numbering",
  requirePermission("srv:verify"),
  async (req, res, next) => {
    try {
      const stationId = await resolveStationId(req);
      const body = putSivNumberingBodySchema.parse(req.body);
      sendOk(res, await setInitialSivNumbering(req.user!.id, stationId, body));
    } catch (error) {
      next(error);
    }
  },
);

export default ledgerYearTransferRouter;
