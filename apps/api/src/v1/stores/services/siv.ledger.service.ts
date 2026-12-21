/**
 * @file SIV issue ledger wiring and post-preview helper using `writeLedgerEntries`
 * and `previewLedgerEntries` (quantities-only).
 */
import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../lib/prisma";
import { HttpError } from "../../../shared/errors/http.errors";
import {
  previewLedgerEntries,
  writeLedgerEntries,
  type LedgerWriteInput,
} from "./ledger.writer.service";

export interface SivIssueActor {
  actorId: string;
  signerNameSnapshot: string;
  signatureImageId: string | null;
}

function buildSivLedgerInputs(
  siv: {
    id: string;
    sivNumber: string | null;
    stationId: string;
    requisition: {
      purpose: string | null;
      department: { name: string; shortName: string | null };
    };
    items: Array<{
      itemId: string;
      folioId: string | null;
      quantityIssued: Prisma.Decimal;
    }>;
  },
  actor: SivIssueActor,
): LedgerWriteInput[] {
  const partyLabel =
    siv.requisition.department.shortName ?? siv.requisition.department.name;
  const purpose = siv.requisition.purpose
    ? siv.requisition.purpose.slice(0, 200)
    : null;

  return siv.items
    .filter((line) => Number(line.quantityIssued) > 0)
    .map((line) => {
      if (!line.folioId) {
        throw HttpError.unprocessable(
          `SIV line for item ${line.itemId} has no stock folio.`,
        );
      }
      return {
        stationId: siv.stationId,
        folioId: line.folioId,
        itemId: line.itemId,
        entryType: "ISSUE",
        quantityIn: 0,
        quantityOut: Number(line.quantityIssued),
        voucherLabel: siv.sivNumber,
        partyLabel,
        purpose,
        actorId: actor.actorId,
        signerNameSnapshot: actor.signerNameSnapshot,
        signatureImageId: actor.signatureImageId,
        sivId: siv.id,
      };
    });
}

/**
 * Returns the read-only ledger post preview for an SIV without writing entries.
 */
export async function previewSivPost(stationId: string, sivId: string) {
  const siv = await prisma.siv.findFirst({
    where: { id: sivId, stationId },
    include: {
      requisition: {
        select: {
          purpose: true,
          department: { select: { name: true, shortName: true } },
        },
      },
      items: {
        select: {
          itemId: true,
          folioId: true,
          quantityIssued: true,
        },
      },
    },
  });

  if (!siv) throw HttpError.notFound("SIV not found at this station.");

  const inputs = buildSivLedgerInputs(siv, {
    actorId: siv.issuedById ?? "",
    signerNameSnapshot: "",
    signatureImageId: null,
  });

  return prisma.$transaction(async (tx) => {
    const lines = await previewLedgerEntries(tx, inputs);
    return {
      sivId: siv.id,
      sivNumber: siv.sivNumber,
      status: siv.status,
      lines,
    };
  });
}

/**
 * Writes `ISSUE` ledger entries for an SIV inside the caller's transaction.
 */
export async function writeSivIssueLedgerEntries(
  tx: Prisma.TransactionClient,
  sivId: string,
  actor: SivIssueActor,
) {
  const siv = await tx.siv.findUniqueOrThrow({
    where: { id: sivId },
    include: {
      requisition: {
        select: {
          purpose: true,
          department: { select: { name: true, shortName: true } },
        },
      },
      items: {
        select: {
          itemId: true,
          folioId: true,
          quantityIssued: true,
        },
      },
    },
  });

  const inputs = buildSivLedgerInputs(siv, actor);
  return writeLedgerEntries(tx, inputs);
}
