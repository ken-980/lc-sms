/**
 * @file Read-only query service for Stores Ledger folios, entries, and balances.
 */
import type { Request } from "express";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import {
  ADMIN_ROLE_CODES,
  type UserRoleCode,
} from "../../../shared/auth/role.constants";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import type { AuthenticatedUser } from "../../../shared/types/auth";
import type {
  ListFolioEntriesQuery,
  ListFoliosQuery,
  ListLedgerBalancesQuery,
} from "../schemas/ledger.query.schema";

const RESTRICTED_STOCK_LEVEL_ROLES = new Set<string>([
  "STOCK_CONTROL_OFFICER",
  "ACCOUNTS_OFFICER",
  "INTERNAL_AUDITOR",
]);

const GLOBAL_LEDGER_READ_ROLES = new Set<string>([
  ...ADMIN_ROLE_CODES,
  "ACCOUNTS_OFFICER",
  "INTERNAL_AUDITOR",
]);

type FolioStatus = "in_stock" | "zero" | "below_reorder";
type BalanceStatus = "ok" | "reorder" | "zero";

export interface LedgerFolioRow {
  folioId: string;
  folioNumber: string;
  itemCode: string;
  itemName: string;
  categoryName: string | null;
  unitSymbol: string | null;
  balance: number;
  lastMovementAt: string | null;
  reorderLevel: number;
  status: FolioStatus;
}

export interface LedgerFolioDetail {
  folioId: string;
  folioNumber: string;
  item: {
    id: string;
    code: string;
    name: string;
    categoryName: string | null;
  };
  unitSymbol: string | null;
  station: {
    id: string;
    code: string;
    name: string;
  };
  balance: number;
  maximumStock?: number;
  minimumStock?: number;
  reorderLevel?: number;
}

export interface LedgerEntryRow {
  id: string;
  date: string;
  type: "RECEIPT" | "ISSUE" | "RETURN" | "ADJUSTMENT" | "OPENING_BALANCE";
  reference: string;
  particulars: string | null;
  purpose: string | null;
  quantityIn: number;
  quantityOut: number;
  quantity: number;
  direction: "receipt" | "issue";
  balanceAfter: number;
  signatureInitials: string;
  sivId: string | null;
  srvId: string | null;
  createdById: string;
  createdAt: string;
  isReversed: boolean;
}

export interface LedgerBalanceRow {
  itemCode: string;
  itemName: string;
  categoryName: string | null;
  unitSymbol: string | null;
  balance: number;
  reorderLevel: number;
  status: BalanceStatus;
}

/**
 * Ensures the authenticated user is not an Admin (`SUPER_ADMIN` or `SYSTEM_ADMIN`).
 *
 * @param {AuthenticatedUser | undefined} user Authenticated user principal.
 * @returns {AuthenticatedUser} Verified non-admin user.
 */
export function assertNotAdminUser(
  user: AuthenticatedUser | undefined,
): AuthenticatedUser {
  if (!user) {
    throw HttpError.unauthorized(
      "Authentication required.",
      ErrorCode.UNAUTHORIZED,
    );
  }

  const isAdmin = user.roles.some((r) =>
    (ADMIN_ROLE_CODES as readonly string[]).includes(r as UserRoleCode),
  );
  if (isAdmin) {
    throw HttpError.forbidden(
      "Administrators are not permitted to access Stores Ledger views.",
      ErrorCode.FORBIDDEN,
    );
  }

  return user;
}

/**
 * Resolves the station ID for the current request from the authenticated user's
 * persisted record. TODO: Read `stationId` directly from session/user context once
 * session hydration includes `stationId`.
 *
 * @param {Request} req Express request containing `req.user`.
 * @returns {Promise<string>} Resolved station UUID.
 */
export async function resolveStationId(req: Request): Promise<string> {
  const user = assertNotAdminUser(req.user);

  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { stationId: true },
  });

  if (!dbUser?.stationId) {
    throw HttpError.forbidden(
      "No station assigned to the authenticated user.",
      ErrorCode.FORBIDDEN,
    );
  }

  return dbUser.stationId;
}

/**
 * Resolves a ledger read scope. Global readers may omit stationId to read all
 * stations or request one existing station; station-bound users cannot override
 * their own assigned station.
 */
