// src/shared/audit/audit.context.ts
/**
 * @file Express middleware that supports auditing: request IDs and per-route
 * audit labels.
 */
import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import type { AuditRouteContext } from "./audit.types";

/**
 * Assigns a request ID (honouring a valid inbound `x-request-id`) and echoes it
 * in the response. Mount it FIRST so logs, audit rows and error bodies share
 * one ID.
 *
 * @returns {RequestHandler}
 */
export function requestId(): RequestHandler {
  return (request, response, next) => {
    const inbound = request.get("x-request-id");
    const id =
      inbound && /^[\w-]{8,64}$/.test(inbound) ? inbound : randomUUID();
    request.requestId = id;
    response.setHeader("x-request-id", id);
    next();
  };
}

/**
 * Labels a route so that, if it fails, the error handler can write a correct
 * FAILURE audit row (module, action, record type and record id).
 *
 * @param {AuditRouteContext} context
 * @returns {RequestHandler}
 *
 * @example
 * router.post(
 *   "/:id/approve",
 *   authenticate,
 *   auditContext({ module: AuditModule.REQUISITIONS, action: AuditAction.APPROVE, recordType: "Requisition" }),
 *   requisitionController.approve,
 * );
 */
export function auditContext(context: AuditRouteContext): RequestHandler {
  return (request, _response, next) => {
    request.auditContext = context;
    next();
  };
}
