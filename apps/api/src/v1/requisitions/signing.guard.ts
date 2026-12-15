/**
 * @file Shared signing preconditions helper for workflow actions:
 * enforces recent re-authentication (respecting REAUTH_WINDOW_MINUTES and
 * SKIP_SIGNING_REAUTH in non-production), reads `signature_image_required`
 * from SystemSetting (default true), verifies active signature image when
 * required, and computes deterministic document content hash.
 */
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma";
import { ErrorCode, HttpError } from "../../shared/errors/http.errors";
import { generateDocumentContentHash } from "./signature.hash";

const DEFAULT_REAUTH_WINDOW_MINUTES = 5;

export function assertSigningReauth(
  lastReauthAt: Date | null | undefined,
): void {
  const skipInDev =
    process.env.NODE_ENV !== "production" &&
    process.env.SKIP_SIGNING_REAUTH === "true";
  if (skipInDev) return;

  const rawMinutes = Number(process.env.REAUTH_WINDOW_MINUTES);
  const windowMinutes =
    Number.isFinite(rawMinutes) && rawMinutes > 0
      ? rawMinutes
      : DEFAULT_REAUTH_WINDOW_MINUTES;
  const maxAgeMs = windowMinutes * 60 * 1000;

  if (
    !lastReauthAt ||
    Date.now() - new Date(lastReauthAt).getTime() > maxAgeMs
  ) {
    throw HttpError.unauthorized(
      "Recent re-authentication is required before signing this action.",
      ErrorCode.REAUTH_REQUIRED,
    );
  }
}

export async function isSignatureImageRequired(
  db: Pick<Prisma.TransactionClient, "systemSetting"> = prisma,
): Promise<boolean> {
  const setting = await db.systemSetting.findUnique({
    where: { key: "signature_image_required" },
    select: { value: true },
  });
  if (!setting) return true;
  if (typeof setting.value === "boolean") return setting.value;
  if (typeof setting.value === "string") {
    return setting.value.toLowerCase() !== "false";
  }
  return true;
}

/**
 * Asserts that `userId` has an active signature image uploaded when
 * `signature_image_required` is enabled (default `true`).
 *
 * @param {string} userId
 * @param {Pick<Prisma.TransactionClient, "systemSetting" | "userSignature">} [db]
 * @throws {HttpError} 422 SIGNATURE_IMAGE_REQUIRED when missing.
 */
export async function assertHasActiveSignature(
  userId: string,
  db: Pick<
    Prisma.TransactionClient,
    "systemSetting" | "userSignature"
  > = prisma,
): Promise<void> {
  const required = await isSignatureImageRequired(db);
  if (!required) return;

  const activeSignature = await db.userSignature.findFirst({
    where: { userId, isActive: true },
    select: { id: true },
  });

  if (!activeSignature) {
    throw new HttpError(
      422,
      "A signature image is required before creating or signing a requisition. Please upload your signature in My account.",
      { code: ErrorCode.SIGNATURE_IMAGE_REQUIRED },
    );
  }
}

export async function prepareSigningContext(params: {
  tx: Prisma.TransactionClient;
  signerId: string;
  lastReauthAt: Date | null | undefined;
  canonicalPayload: unknown;
}) {
  const { tx, signerId, lastReauthAt, canonicalPayload } = params;
  assertSigningReauth(lastReauthAt);

  const required = await isSignatureImageRequired(tx);
  const signer = await tx.user.findUnique({
    where: { id: signerId },
    select: {
      id: true,
      fullName: true,
      rank: true,
      status: true,
      deletedAt: true,
      signatureImages: {
        where: { isActive: true },
        orderBy: { uploadedAt: "desc" },
        select: { id: true, sha256: true },
        take: 1,
      },
    },
  });

  if (!signer || signer.deletedAt || signer.status !== "ACTIVE") {
    throw HttpError.unauthorized("Signer account is inactive or not found.");
  }

  const activeSignature = signer.signatureImages[0] ?? null;
  if (required && !activeSignature) {
    throw new HttpError(
      422,
      "A signature image is required before signing. Please upload your signature in My account.",
      { code: ErrorCode.SIGNATURE_IMAGE_REQUIRED },
    );
  }

  const contentHash = generateDocumentContentHash(canonicalPayload);

  return {
    signerNameSnapshot: signer.fullName,
    signerRankSnapshot: signer.rank ?? null,
    signatureImageId: activeSignature?.id ?? null,
    signatureSha256: activeSignature?.sha256 ?? null,
    contentHash,
  };
}
