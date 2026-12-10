/**
 * @file Shared audit types and constants.
 */
import { AuditResult } from "../../generated/prisma/client";

export { AuditResult };

/**
 * Standard audit actions. `action` is stored as a string so new ones can be
 * added without a migration.
 * @readonly
 */
export const AuditAction = {
  CREATE: "CREATE",
  UPDATE: "UPDATE",
  DELETE: "DELETE",
  SUBMIT: "SUBMIT",
  APPROVE: "APPROVE",
  REJECT: "REJECT",
  RETURN: "RETURN",
  CANCEL: "CANCEL",
  RECEIVE: "RECEIVE",
  ISSUE: "ISSUE",
  ADJUST: "ADJUST",
  DISPOSE: "DISPOSE",
  LOGIN: "LOGIN",
  LOGOUT: "LOGOUT",
  PASSWORD_RESET: "PASSWORD_RESET",
  ROLE_ASSIGN: "ROLE_ASSIGN",
  REAUTH: "REAUTH",
} as const;

/**
 * Modules, mirroring the frontend `features/` folders.
 * @readonly
 */
export const AuditModule = {
  AUTH: "AUTH",
  ACCOUNT: "ACCOUNT",
  USERS: "USERS",
  ROLES: "ROLES",
  REQUISITIONS: "REQUISITIONS",
  SUPPLIERS: "SUPPLIERS",
  LPOS: "LPOS",
  DELIVERIES: "DELIVERIES",
  INVENTORY: "INVENTORY",
  ISSUANCE: "ISSUANCE",
  STOCK_CONTROL: "STOCK_CONTROL",
  STOCKTAKING: "STOCKTAKING",
  ADJUSTMENTS: "ADJUSTMENTS",
  DISPOSAL: "DISPOSAL",
  REPORTS: "REPORTS",
  SYSTEM: "SYSTEM",
  UNSPECIFIED: "UNSPECIFIED",
  DEPARTMENT: "DEPARTMENT",
  ROLE: "ROLE",
  REQUISITION: "REQUISITION",
  SIV: "SIV",
  LEDGER: "LEDGER",
  ITEM: "ITEM",
  SIGNATURE: "SIGNATURE",
  NOTIFICATION: "NOTIFICATION",
} as const;
/**
 * Full audit entry as stored.
 * @typedef {object} AuditEntryInput
 * @property {string|null} [actorUserId] Acting user. Null when unauthenticated.
 * @property {string} action One of {@link AuditAction} (or a custom string).
 * @property {string} module One of {@link AuditModule}.
 * @property {string} recordType Entity name, e.g. "Requisition", "SRV".
 * @property {string|null} [recordId] Primary key of the affected record.
 * @property {unknown} [oldValues] State before the change (sanitised before storage).
 * @property {unknown} [newValues] State after the change (sanitised before storage).
 * @property {AuditResult} result SUCCESS or FAILURE.
 * @property {string} [failureCode] Error code when `result` is FAILURE.
 * @property {string} [ipAddress]
 * @property {string} [userAgent]
 * @property {string} [requestId]
 */

export type AuditEntryInput = {
  actorId?: string | null;
  actorUsername?: string | null;
  action: string;
  module: string;
  recordType?: string | null;
  recordId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
  result: AuditResult;
  failureReason?: string;
  ipAddress?: string;
  userAgent?: string;
  sessionId?: string | null;
  requestId?: string;
};

/**
 * What a service supplies for a success record; request metadata and `result`
 * are filled in by `recordFromRequest`.
 * @typedef {object} AuditDetails
 */
export type AuditDetails = Pick<
  AuditEntryInput,
  "action" | "module" | "recordType" | "recordId" | "oldValues" | "newValues"
>;

/**
 * Per-route audit description attached by the `auditContext()` middleware.
 * Lets the error handler label a failed request correctly.
 * @typedef {object} AuditRouteContext
 * @property {string} module
 * @property {string} action
 * @property {string} recordType
 * @property {string} [recordIdParam] Route param holding the record id (default "id").
 */
export type AuditRouteContext = {
  module: string;
  action: string;
  recordType: string;
  recordIdParam?: string;
};
