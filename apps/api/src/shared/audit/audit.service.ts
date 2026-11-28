/**
 * @file Audit service. The only code allowed to write to `audit_logs`.
 *
 * Two write paths with deliberately different failure behaviour:
 *  - SUCCESS rows are written INSIDE the business transaction and throw on
 *    failure, so no stock movement or approval can commit without its audit row.
 *  - FAILURE rows are written OUTSIDE any transaction (a rolled-back transaction
 *    would roll its own audit row back) and never throw.
 */
import type { Request } from "express";
import type { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../lib/prisma"; // adjust to your Prisma client module
import type { FailureContext } from "../middleware/error.handler";
import { sanitizeForAudit } from "./audit.sanitize";
import {
  AuditModule,
  AuditResult,
  type AuditDetails,
  type AuditEntryInput,
} from "./audit.types";

/**
 * Anything that exposes `auditLog`: the root client or a transaction client.
 * @typedef {Pick<Prisma.TransactionClient, "auditLog">} AuditClient
 */
export type AuditClient = Pick<Prisma.TransactionClient, "auditLog">;

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Request metadata attached to every audit row.
 * @param {Request} request
 * @returns {Pick<AuditEntryInput, "actorUserId"|"ipAddress"|"userAgent"|"requestId">}
 */
export function getRequestMeta(
  request: Request,
): Pick<
  AuditEntryInput,
  | "actorId"
  | "actorUsername"
  | "sessionId"
  | "ipAddress"
  | "userAgent"
  | "requestId"
> {
  // Adjust to the shape your auth middleware puts on request.user
  const user = (
    request as Request & {
      user?: { id?: string; username?: string; sessionId?: string };
    }
  ).user;
  return {
    actorId: user?.id ?? null,
    actorUsername: user?.username ?? null,
    sessionId: user?.sessionId ?? null,
    ipAddress: request.ip,
    userAgent: request.get("user-agent")?.slice(0, 512),
    requestId: request.requestId,
  };
}

/**
 * Inserts one audit row. Throws if the insert fails.
 *
 * @param {AuditEntryInput} entry
 * @param {AuditClient} [client=prisma] Pass the transaction client (`tx`) to
 * make the audit row part of the same transaction as the business change.
 * @returns {Promise<void>}
 * @throws {Error} When the database write fails (caller's transaction rolls back).
 */
export async function record(
  entry: AuditEntryInput,
  client: AuditClient = prisma,
): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      actorUsername: entry.actorUsername ?? null,
      action: entry.action,
      module: entry.module,
      recordType: entry.recordType ?? null,
      recordId: entry.recordId ?? null,
      oldValues: sanitizeForAudit(entry.oldValues),
      newValues: sanitizeForAudit(entry.newValues),
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent ?? null,
      sessionId: entry.sessionId ?? null,
      requestId: entry.requestId ?? null,
      result: entry.result,
      failureReason: entry.failureReason ?? null,
    },
  });
}

/**
 * Records a SUCCESS for the current request. Call it inside the same
 * `prisma.$transaction` as the change it describes.
 *
 * @param {Request} request
 * @param {AuditDetails} details
 * @param {AuditClient} [client=prisma]
 * @returns {Promise<void>}
 * @throws {Error} When the write fails. Let it propagate so the transaction rolls back.
 *
 * @example
 * await prisma.$transaction(async (tx) => {
 *   const updated = await tx.requisition.update({ where: { id }, data: { status: "APPROVED_BY_DEPARTMENT_HEAD" } });
 *   await recordFromRequest(request, {
 *     action: AuditAction.APPROVE,
 *     module: AuditModule.REQUISITIONS,
 *     recordType: "Requisition",
 *     recordId: id,
 *     oldValues: { status: existing.status },
 *     newValues: { status: updated.status },
 *   }, tx);
 * });
 */
export async function recordFromRequest(
  request: Request,
  details: AuditDetails,
  client: AuditClient = prisma,
): Promise<void> {
  await record(
    { ...details, ...getRequestMeta(request), result: AuditResult.SUCCESS },
    client,
  );
}

/**
 * Decides whether a failed request is worth an audit row. Mutating requests
 * are always audited (spec: every failed create/approve/issue/etc.). Reads are
 * audited only for 401/403, which are security signals. Reads that merely
 * 404 or 500 are not actions and would only add noise.
 *
 * @param {string} method HTTP method.
 * @param {number} status Response status.
 * @returns {boolean}
 */
export function shouldAuditFailure(method: string, status: number): boolean {
  if (status < 400) return false;
  if (MUTATING_METHODS.has(method.toUpperCase())) return true;
  return status === 401 || status === 403;
}

/**
 * Failure hook for `createErrorHandler({ onFailure })`. Never throws.
 *
 * The record is labelled from `request.auditContext` (set by `auditContext()`).
 * Unlabelled routes fall back to module UNSPECIFIED with the path stored, so
 * nothing is lost, but label every mutating route.
 *
 * @param {FailureContext} context
 * @returns {Promise<void>}
 */
export async function recordFailure(context: FailureContext): Promise<void> {
  const { request, status, code } = context;
  if (!shouldAuditFailure(request.method, status)) return;

  try {
    const route = request.auditContext;
    const recordIdParam = route?.recordIdParam ?? "id";
    const rawId = request.params?.[recordIdParam];

    await record({
      ...getRequestMeta(request),
      // The error handler's ID wins if no requestId() middleware ran.
      requestId: request.requestId ?? context.requestId,
      action: route?.action ?? request.method,
      module: route?.module ?? AuditModule.UNSPECIFIED,
      recordType: route?.recordType ?? "Request",
      recordId: typeof rawId === "string" ? rawId : null,
      newValues: route
        ? { status }
        : { status, path: request.originalUrl.split("?")[0] },
      result: AuditResult.FAILURE,
      failureReason: code,
    });
  } catch (auditError) {
    // Last resort: the audit store itself is failing. Surface loudly in logs
    // (alert on this message) but never mask the original error response.
    console.error({
      message: "AUDIT_WRITE_FAILED",
      requestId: context.requestId,
      status,
      code,
      auditError,
    });
  }
}

/**
 * Records an audit row without throwing. Use for events outside a transaction
 * where an audit failure must not break the flow, e.g. failed logins. Pass the
 * attempted username in `newValues` (never the password).
 *
 * @param {AuditEntryInput} entry
 * @returns {Promise<void>}
 */
export async function recordSafe(entry: AuditEntryInput): Promise<void> {
  try {
    await record(entry);
  } catch (auditError) {
    console.error({
      message: "AUDIT_WRITE_FAILED",
      entry: { ...entry, oldValues: undefined, newValues: undefined },
      auditError,
    });
  }
}
