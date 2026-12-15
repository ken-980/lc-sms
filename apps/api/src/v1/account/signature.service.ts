/**
 * @file Signature image processing, storage, lifecycle, and document-scoped
 * visibility authorization under `/api/v1/account`.
 */
import { createHash } from "node:crypto";
import type { Request } from "express";
import sharp from "sharp";
import { prisma } from "../../lib/prisma";
import { getRequestMeta, record } from "../../shared/audit/audit.service";
import { AuditModule, AuditResult } from "../../shared/audit/audit.types";
import { ErrorCode, HttpError } from "../../shared/errors/http.errors";
import type { RedisSession } from "../../shared/services/session.store.service";
import { getStorageProvider } from "../../shared/storage/local.storage.provider";

export const MAX_SIGNATURE_RAW_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_SIGNATURE_OUTPUT_BYTES = 300 * 1024; // 300 KB
const MIN_SIGNATURE_WIDTH = 150;
const ALLOWED_SIGNATURE_FORMATS = new Set(["png", "jpeg"]);

export interface ProcessedSignature {
  buffer: Buffer;
  sha256: string;
  width: number;
  height: number;
  sizeBytes: number;
  previewDataUrl: string;
}

/**
 * Validates raw PNG/JPEG signature bytes, strips metadata, trims margins,
 * converts to a transparent-background dark-ink PNG fitted within 600x200
 * (without enlarging), and enforces size and non-emptiness bounds.
 *
 * @param {Buffer} rawBuffer Raw uploaded file bytes.
 * @returns {Promise<ProcessedSignature>}
 */
export async function processSignatureImage(
  rawBuffer: Buffer,
): Promise<ProcessedSignature> {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.byteLength === 0) {
    throw HttpError.badRequest("Signature image file is empty.");
  }

  if (rawBuffer.byteLength > MAX_SIGNATURE_RAW_BYTES) {
    throw new HttpError(413, "Signature image must be 5 MB or smaller.", {
      code: ErrorCode.PAYLOAD_TOO_LARGE,
    });
  }

  const probe = sharp(rawBuffer, { failOn: "error" });
  const meta = await probe.metadata();
  if (!meta.format || !ALLOWED_SIGNATURE_FORMATS.has(meta.format)) {
    throw HttpError.badRequest(
      "Only PNG and JPEG signature images are accepted.",
    );
  }

  if ((meta.width ?? 0) < MIN_SIGNATURE_WIDTH) {
    throw HttpError.badRequest(
      `Signature image is too small. Minimum width is ${MIN_SIGNATURE_WIDTH}px.`,
    );
  }

  // Rotate according to EXIF, strip metadata, trim empty borders, and fit inside 600x200
  const trimmedBuffer = await sharp(rawBuffer, { failOn: "error" })
    .rotate()
    .trim()
    .resize(600, 200, { fit: "inside", withoutEnlargement: true })
    .png({ compressionLevel: 9, palette: false })
    .toBuffer();

  // Extract raw RGBA pixels to convert dark ink onto a transparent canvas
  // and reject near-blank images where almost no dark pixels exist.
  const { data, info } = await sharp(trimmedBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let darkInkPixels = 0;
  const totalPixels = info.width * info.height;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const a = data[i + 3]!;
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;

    if (a > 20 && luminance < 225) {
      darkInkPixels += 1;
      // Darken ink smoothly while preserving anti-aliased edge alpha
      const inkFactor = Math.max(0.15, luminance / 225);
      data[i] = Math.round(25 * inkFactor);
      data[i + 1] = Math.round(30 * inkFactor);
      data[i + 2] = Math.round(45 * inkFactor);
      data[i + 3] = a;
    } else {
      data[i + 3] = 0;
    }
  }

  if (totalPixels === 0 || darkInkPixels < Math.max(25, totalPixels * 0.002)) {
    throw HttpError.badRequest(
      "Signature image appears blank or too faint. Please provide a clearer signature.",
    );
  }

  const finalPng = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png({ compressionLevel: 9 })
    .toBuffer();

  if (finalPng.byteLength > MAX_SIGNATURE_OUTPUT_BYTES) {
    throw HttpError.badRequest(
      "Processed signature exceeds the 300 KB limit. Please use a simpler signature image.",
    );
  }

  const outMeta = await sharp(finalPng).metadata();
  const sha256 = createHash("sha256").update(finalPng).digest("hex");

  return {
    buffer: finalPng,
    sha256,
    width: outMeta.width ?? info.width,
    height: outMeta.height ?? info.height,
    sizeBytes: finalPng.byteLength,
    previewDataUrl: `data:image/png;base64,${finalPng.toString("base64")}`,
  };
}

