import { createHash, randomUUID } from "node:crypto";
import { prisma } from "../../../lib/prisma";
import { getStorageProvider } from "../../../shared/storage/local.storage.provider";
import { record } from "../../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../../shared/errors/http.errors";
import type {
  STORED_DOCUMENT_KINDS,
  UploadSrvDocumentQuery,
} from "../schemas/srv.schema";

type SupportedImageMime = "image/jpeg" | "image/png" | "image/webp";

const IMAGE_EXTENSIONS: Record<SupportedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const ALLOWED_DOCUMENT_MIMES = new Set<string>(Object.keys(IMAGE_EXTENSIONS));

export interface DocumentAccessActor {
  actorId: string;
  stationId: string;
  roles: string[];
}

function canAccessStationDocument(
  actor: DocumentAccessActor,
  docStationId: string,
): boolean {
  if (actor.roles.includes("SUPER_ADMIN")) return true;
  return actor.stationId === docStationId;
}

function detectImageMimeFromMagicBytes(buf: Buffer): SupportedImageMime | null {
  if (
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return "image/jpeg";
  }

  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "image/png";
  }

  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export interface IntakePhotoItem {
  id: string;
  kind: (typeof STORED_DOCUMENT_KINDS)[number];
  page: number;
  fileName: string | null;
  url: string;
  mimeType: string;
  sizeBytes: number;
  description: string | null;
  createdAt: string;
}

export function toIntakePhotoItem(doc: {
  id: string;
  kind: (typeof STORED_DOCUMENT_KINDS)[number];
  pageNumber: number;
  mimeType: string;
  sizeBytes: number;
  originalFileName?: string | null;
  description: string | null;
  uploadedAt: Date;
}): IntakePhotoItem {
  return {
    id: doc.id,
    kind: doc.kind,
    page: doc.pageNumber,
    fileName: doc.originalFileName ?? null,
    url: `/api/v1/stores/documents/${doc.id}/file`,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    description: doc.description,
    createdAt: doc.uploadedAt.toISOString(),
  };
}