export async function resolveLedgerReadStationId(
  req: Request,
  requestedStationId?: string,
): Promise<string | null> {
  const user = req.user;
  if (!user) {
    throw HttpError.unauthorized(
      "Authentication required.",
      ErrorCode.UNAUTHORIZED,
    );
  }

  if (user.roles.some((role) => GLOBAL_LEDGER_READ_ROLES.has(role))) {
    if (!requestedStationId) return null;

    const station = await prisma.station.findUnique({
      where: { id: requestedStationId },
      select: { id: true },
    });
    if (!station) throw HttpError.notFound("Station not found.");
    return station.id;
  }

  const stationId = await resolveStationId(req);
  if (requestedStationId && requestedStationId !== stationId) {
    throw HttpError.forbidden(
      "Cannot access ledger data for another station.",
      ErrorCode.FORBIDDEN,
    );
  }
  return stationId;
}

function roundTwo(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function computeFolioStatus(
  balance: number,
  reorderLevel: number,
): FolioStatus {
  if (balance <= 0) return "zero";
  if (reorderLevel > 0 && balance < reorderLevel) return "below_reorder";
  return "in_stock";
}

function computeBalanceStatus(
  balance: number,
  reorderLevel: number,
): BalanceStatus {
  if (balance <= 0) return "zero";
  if (reorderLevel > 0 && balance < reorderLevel) return "reorder";
  return "ok";
}

function formatInitials(fullName: string | null | undefined): string {
  if (!fullName) return "";
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0].toUpperCase()}.${parts[parts.length - 1][0].toUpperCase()}`;
}

/**
 * Returns IDs of reversed ledger entries. Returns an empty set until a
 * `StockAdjustment` model with `reversesLedgerEntryId` is introduced.
 *
 * @param {string[]} _entryIds Ledger entry IDs on the current page.
 * @returns {Promise<Set<string>>} Set of reversed entry IDs.
 */
export async function getReversedEntryIds(
  _entryIds: string[],
): Promise<Set<string>> {
  return new Set<string>();
}

function encodeEntryCursor(createdAt: Date, id: string): string {
  return Buffer.from(
    JSON.stringify({ createdAt: createdAt.toISOString(), id }),
    "utf8",
  ).toString("base64url");
}

function decodeEntryCursor(
  cursor: string,
): { createdAt: Date; id: string } | null {
  try {
    const raw = Buffer.from(cursor, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as { createdAt?: unknown; id?: unknown };
    if (
      typeof parsed.createdAt === "string" &&
      typeof parsed.id === "string" &&
      parsed.id.length > 0
    ) {
      const date = new Date(parsed.createdAt);
      if (!Number.isNaN(date.getTime())) {
        return { createdAt: date, id: parsed.id };
      }
    }
  } catch {
    // ignore malformed cursor
  }
  return null;
}

/**
 * Lists stock folios at the resolved station with filtering, sorting, and pagination.
 *
 * @param {string} stationId Station ID resolved from the user's session/account.
 * @param {ListFoliosQuery} query Validated query parameters.
 * @returns {Promise<{ data: LedgerFolioRow[]; meta: { page: number; pageSize: number; total: number; totalPages: number } }>} Paginated folios.
 */
export async function listStationFolios(
  stationId: string,
  query: ListFoliosQuery,
) {
  const where: Prisma.StockFolioWhereInput = {
    stationId,
    ...(query.categoryId ? { item: { categoryId: query.categoryId } } : {}),
    ...(query.q
      ? {
          OR: [
            { folioNumber: { contains: query.q, mode: "insensitive" } },
            { item: { code: { contains: query.q, mode: "insensitive" } } },
            { item: { name: { contains: query.q, mode: "insensitive" } } },
          ],
        }
      : {}),
    ...(query.status === "zero"
      ? { balance: { lte: new Prisma.Decimal(0) } }
      : query.status === "in_stock"
        ? { balance: { gt: new Prisma.Decimal(0) } }
        : query.status === "below_reorder"
          ? {
              AND: [
                { balance: { gt: new Prisma.Decimal(0) } },
                { item: { reorderLevel: { gt: new Prisma.Decimal(0) } } },
              ],
            }
          : {}),
  };

  const folios = await prisma.stockFolio.findMany({
    where,
    include: {
      item: {
        include: {
          category: { select: { name: true } },
          unitOfMeasure: { select: { code: true } },
        },
      },
      entries: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
        select: { createdAt: true },
      },
    },
    orderBy: { folioNumber: "asc" },
  });

  const mapped: LedgerFolioRow[] = folios
    .map((f) => {
      const balance = Number(f.balance);
      const reorderLevel = Number(f.item.reorderLevel ?? 0);
      const status = computeFolioStatus(balance, reorderLevel);
      const lastMovementAt = f.entries[0]?.createdAt
        ? f.entries[0].createdAt.toISOString()
        : null;

      return {
        folioId: f.id,
        folioNumber: f.folioNumber ?? "",
        itemCode: f.item.code,
        itemName: f.item.name,
        categoryName: f.item.category?.name ?? null,
        unitSymbol: f.item.unitOfMeasure?.code ?? null,
        balance,
        lastMovementAt,
        reorderLevel,
        status,
      };
    })
    .filter((row) =>
      query.status === "below_reorder" ? row.status === "below_reorder" : true,
    );

  mapped.sort((a, b) => {
    switch (query.sort) {
      case "name":
        return a.itemName.localeCompare(b.itemName);
      case "balance":
        return b.balance - a.balance;
      case "lastMovement":
        return (b.lastMovementAt ?? "").localeCompare(a.lastMovementAt ?? "");
      case "folio":
      default:
        return a.folioNumber.localeCompare(b.folioNumber, undefined, {
          numeric: true,
        });
    }
  });

  const total = mapped.length;
  const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
  const safePage = Math.min(query.page, totalPages);
  const start = (safePage - 1) * query.pageSize;
  const data = mapped.slice(start, start + query.pageSize);

  return {
    data,
    meta: {
      page: safePage,
      pageSize: query.pageSize,
      total,
      totalPages,
    },
  };
}

/**
 * Fetches a single stock folio scoped to the resolved station, applying role-based
 * restrictions on stock threshold fields.
 *
 * @param {string} stationId Station ID resolved from the user's session/account.
 * @param {string} folioId StockFolio ID.
 * @param {string[]} roles Caller's active role codes.
 * @returns {Promise<LedgerFolioDetail>} Folio header details.
 */
export async function getStationFolioById(
  stationId: string,
  folioId: string,
  roles: string[],
): Promise<LedgerFolioDetail> {
  const folio = await prisma.stockFolio.findFirst({
    where: { id: folioId, stationId },
    include: {
      item: {
        include: {
          category: { select: { name: true } },
          unitOfMeasure: { select: { code: true } },
        },
      },
    },
  });

  if (!folio) {
    throw HttpError.notFound("Stock folio not found at this station.");
  }
  const station = await prisma.station.findUnique({
    where: { id: stationId },
    select: { id: true, code: true, name: true },
  });
  if (!station) throw HttpError.notFound("Station not found.");

  const balance = Number(folio.balance);
  const canSeeThresholds = roles.some((role) =>
    RESTRICTED_STOCK_LEVEL_ROLES.has(role),
  );

  const baseDetail: LedgerFolioDetail = {
    folioId: folio.id,
    folioNumber: folio.folioNumber ?? "",
    item: {
      id: folio.item.id,
      code: folio.item.code,
      name: folio.item.name,
      categoryName: folio.item.category?.name ?? null,
    },
    unitSymbol: folio.item.unitOfMeasure?.code ?? null,
    station,
    balance,
  };

  if (canSeeThresholds) {
    baseDetail.maximumStock = Number(folio.item.maximumStock ?? 0);
    baseDetail.minimumStock = Number(folio.item.minimumStock ?? 0);
    baseDetail.reorderLevel = Number(folio.item.reorderLevel ?? 0);
  }

  return baseDetail;
}

/**
 * Lists stock ledger entries for a station folio with cursor pagination and full-range
 * balance/sequence verification.
 *
 * @param {string} stationId Station ID resolved from the user's session/account.
 * @param {string} folioId StockFolio ID.
 * @param {ListFolioEntriesQuery} query Validated filter and pagination query.
 * @returns {Promise<{ data: LedgerEntryRow[]; meta: { nextCursor: string | null; hasMore: boolean; openingBalance: number; totalReceipts: number; totalIssues: number; closingBalance: number; sequenceVerified: boolean } }>} Paginated entries and range summary.
 */
export async function listFolioEntries(
  stationId: string,
  folioId: string,
  query: ListFolioEntriesQuery,
) {
  const folio = await prisma.stockFolio.findFirst({
    where: { id: folioId, stationId },
    select: { id: true },
  });

  if (!folio) {
    throw HttpError.notFound("Stock folio not found at this station.");
  }

  const createdAtFilter: Prisma.DateTimeFilter = {};
  if (query.from) createdAtFilter.gte = new Date(query.from);
  if (query.to) createdAtFilter.lte = new Date(query.to);

  const baseWhere: Prisma.StockLedgerEntryWhereInput = {
    folioId,
    ...(Object.keys(createdAtFilter).length > 0
      ? { createdAt: createdAtFilter }
      : {}),
    ...(query.type ? { entryType: query.type } : {}),
  };

  const allMatching = await prisma.stockLedgerEntry.findMany({
    where: baseWhere,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      createdBy: { select: { fullName: true } },
      srv: { select: { srvNumber: true, receivedFrom: true } },
      siv: {
        select: {
          sivNumber: true,
          remarks: true,
          requisition: {
            select: {
              purpose: true,
              requestedBy: { select: { fullName: true } },
              department: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  const filteredAll = allMatching.filter((entry) => {
    if (!query.q) return true;
    const needle = query.q.toLowerCase();
    const ref =
      entry.entryType === "RECEIPT" || entry.entryType === "RETURN"
        ? (entry.srv?.srvNumber ?? "")
        : entry.entryType === "ISSUE"
          ? (entry.siv?.sivNumber ?? "")
          : entry.entryType === "OPENING_BALANCE" && !entry.srvId
            ? "Opening Balance"
            : "Adjustment";
    const particulars =
      entry.entryType === "RECEIPT"
        ? (entry.srv?.receivedFrom ?? "")
        : entry.entryType === "ISSUE"
          ? (entry.siv?.requisition?.requestedBy?.fullName ??
            entry.siv?.requisition?.department?.name ??
            "")
          : "";

    return (
      ref.toLowerCase().includes(needle) ||
      particulars.toLowerCase().includes(needle)
    );
  });

  // Compute aggregates and sequence verification across the FULL filtered range
  let totalReceipts = 0;
  let totalIssues = 0;
  let sequenceVerified = true;
  let runningBalance: number | null = null;

  for (const entry of filteredAll) {
    const qtyIn = Number(entry.quantityIn);
    const qtyOut = Number(entry.quantityOut);
    const balanceAfter = Number(entry.balanceAfter);

    totalReceipts += qtyIn;
    totalIssues += qtyOut;

    if (runningBalance === null) {
      runningBalance = balanceAfter;
    } else {
      runningBalance = runningBalance + qtyIn - qtyOut;
      if (Math.abs(runningBalance - balanceAfter) > 1e-9) {
        sequenceVerified = false;
      }
    }
  }

  const openingBalance =
    filteredAll.length > 0
      ? Number(filteredAll[0].balanceAfter) -
        Number(filteredAll[0].quantityIn) +
        Number(filteredAll[0].quantityOut)
      : 0;
  const closingBalance =
    filteredAll.length > 0
      ? Number(filteredAll[filteredAll.length - 1].balanceAfter)
      : openingBalance;

  // Apply cursor on ordered entries (createdAt ASC, id ASC)
  const decodedCursor = query.cursor ? decodeEntryCursor(query.cursor) : null;
  const afterCursor = decodedCursor
    ? filteredAll.filter(
        (e) =>
          e.createdAt.getTime() > decodedCursor.createdAt.getTime() ||
          (e.createdAt.getTime() === decodedCursor.createdAt.getTime() &&
            e.id.localeCompare(decodedCursor.id) > 0),
      )
    : filteredAll;

  const hasMore = afterCursor.length > query.limit;
  const pageSlice = afterCursor.slice(0, query.limit);
  const reversedIds = await getReversedEntryIds(pageSlice.map((e) => e.id));

  const data: LedgerEntryRow[] = pageSlice.map((entry) => {
    const qtyIn = Number(entry.quantityIn);
    const qtyOut = Number(entry.quantityOut);
    const entryType = entry.entryType as LedgerEntryRow["type"];

    const reference =
      entryType === "RECEIPT" || entryType === "RETURN"
        ? (entry.srv?.srvNumber ?? "")
        : entryType === "ISSUE"
          ? (entry.siv?.sivNumber ?? "")
          : entryType === "OPENING_BALANCE" && !entry.srvId
            ? "Opening Balance"
            : "Adjustment";

    const particulars =
      entryType === "RECEIPT"
        ? (entry.srv?.receivedFrom ?? null)
        : entryType === "ISSUE"
          ? (entry.siv?.requisition?.requestedBy?.fullName ??
            entry.siv?.requisition?.department?.name ??
            null)
          : null;

    const purpose =
      entry.siv?.requisition?.purpose ?? entry.siv?.remarks ?? null;

    const direction: "receipt" | "issue" = qtyIn > 0 ? "receipt" : "issue";
    const quantity = qtyIn > 0 ? qtyIn : qtyOut;

    return {
      id: entry.id,
      date: entry.createdAt.toISOString(),
      type: entryType,
      reference,
      particulars,
      purpose,
      quantityIn: qtyIn,
      quantityOut: qtyOut,
      quantity,
      direction,
      balanceAfter: Number(entry.balanceAfter),
      signatureInitials: formatInitials(entry.createdBy?.fullName),
      sivId: entry.sivId ?? null,
      srvId: entry.srvId ?? null,
      createdById: entry.createdById,
      createdAt: entry.createdAt.toISOString(),
      isReversed: reversedIds.has(entry.id),
    };
  });

  const lastRow = pageSlice[pageSlice.length - 1];
  const nextCursor =
    hasMore && lastRow
      ? encodeEntryCursor(lastRow.createdAt, lastRow.id)
      : null;

  return {
    data,
    meta: {
      nextCursor,
      hasMore,
      openingBalance,
      totalReceipts: roundTwo(totalReceipts),
      totalIssues: roundTwo(totalIssues),
      closingBalance,
      sequenceVerified,
    },
  };
}

/**
 * Returns station stock balances per item with a folio at the resolved station.
 *
 * @param {string} stationId Station ID resolved from the user's session/account.
 * @param {ListLedgerBalancesQuery} query Validated query parameters.
 * @returns {Promise<{ data: LedgerBalanceRow[]; meta: { total: number; belowReorder: number; atZero: number } }>} Balance rows and summary counts.
 */
export async function listStationBalances(
  stationId: string,
  query: ListLedgerBalancesQuery,
) {
  const folios = await prisma.stockFolio.findMany({
    where: {
      stationId,
      ...(query.categoryId ? { item: { categoryId: query.categoryId } } : {}),
      ...(query.q
        ? {
            OR: [
              { item: { code: { contains: query.q, mode: "insensitive" } } },
              { item: { name: { contains: query.q, mode: "insensitive" } } },
              { folioNumber: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      item: {
        include: {
          category: { select: { name: true } },
          unitOfMeasure: { select: { code: true } },
        },
      },
    },
    orderBy: { item: { code: "asc" } },
  });

  const allRows: LedgerBalanceRow[] = folios.map((f) => {
    const balance = Number(f.balance);
    const reorderLevel = Number(f.item.reorderLevel ?? 0);
    const status = computeBalanceStatus(balance, reorderLevel);

    return {
      itemCode: f.item.code,
      itemName: f.item.name,
      categoryName: f.item.category?.name ?? null,
      unitSymbol: f.item.unitOfMeasure?.code ?? null,
      balance,
      reorderLevel,
      status,
    };
  });

  const filtered = query.status
    ? allRows.filter((r) => r.status === query.status)
    : allRows;

  const belowReorder = filtered.filter((r) => r.status === "reorder").length;
  const atZero = filtered.filter((r) => r.status === "zero").length;

  const start = (query.page - 1) * query.pageSize;
  const data = filtered.slice(start, start + query.pageSize);

  return {
    data,
    meta: {
      total: filtered.length,
      belowReorder,
      atZero,
    },
  };
}