export const signatureService = {
  async getCurrentSignatureSummary(userId: string) {
    const active = await prisma.userSignature.findFirst({
      where: { userId, isActive: true },
      orderBy: { uploadedAt: "desc" },
      select: {
        id: true,
        storageKey: true,
        sizeBytes: true,
        uploadedAt: true,
      },
    });

    if (!active) {
      return { hasSignature: false, current: null };
    }

    let width: number | null = null;
    let height: number | null = null;
    try {
      const buf = await getStorageProvider().get(active.storageKey);
      if (buf) {
        const meta = await sharp(buf).metadata();
        width = meta.width ?? null;
        height = meta.height ?? null;
      }
    } catch {
      width = null;
      height = null;
    }

    return {
      hasSignature: true,
      current: {
        id: active.id,
        uploadedAt: active.uploadedAt.toISOString(),
        width,
        height,
        sizeBytes: active.sizeBytes,
      },
    };
  },

  async getOwnSignatureImage(userId: string) {
    const active = await prisma.userSignature.findFirst({
      where: { userId, isActive: true },
      orderBy: { uploadedAt: "desc" },
      select: { storageKey: true, mimeType: true },
    });

    if (!active) {
      throw HttpError.notFound("No active signature image found.");
    }

    const buffer = await getStorageProvider().get(active.storageKey);
    if (!buffer) {
      throw HttpError.notFound("Signature image file not found.");
    }

    return { buffer, mimeType: active.mimeType || "image/png" };
  },

  async previewSignature(rawBuffer: Buffer) {
    const processed = await processSignatureImage(rawBuffer);
    return { previewDataUrl: processed.previewDataUrl };
  },

  async saveSignature(params: {
    req: Request;
    userId: string;
    session: RedisSession;
    rawBuffer: Buffer;
  }) {
    const { req, userId, session, rawBuffer } = params;
    const processed = await processSignatureImage(rawBuffer);
    const storageKey = `signatures/${userId}/${processed.sha256}.png`;

    await getStorageProvider().put(storageKey, processed.buffer, "image/png");

    const now = new Date();
    const meta = getRequestMeta(req);

    const saved = await prisma.$transaction(async (tx) => {
      const previousActive = await tx.userSignature.findFirst({
        where: { userId, isActive: true },
        select: { id: true, sha256: true },
      });

      if (previousActive) {
        await tx.userSignature.update({
          where: { id: previousActive.id },
          data: { isActive: false, supersededAt: now },
        });
      }

      const created = await tx.userSignature.create({
        data: {
          userId,
          storageKey,
          mimeType: "image/png",
          sizeBytes: processed.sizeBytes,
          sha256: processed.sha256,
          isActive: true,
          uploadedAt: now,
        },
        select: {
          id: true,
          sha256: true,
          sizeBytes: true,
          uploadedAt: true,
        },
      });

      await record(
        {
          ...meta,
          actorId: userId,
          actorUsername: session.username,
          sessionId: session.sessionRef,
          action: "account.signature.update",
          module: AuditModule.ACCOUNT,
          recordType: "UserSignature",
          recordId: created.id,
          oldValues: previousActive
            ? {
                previousSignatureId: previousActive.id,
                previousSha256: previousActive.sha256,
              }
            : null,
          newValues: {
            signatureId: created.id,
            sha256: created.sha256,
            sizeBytes: created.sizeBytes,
            width: processed.width,
            height: processed.height,
          },
          result: AuditResult.SUCCESS,
        },
        tx,
      );

      return created;
    });

    return {
      signature: {
        id: saved.id,
        uploadedAt: saved.uploadedAt.toISOString(),
        width: processed.width,
        height: processed.height,
        sizeBytes: saved.sizeBytes,
      },
    };
  },

  async removeSignature(params: {
    req: Request;
    userId: string;
    session: RedisSession;
  }) {
    const { req, userId, session } = params;
    const active = await prisma.userSignature.findFirst({
      where: { userId, isActive: true },
      select: { id: true, sha256: true },
    });

    if (!active) {
      throw HttpError.notFound("No active signature image to remove.");
    }

    const now = new Date();
    const meta = getRequestMeta(req);

    await prisma.$transaction(async (tx) => {
      await tx.userSignature.update({
        where: { id: active.id },
        data: { isActive: false, supersededAt: now },
      });

      await record(
        {
          ...meta,
          actorId: userId,
          actorUsername: session.username,
          sessionId: session.sessionRef,
          action: "account.signature.remove",
          module: AuditModule.ACCOUNT,
          recordType: "UserSignature",
          recordId: active.id,
          oldValues: {
            signatureId: active.id,
            sha256: active.sha256,
            isActive: true,
          },
          newValues: { isActive: false, supersededAt: now.toISOString() },
          result: AuditResult.SUCCESS,
        },
        tx,
      );
    });

    // Note: Never delete stored files referenced by DocumentSignature.
    return { removed: true };
  },

  async getDocumentSignatureImage(signatureId: string, actorUserId: string) {
    const sigImage = await prisma.userSignature.findUnique({
      where: { id: signatureId },
      select: {
        id: true,
        userId: true,
        storageKey: true,
        mimeType: true,
        documentSignatures: {
          select: {
            requisition: {
              select: {
                id: true,
                requestedById: true,
                departmentId: true,
                stationId: true,
              },
            },
            siv: {
              select: {
                id: true,
                stationId: true,
                issuedById: true,
                countersignedById: true,
                collectedById: true,
                requisition: {
                  select: {
                    requestedById: true,
                    departmentId: true,
                    stationId: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!sigImage) {
      throw HttpError.notFound("Signature image not found.");
    }

    const actor = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: {
        id: true,
        departmentId: true,
        stationId: true,
        userRoles: {
          where: { status: "ACTIVE" },
          select: { role: { select: { code: true } } },
        },
      },
    });

    if (!actor) {
      throw HttpError.unauthorized();
    }

    const roles = new Set(actor.userRoles.map((ur) => ur.role.code));
    const isReadAll =
      roles.has("SUPER_ADMIN") ||
      roles.has("SYSTEM_ADMIN") ||
      roles.has("INTERNAL_AUDITOR");

    const isOwner = sigImage.userId === actorUserId;

    const canViewLinkedDocument = sigImage.documentSignatures.some((docSig) => {
      if (docSig.requisition) {
        const r = docSig.requisition;
        if (r.requestedById === actorUserId) return true;
        if (
          actor.departmentId &&
          actor.departmentId === r.departmentId &&
          (roles.has("DEPARTMENT_HEAD") || roles.has("DEPARTMENT_STAFF"))
        ) {
          return true;
        }
        if (
          actor.stationId &&
          actor.stationId === r.stationId &&
          (roles.has("STORE_KEEPER") || roles.has("SENIOR_STORE_KEEPER"))
        ) {
          return true;
        }
      }
      if (docSig.siv) {
        const s = docSig.siv;
        if (
          s.issuedById === actorUserId ||
          s.countersignedById === actorUserId ||
          s.collectedById === actorUserId ||
          s.requisition.requestedById === actorUserId
        ) {
          return true;
        }
        if (
          actor.stationId &&
          actor.stationId === s.stationId &&
          (roles.has("STORE_KEEPER") ||
            roles.has("SENIOR_STORE_KEEPER") ||
            roles.has("STOCK_CONTROL_OFFICER") ||
            roles.has("ACCOUNTS_OFFICER"))
        ) {
          return true;
        }
      }
      return false;
    });

    if (!isOwner && !isReadAll && !canViewLinkedDocument) {
      throw HttpError.forbidden(
        "You do not have permission to view this signature image.",
      );
    }

    const buffer = await getStorageProvider().get(sigImage.storageKey);
    if (!buffer) {
      throw HttpError.notFound("Signature image file not found.");
    }

    return { buffer, mimeType: sigImage.mimeType || "image/png" };
  },
};