export async function uploadSrvDocument(
  actor: DocumentAccessActor,
  srvId: string,
  query: UploadSrvDocumentQuery,
  file: { buffer: Buffer; mimeType: string; originalFileName?: string },
): Promise<IntakePhotoItem> {
  if (!Buffer.isBuffer(file.buffer) || file.buffer.byteLength === 0) {
    throw new HttpError(400, "Empty image payload.", {
      code: ErrorCode.VALIDATION_ERROR,
    });
  }

  const detectedMime = detectImageMimeFromMagicBytes(file.buffer);
  if (!detectedMime) {
    throw new HttpError(
      415,
      "Unsupported or invalid image binary. Allowed: JPEG, PNG, WebP.",
      { code: ErrorCode.UNSUPPORTED_MEDIA_TYPE },
    );
  }

  const normalizedHeaderMime = file.mimeType.trim().toLowerCase();
  if (
    normalizedHeaderMime in IMAGE_EXTENSIONS &&
    normalizedHeaderMime !== detectedMime
  ) {
    throw new HttpError(
      415,
      `Content-Type (${normalizedHeaderMime}) does not match file signature (${detectedMime}).`,
      { code: ErrorCode.UNSUPPORTED_MEDIA_TYPE },
    );
  }

  const ext = IMAGE_EXTENSIONS[detectedMime];
  const mimeType = detectedMime;

  const srv = await prisma.srv.findFirst({
    where: { id: srvId },
    select: { id: true, stationId: true, status: true, recordedById: true },
  });
  if (!srv) throw HttpError.notFound("SRV not found.");
  if (!canAccessStationDocument(actor, srv.stationId)) {
    throw HttpError.forbidden("SRV belongs to another station.");
  }
  if (srv.status !== "DRAFT") {
    throw HttpError.conflict("Documents can only be uploaded to DRAFT SRVs.");
  }
  if (
    !actor.roles.includes("SUPER_ADMIN") &&
    srv.recordedById !== actor.actorId
  ) {
    throw HttpError.forbidden("Only the SRV recorder can upload documents.");
  }

  const sha256 = createHash("sha256").update(file.buffer).digest("hex");
  const storageKey = `srvs/${srvId}/${query.kind.toLowerCase()}/${randomUUID()}.${ext}`;
  const storage = getStorageProvider();
  const stored = await storage.put(storageKey, file.buffer, mimeType);

  const doc = await prisma.$transaction(async (tx) => {
    const created = await tx.storedDocument.create({
      data: {
        srvId,
        kind: query.kind,
        pageNumber: query.page,
        storageKey: stored.storageKey,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        sha256,
        originalFileName: file.originalFileName ?? null,
        description: query.description ?? null,
        uploadedById: actor.actorId,
      },
    });

    await tx.srvEvent.create({
      data: {
        srvId,
        action: "DOCUMENT_ADDED",
        fromStatus: "DRAFT",
        toStatus: "DRAFT",
        actorId: actor.actorId,
        note: `Uploaded ${query.kind} (page ${query.page})`,
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_DOCUMENT_UPLOADED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "StoredDocument",
        recordId: created.id,
        newValues: { srvId, kind: query.kind, pageNumber: query.page, sha256 },
        result: AuditResult.SUCCESS,
      },
      tx,
    );

    return created;
  });

  return toIntakePhotoItem(doc);
}

export async function getStoresDocumentMetadata(
  actor: DocumentAccessActor,
  docId: string,
) {
  const doc = await prisma.storedDocument.findFirst({
    where: { id: docId, removedAt: null },
    select: {
      id: true,
      srvId: true,
      kind: true,
      pageNumber: true,
      mimeType: true,
      sizeBytes: true,
      originalFileName: true,
      description: true,
      uploadedAt: true,
      srv: { select: { stationId: true } },
    },
  });

  if (!doc) throw HttpError.notFound("Document not found.");
  if (!canAccessStationDocument(actor, doc.srv.stationId)) {
    throw HttpError.forbidden("Document belongs to another station.");
  }

  return {
    ...toIntakePhotoItem(doc),
    srvId: doc.srvId,
  };
}

export async function getStoresDocumentFile(
  actor: DocumentAccessActor,
  docId: string,
) {
  const doc = await prisma.storedDocument.findFirst({
    where: { id: docId, removedAt: null },
    select: {
      id: true,
      storageKey: true,
      mimeType: true,
      originalFileName: true,
      srv: { select: { stationId: true } },
    },
  });

  if (!doc) throw HttpError.notFound("Document not found.");
  if (!canAccessStationDocument(actor, doc.srv.stationId)) {
    throw HttpError.forbidden("Document belongs to another station.");
  }

  const contentType = ALLOWED_DOCUMENT_MIMES.has(doc.mimeType)
    ? doc.mimeType
    : "application/octet-stream";

  const buffer = await getStorageProvider().get(doc.storageKey);
  if (!buffer) throw HttpError.notFound("Stored file missing.");

  return {
    buffer,
    mimeType: contentType,
    originalFileName: doc.originalFileName,
  };
}

export async function softDeleteSrvDocument(
  actor: DocumentAccessActor,
  srvId: string,
  docId: string,
  reason?: string,
): Promise<void> {
  const doc = await prisma.storedDocument.findFirst({
    where: {
      id: docId,
      srvId,
      removedAt: null,
    },
    select: {
      id: true,
      kind: true,
      srv: { select: { stationId: true, status: true, recordedById: true } },
    },
  });

  if (!doc) throw HttpError.notFound("Document not found.");
  if (!canAccessStationDocument(actor, doc.srv.stationId)) {
    throw HttpError.forbidden("Document belongs to another station.");
  }
  if (doc.srv.status !== "DRAFT") {
    throw HttpError.conflict("Documents on non-DRAFT SRVs cannot be removed.");
  }
  if (
    !actor.roles.includes("SUPER_ADMIN") &&
    doc.srv.recordedById !== actor.actorId
  ) {
    throw HttpError.forbidden("Only the SRV recorder can remove documents.");
  }

  const removeReason = reason?.trim() || "Removed from draft before submission";

  await prisma.$transaction(async (tx) => {
    await tx.storedDocument.update({
      where: { id: docId },
      data: {
        removedAt: new Date(),
        removedById: actor.actorId,
        removeReason,
      },
    });

    await record(
      {
        actorId: actor.actorId,
        action: "SRV_DOCUMENT_REMOVED",
        module: AuditModule.STOCK_CONTROL,
        recordType: "StoredDocument",
        recordId: docId,
        oldValues: { srvId, kind: doc.kind, removedAt: null },
        newValues: { srvId, kind: doc.kind, removeReason },
        result: AuditResult.SUCCESS,
      },
      tx,
    );
  });
}

export async function softDeleteStoresDocument(
  actor: DocumentAccessActor,
  docId: string,
  reason?: string,
): Promise<void> {
  const doc = await prisma.storedDocument.findFirst({
    where: { id: docId, removedAt: null },
    select: { id: true, srvId: true },
  });
  if (!doc) throw HttpError.notFound("Document not found.");
  await softDeleteSrvDocument(actor, doc.srvId, docId, reason);
}

export async function getSrvDocumentContent(
  actor: DocumentAccessActor,
  srvId: string,
  docId: string,
) {
  const doc = await prisma.storedDocument.findFirst({
    where: { id: docId, srvId, removedAt: null },
    select: {
      storageKey: true,
      mimeType: true,
      originalFileName: true,
      srv: { select: { stationId: true } },
    },
  });
  if (!doc) throw HttpError.notFound("Document not found.");
  if (!canAccessStationDocument(actor, doc.srv.stationId)) {
    throw HttpError.forbidden("Document belongs to another station.");
  }

  const buffer = await getStorageProvider().get(doc.storageKey);
  if (!buffer) throw HttpError.notFound("Stored file missing.");

  return {
    buffer,
    mimeType: doc.mimeType,
    originalFileName: doc.originalFileName,
  };
}
