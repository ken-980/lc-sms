/**
 * @file Sequential SIV numbering (`SIV-<year>-<7 digits>`) per station and year,
 * restarting at 1 each January, with a one-time initial seed endpoint.
 */
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";

const SEQUENCE_RETRY_MAX = 5;

export function formatSivNumber(seqNumber: number, year: number): string {
  return `SIV-${year}-${String(seqNumber).padStart(7, "0")}`;
}

/**
 * Sets the one-time starting `lastNumber` for a station & year before any SIV
 * has been numbered in that year.
 */
export async function setInitialSivNumbering(
  actorId: string,
  stationId: string,
  input: { year: number; lastNumber: number },
) {
  const existingSivCount = await prisma.siv.count({
    where: {
      stationId,
      sivNumber: {
        startsWith: `SIV-${input.year}-`,
      },
    },
  });

  if (existingSivCount > 0) {
    throw HttpError.conflict(
      `SIV numbering for ${input.year} is already in use and cannot be reset.`,
      { code: ErrorCode.CONFLICT },
    );
  }

  return prisma.$transaction(async (tx) => {
    const existingSeq = await tx.documentSequence.findUnique({
      where: {
        documentType_stationId_year: {
          documentType: "SIV",
          stationId,
          year: input.year,
        },
      },
    });

    if (existingSeq && existingSeq.lastNumber > 0) {
      throw HttpError.conflict(
        `SIV starting counter for ${input.year} was already configured (${existingSeq.lastNumber}).`,
        { code: ErrorCode.CONFLICT },
      );
    }

    const seq = await tx.documentSequence.upsert({
      where: {
        documentType_stationId_year: {
          documentType: "SIV",
          stationId,
          year: input.year,
        },
      },
      update: { lastNumber: input.lastNumber },
      create: {
        documentType: "SIV",
        stationId,
        year: input.year,
        lastNumber: input.lastNumber,
      },
    });

    await record(
      {
        actorId,
        action: "SIV_NUMBERING_INITIALIZED",
        module: AuditModule.SIV,
        recordType: "DocumentSequence",
        recordId: seq.id,
        newValues: {
          stationId,
          year: input.year,
          lastNumber: input.lastNumber,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return {
      year: input.year,
      lastNumber: seq.lastNumber,
      nextPreview: formatSivNumber(seq.lastNumber + 1, input.year),
    };
  });
}

/**
 * Allocates the next `SIV-<year>-<7 digits>` number inside a transaction with retry
 * on first-use `P2002` races.
 */
export async function allocateNextSivNumber(
  tx: Prisma.TransactionClient,
  stationId: string,
  year: number,
): Promise<string> {
  for (let attempt = 0; attempt < SEQUENCE_RETRY_MAX; attempt++) {
    try {
      const seq = await tx.documentSequence.upsert({
        where: {
          documentType_stationId_year: {
            documentType: "SIV",
            stationId,
            year,
          },
        },
        update: { lastNumber: { increment: 1 } },
        create: { documentType: "SIV", stationId, year, lastNumber: 1 },
      });
      return formatSivNumber(seq.lastNumber, year);
    } catch (error: unknown) {
      const isUnique =
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "P2002";
      if (!isUnique || attempt === SEQUENCE_RETRY_MAX - 1) throw error;
    }
  }
  throw HttpError.conflict("Could not allocate SIV number.");
}
