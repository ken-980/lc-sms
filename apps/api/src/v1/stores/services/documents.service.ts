/**
 * @file Document photo upload (sharp normalization + sha256 dedupe),
 * authenticated streaming, and soft-removal with SrvEvent and audit rows.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import { prisma } from "../../../lib/prisma";
import { getStorageProvider } from "../../../shared/storage/local.storage.provider";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";

const MAX_RAW_BYTES = 10 * 1024 * 1024;
const ALLOWED_SNIFFED_FORMATS = new Set(["jpeg", "png", "webp"]);

/**
 * Validates raw image buffer with sharp (JPEG/PNG/WebP, <= 10MB), auto-rotates,
 * strips metadata, downscales to 2400px max dimension, and encodes JPEG (~85).
 *
 * @param {Buffer} rawBuffer Raw request body bytes.
 * @returns {Promise<{ buffer: Buffer; sha256: string; mimeType: "image/jpeg" }>}
 */
async function normalizeDocumentImage(rawBuffer: Buffer) {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.byteLength === 0) {
    throw HttpError.badRequest("Image body is required.");
  }
  if (rawBuffer.byteLength > MAX_RAW_BYTES) {
    throw HttpError.badRequest("Image exceeds maximum size of 10 MB.");
  }

  const metadata = await sharp(rawBuffer, { failOn: "error" }).metadata();
  if (!metadata.format || !ALLOWED_SNIFFED_FORMATS.has(metadata.format)) {
    throw HttpError.badRequest(
      "Unsupported image format. Only JPEG, PNG, and WebP are allowed.",
    );
  }

  const processed = await sharp(rawBuffer, { failOn: "error" })
    .rotate()
    .resize({
      width: 2400,
      height: 2400,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();

  const sha256 = createHash("sha256").update(processed).digest("hex");
  return { buffer: processed, sha256, mimeType: "image/jpeg" as const };
}

/**
 * Uploads and stores a document photo for a contract or SRV.
 *
 * @param {{
 *   parentType: "contract" | "srv";
 *   parentId: string;
 *   stationId: string;
 *   actorId: string;
 *   rawBuffer: Buffer;
 *   kind: "TAX_INVOICE" | "DELIVERY_NOTE" | "CONTRACT" | "OTHER";
 *   pageNumber: number;
 *   description?: string;
 *   originalFileName?: string;
 * }} params Upload parameters.
 * @returns {Promise<unknown>} Created StoredDocument row.
 */
export async function uploadDocumentPhoto(params: {
  parentType: "contract" | "srv";
  parentId: string;
  stationId: string;
  actorId: string;
  rawBuffer: Buffer;
  kind: "TAX_INVOICE" | "DELIVERY_NOTE" | "CONTRACT" | "OTHER";
  pageNumber: number;
  description?: string;
  originalFileName?: string;
}) {
  let srvStatus: string | null = null;

  if (params.parentType === "contract") {
    const contract = await prisma.storeContract.findFirst({
      where: { id: params.parentId, stationId: params.stationId },
      select: { id: true },
    });
    if (!contract)
      throw HttpError.notFound("Contract not found at this station.");
  } else {
    const srv = await prisma.srv.findFirst({
      where: { id: params.parentId, stationId: params.stationId },
      select: { id: true, status: true },
    });
    if (!srv) throw HttpError.notFound("SRV not found at this station.");
    srvStatus = srv.status;
  }

  const normalized = await normalizeDocumentImage(params.rawBuffer);
  const folder = params.parentType === "contract" ? "contracts" : "srvs";
  const storageKey = `documents/${folder}/${params.parentId}/${normalized.sha256}.jpg`;

  const duplicate = await prisma.storedDocument.findFirst({
    where: {
      ...(params.parentType === "contract"
        ? { contractId: params.parentId }
        : { srvId: params.parentId }),
      sha256: normalized.sha256,
      removedAt: null,
    },
    select: { id: true },
  });

  if (duplicate) {
    throw HttpError.conflict(
      "Duplicate document photo (same sha256) already attached.",
      { code: ErrorCode.CONFLICT },
    );
  }

  const storage = getStorageProvider();
  await storage.put(storageKey, normalized.buffer, normalized.mimeType);

  return prisma.$transaction(async (tx) => {
    const doc = await tx.storedDocument.create({
      data: {
        kind: params.kind,
        contractId: params.parentType === "contract" ? params.parentId : null,
        srvId: params.parentType === "srv" ? params.parentId : null,
        pageNumber: params.pageNumber,
        storageKey,
        mimeType: normalized.mimeType,
        sizeBytes: normalized.buffer.byteLength,
        sha256: normalized.sha256,
        originalFileName: params.originalFileName ?? null,
        description: params.description ?? null,
        uploadedById: params.actorId,
      },
    });

    if (params.parentType === "srv" && srvStatus) {
      await tx.srvEvent.create({
        data: {
          srvId: params.parentId,
          action: "DOCUMENT_ADDED",
          fromStatus: srvStatus as never,
          toStatus: srvStatus as never,
          actorId: params.actorId,
          note: `Added ${params.kind} photo (page ${params.pageNumber})`,
        },
      });
    }

    await record(
      {
        actorId: params.actorId,
        action: "DOCUMENT_ADDED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "StoredDocument",
        recordId: doc.id,
        newValues: {
          parentType: params.parentType,
          parentId: params.parentId,
          kind: params.kind,
          sha256: normalized.sha256,
        },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return doc;
  });
}

/**
 * Fetches a document file buffer after verifying station/role access.
 *
 * @param {{ documentId: string; userStationId: string | null; roles: string[] }} params
 * @returns {Promise<{ buffer: Buffer; mimeType: string; fileName: string }>}
 */
export async function getDocumentFile(params: {
  documentId: string;
  userStationId: string | null;
  roles: string[];
}) {
  const doc = await prisma.storedDocument.findUnique({
    where: { id: params.documentId },
    include: {
      contract: { select: { stationId: true } },
      srv: { select: { stationId: true } },
    },
  });

  if (!doc) throw HttpError.notFound("Document not found.");

  const ownerStationId = doc.contract?.stationId ?? doc.srv?.stationId ?? null;
  const canReadAll =
    params.roles.includes("SUPER_ADMIN") ||
    params.roles.includes("SYSTEM_ADMIN") ||
    params.roles.includes("ACCOUNTS_OFFICER") ||
    params.roles.includes("INTERNAL_AUDITOR");

  if (!canReadAll && ownerStationId !== params.userStationId) {
    throw HttpError.forbidden("Access denied for this document.");
  }

  const buffer = await getStorageProvider().get(doc.storageKey);
  if (!buffer) throw HttpError.notFound("Stored document file missing.");

  return {
    buffer,
    mimeType: doc.mimeType,
    fileName: `${doc.sha256}.jpg`,
  };
}

/**
 * Marks a document as removed (never deletes DB row or file). Documents on
 * POSTED SRVs cannot be removed.
 *
 * @param {{ documentId: string; actorId: string; reason: string }} params
 * @returns {Promise<unknown>}
 */
export async function softRemoveDocument(params: {
  documentId: string;
  actorId: string;
  reason: string;
}) {
  const doc = await prisma.storedDocument.findUnique({
    where: { id: params.documentId },
    include: { srv: { select: { id: true, status: true } } },
  });

  if (!doc) throw HttpError.notFound("Document not found.");
  if (doc.removedAt) {
    throw HttpError.conflict("Document is already removed.");
  }
  if (doc.srv?.status === "POSTED") {
    throw HttpError.conflict("Documents on a POSTED SRV cannot be removed.", {
      code: ErrorCode.INVALID_STATUS_TRANSITION,
    });
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.storedDocument.update({
      where: { id: params.documentId },
      data: {
        removedAt: new Date(),
        removedById: params.actorId,
        removeReason: params.reason,
      },
    });

    if (doc.srv) {
      await tx.srvEvent.create({
        data: {
          srvId: doc.srv.id,
          action: "DOCUMENT_REMOVED",
          fromStatus: doc.srv.status,
          toStatus: doc.srv.status,
          actorId: params.actorId,
          note: params.reason,
        },
      });
    }

    await record(
      {
        actorId: params.actorId,
        action: "DOCUMENT_REMOVED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "StoredDocument",
        recordId: params.documentId,
        newValues: { reason: params.reason },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return updated;
  });
}
