/**
 * @file Service layer for Store Contracts CRUD, lifecycle transitions,
 * delivery rollups, and outstanding line suggestions.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import type { z } from "zod";
import type {
  createContractBodySchema,
  listContractsQuerySchema,
  patchContractBodySchema,
} from "../schemas/contracts.documents.schema";

type CreateContractInput = z.infer<typeof createContractBodySchema>;
type PatchContractInput = z.infer<typeof patchContractBodySchema>;
type ListContractsQuery = z.infer<typeof listContractsQuerySchema>;

/**
 * Creates a StoreContract with line items unique per station.
 *
 * @param {string} actorId Authenticated user ID.
 * @param {string} stationId Station ID resolved from session/user.
 * @param {CreateContractInput} input Validated contract payload.
 * @returns {Promise<unknown>} Created contract with lines.
 */
export async function createContract(
  actorId: string,
  stationId: string,
  input: CreateContractInput,
) {
  const existing = await prisma.storeContract.findUnique({
    where: {
      stationId_referenceNumber: {
        stationId,
        referenceNumber: input.referenceNumber,
      },
    },
    select: { id: true },
  });
  if (existing) {
    throw HttpError.conflict(
      `Contract reference "${input.referenceNumber}" already exists at this station.`,
      { code: ErrorCode.CONFLICT },
    );
  }

  return prisma.$transaction(async (tx) => {
    const contract = await tx.storeContract.create({
      data: {
        stationId,
        referenceNumber: input.referenceNumber,
        contractDate: new Date(input.contractDate),
        title: input.title,
        supplierName: input.supplierName,
        supplierAddress: input.supplierAddress ?? null,
        supplierTin: input.supplierTin ?? null,
        quotationDate: input.quotationDate
          ? new Date(input.quotationDate)
          : null,
        amount:
          input.amount !== undefined ? new Prisma.Decimal(input.amount) : null,
        amountIncludesTax: input.amountIncludesTax ?? true,
        notes: input.notes ?? null,
        status: "ACTIVE",
        createdById: actorId,
        items: {
          create: input.lines.map((line, idx) => ({
            lineNumber: idx + 1,
            description: line.description,
            quantity: new Prisma.Decimal(line.quantity),
            unitOfMeasureId: line.unitOfMeasureId ?? null,
            itemId: line.itemId ?? null,
          })),
        },
      },
      include: { items: true },
    });

    await record(
      {
        actorId,
        action: "CONTRACT_CREATED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "StoreContract",
        recordId: contract.id,
        newValues: {
          stationId,
          referenceNumber: contract.referenceNumber,
          lineCount: contract.items.length,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return contract;
  });
}

/**
 * Lists contracts at the station with search, status, supplier, date range, and paging.
 *
 * @param {string} stationId Resolved station ID.
 * @param {ListContractsQuery} query Validated query params.
 * @returns {Promise<{ rows: unknown[]; total: number; page: number; pageSize: number }>}
 */
export async function listContracts(
  stationId: string,
  query: ListContractsQuery,
) {
  const where: Prisma.StoreContractWhereInput = {
    stationId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.supplier
      ? { supplierName: { contains: query.supplier, mode: "insensitive" } }
      : {}),
    ...(query.from || query.to
      ? {
          contractDate: {
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lte: new Date(query.to) } : {}),
          },
        }
      : {}),
    ...(query.q
      ? {
          OR: [
            { referenceNumber: { contains: query.q, mode: "insensitive" } },
            { title: { contains: query.q, mode: "insensitive" } },
            { supplierName: { contains: query.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.storeContract.findMany({
      where,
      include: {
        _count: { select: { items: true, srvs: true, documents: true } },
      },
      orderBy: [{ contractDate: "desc" }, { createdAt: "desc" }],
      skip: (query.page - 1) * query.pageSize,
      take: query.pageSize,
    }),
    prisma.storeContract.count({ where }),
  ]);

  return { rows, total, page: query.page, pageSize: query.pageSize };
}

/**
 * Fetches a contract with lines, active photos, and per-line ordered/received/remaining
 * calculated from POSTED SRVs (converting `baseQuantityAccepted` back to the contract unit).
 *
 * @param {string} stationId Resolved station ID.
 * @param {string} contractId Contract UUID.
 * @returns {Promise<unknown>}
 */
export async function getContractDetail(stationId: string, contractId: string) {
  const contract = await prisma.storeContract.findFirst({
    where: { id: contractId, stationId },
    include: {
      items: {
        orderBy: { lineNumber: "asc" },
        include: {
          unitOfMeasure: { select: { id: true, code: true, name: true } },
          srvItems: {
            where: { srv: { status: "POSTED" } },
            include: {
              srv: {
                select: {
                  id: true,
                  srvNumber: true,
                  status: true,
                  postedAt: true,
                  receiptDate: true,
                },
              },
            },
          },
        },
      },
      documents: {
        where: { removedAt: null },
        orderBy: [{ kind: "asc" }, { pageNumber: "asc" }],
      },
    },
  });

  if (!contract) {
    throw HttpError.notFound("Contract not found at this station.");
  }

  const itemIds = contract.items
    .map((i) => i.itemId)
    .filter((id): id is string => Boolean(id));

  const conversions =
    itemIds.length > 0
      ? await prisma.itemUnitConversion.findMany({
          where: { itemId: { in: itemIds }, isActive: true },
          select: { itemId: true, unitOfMeasureId: true, factorToBase: true },
        })
      : [];

  const convMap = new Map<string, number>();
  for (const c of conversions) {
    convMap.set(`${c.itemId}:${c.unitOfMeasureId}`, Number(c.factorToBase));
  }

  const lines = contract.items.map((line) => {
    const ordered = Number(line.quantity);
    const totalBaseReceived = line.srvItems.reduce(
      (sum, si) => sum + Number(si.baseQuantityAccepted),
      0,
    );

    let factorToContractUnit = 1;
    if (line.itemId && line.unitOfMeasureId) {
      const factor = convMap.get(`${line.itemId}:${line.unitOfMeasureId}`);
      if (factor && factor > 0) factorToContractUnit = factor;
    }

    const received =
      Math.round(
        (totalBaseReceived / factorToContractUnit + Number.EPSILON) * 1e4,
      ) / 1e4;
    const remaining = Math.max(0, ordered - received);

    return {
      id: line.id,
      lineNumber: line.lineNumber,
      description: line.description,
      itemId: line.itemId,
      unitOfMeasureId: line.unitOfMeasureId,
      unitOfMeasure: line.unitOfMeasure,
      ordered,
      received,
      remaining,
      srvs: line.srvItems.map((si) => si.srv),
    };
  });

  return {
    ...contract,
    items: lines,
  };
}

/**
 * Returns suggested SRV line items for remaining quantities on a contract.
 *
 * @param {string} stationId Resolved station ID.
 * @param {string} contractId Contract UUID.
 * @returns {Promise<Array<{ contractItemId: string; itemId: string | null; unitOfMeasureId: string | null; suggestedQuantity: number; description: string }>>}
 */
export async function getContractOutstandingLines(
  stationId: string,
  contractId: string,
) {
  const detail = (await getContractDetail(stationId, contractId)) as {
    items: Array<{
      id: string;
      itemId: string | null;
      unitOfMeasureId: string | null;
      remaining: number;
      description: string;
    }>;
  };

  return detail.items
    .filter((line) => line.remaining > 0)
    .map((line) => ({
      contractItemId: line.id,
      itemId: line.itemId,
      unitOfMeasureId: line.unitOfMeasureId,
      suggestedQuantity: line.remaining,
      description: line.description,
    }));
}

/**
 * Patches a contract. Full edits are permitted until a POSTED SRV references it;
 * afterwards only `notes` and `status` may change.
 *
 * @param {string} actorId Authenticated user ID.
 * @param {string} stationId Resolved station ID.
 * @param {string} contractId Contract UUID.
 * @param {PatchContractInput} input Patch fields.
 * @returns {Promise<unknown>}
 */
export async function patchContract(
  actorId: string,
  stationId: string,
  contractId: string,
  input: PatchContractInput,
) {
  const existing = await prisma.storeContract.findFirst({
    where: { id: contractId, stationId },
    include: {
      srvs: { where: { status: "POSTED" }, select: { id: true }, take: 1 },
    },
  });
  if (!existing) {
    throw HttpError.notFound("Contract not found at this station.");
  }

  const hasPostedSrv = existing.srvs.length > 0;
  const hasRestrictedEdit =
    input.referenceNumber !== undefined ||
    input.contractDate !== undefined ||
    input.title !== undefined ||
    input.supplierName !== undefined ||
    input.supplierAddress !== undefined ||
    input.supplierTin !== undefined ||
    input.quotationDate !== undefined ||
    input.amount !== undefined ||
    input.amountIncludesTax !== undefined ||
    input.lines !== undefined;

  if (hasPostedSrv && hasRestrictedEdit) {
    throw HttpError.conflict(
      "Contract has a posted SRV; only notes and status can be updated.",
      { code: ErrorCode.INVALID_STATUS_TRANSITION },
    );
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.storeContract.update({
      where: { id: contractId },
      data: {
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(!hasPostedSrv
          ? {
              ...(input.referenceNumber !== undefined
                ? { referenceNumber: input.referenceNumber }
                : {}),
              ...(input.contractDate !== undefined
                ? { contractDate: new Date(input.contractDate) }
                : {}),
              ...(input.title !== undefined ? { title: input.title } : {}),
              ...(input.supplierName !== undefined
                ? { supplierName: input.supplierName }
                : {}),
              ...(input.supplierAddress !== undefined
                ? { supplierAddress: input.supplierAddress }
                : {}),
              ...(input.supplierTin !== undefined
                ? { supplierTin: input.supplierTin }
                : {}),
              ...(input.quotationDate !== undefined
                ? {
                    quotationDate: input.quotationDate
                      ? new Date(input.quotationDate)
                      : null,
                  }
                : {}),
              ...(input.amount !== undefined
                ? {
                    amount:
                      input.amount === null
                        ? null
                        : new Prisma.Decimal(input.amount),
                  }
                : {}),
              ...(input.amountIncludesTax !== undefined
                ? { amountIncludesTax: input.amountIncludesTax }
                : {}),
            }
          : {}),
      },
    });

    await record(
      {
        actorId,
        action: "CONTRACT_UPDATED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "StoreContract",
        recordId: contractId,
        newValues: input,
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return updated;
  });
}

/**
 * Closes a contract.
 *
 * @param {string} actorId Authenticated user ID.
 * @param {string} stationId Resolved station ID.
 * @param {string} contractId Contract UUID.
 * @returns {Promise<unknown>}
 */
export function closeContract(
  actorId: string,
  stationId: string,
  contractId: string,
) {
  return patchContract(actorId, stationId, contractId, { status: "CLOSED" });
}

/**
 * Cancels a contract with a required reason.
 *
 * @param {string} actorId Authenticated user ID.
 * @param {string} stationId Resolved station ID.
 * @param {string} contractId Contract UUID.
 * @param {string} reason Cancellation reason.
 * @returns {Promise<unknown>}
 */
export async function cancelContract(
  actorId: string,
  stationId: string,
  contractId: string,
  reason: string,
) {
  const existing = await prisma.storeContract.findFirst({
    where: { id: contractId, stationId },
    select: { id: true, notes: true },
  });
  if (!existing) {
    throw HttpError.notFound("Contract not found at this station.");
  }

  const noteWithReason = existing.notes
    ? `${existing.notes}\nCancelled: ${reason}`
    : `Cancelled: ${reason}`;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.storeContract.update({
      where: { id: contractId },
      data: { status: "CANCELLED", notes: noteWithReason },
    });

    await record(
      {
        actorId,
        action: "CONTRACT_CANCELLED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "StoreContract",
        recordId: contractId,
        newValues: { reason },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return updated;
  });
}
