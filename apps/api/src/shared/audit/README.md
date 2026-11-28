# Stores Management System: Backend Conventions

This document describes how **auditing**, **error handling** and **API responses** work in the backend, and the rules every controller and service must follow.

- [1. Overview](#1-overview)
- [2. File map](#2-file-map)
- [3. How a request flows](#3-how-a-request-flows)
- [4. Auditing](#4-auditing)
- [5. Error handling](#5-error-handling)
- [6. Response shapes](#6-response-shapes)
- [7. Writing a controller and service](#7-writing-a-controller-and-service)
- [8. New endpoint checklist](#8-new-endpoint-checklist)
- [9. Rules and pitfalls](#9-rules-and-pitfalls)

---

## 1. Overview

Three pieces work together:

| Piece                     | Responsibility                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| **HttpError + ErrorCode** | A single way to signal an expected failure, with a stable machine-readable code.                |
| **Global error handler**  | Turns any thrown error into one JSON shape, logs it, and reports failures to the audit service. |
| **Audit service**         | Writes an append-only record of every action (success or failure) to the `audit_logs` table.    |

Design rules (from the project spec):

1. Every create, update, approval, rejection, issuance, adjustment and disposal is audited.
2. Audit records are append-only. They cannot be edited or deleted, not even by admins.
3. A successful action and its audit record **commit together** or not at all.
4. A failed request is still audited, and an audit outage never hides the real error from the client.
5. Clients branch on `error.code`, never on `error.message`.

---

## 2. File map

```text
src/
├── errors/
│   └── http.errors.ts        # ErrorCode constants, HttpError class and factories
├── middleware/
│   └── error-handler.ts      # createErrorHandler(): maps, logs, audits, responds
|   |
|   shared/
|   |
|    audit/
│   ├── audit.types.ts        # AuditEntryInput, AuditDetails, AuditRouteContext, AuditModule
│   ├── audit.sanitize.ts     # redaction, JSON-safe conversion, diffValues()
│   ├── audit.context.ts      # requestId() and auditContext() middleware
│   └── audit.service.ts      # record(), recordFromRequest(), recordFailure(), recordSafe()
├── types/
│   └── express.d.ts          # adds request.requestId and request.auditContext
└── app.ts                    # wiring and registration order

prisma/
├── schema.prisma             # AuditLog model + AuditResult enum
└── migrations/
    └── <timestamp>_audit_log_append_only/migration.sql   # DB triggers blocking UPDATE/DELETE/TRUNCATE
```

### `errors/http.errors.ts`

- **`ErrorCode`**: constant object of all error codes (`FORBIDDEN`, `SEPARATION_OF_DUTIES`, `INSUFFICIENT_STOCK`, ...). Share it with the frontend.
- **`HttpError`**: the error class for expected failures. Carries `status`, `code`, optional `details`, and `expose` (true when status < 500).
- **Factories**: `badRequest`, `unauthorized`, `forbidden`, `notFound`, `conflict`, `unprocessable`, `tooManyRequests`, `serviceUnavailable`.

### `middleware/error-handler.ts`

- **`mapError(error)`**: converts any thrown value into `{ status, code, message, details? }`. Handles `ZodError`, `HttpError`, Prisma errors, and body-parser errors (malformed JSON, payload too large). Anything unknown becomes a generic 500.
- **`logError(...)`**: logs 5xx at `error` level (with the raw error) and 4xx at `warn` level (without it).
- **`createErrorHandler({ onFailure })`**: returns the Express error middleware. Calls `onFailure` without awaiting it, so an audit problem can never delay or break the response.
- **`ErrorBody`, `FailureContext`**: exported types.

### `audit/audit.types.ts`

- **`AuditEntryInput`**: a complete audit row as accepted by `record()`.
- **`AuditDetails`**: the subset a service supplies (`action`, `module`, `recordType`, `recordId`, `oldValues`, `newValues`). Request metadata and `result` are added automatically.
- **`AuditRouteContext`**: the label attached to a route by `auditContext()`.
- **`AuditModule`**: constants for the `module` column.

### `audit/audit.sanitize.ts`

- **`toJsonSafe(value)`**: converts `Date`, `BigInt`, `Decimal` and binary values to JSON-safe forms and redacts sensitive keys (`password`, `token`, `mfaSecret`, ...).
- **`sanitizeForAudit(value)`**: applies `toJsonSafe` and enforces a 64 KB cap before storing.
- **`diffValues(before, after)`**: returns only the changed top-level fields as `{ oldValues, newValues }`.

### `audit/audit.context.ts`

- **`requestId()`**: assigns `request.requestId` (reusing a valid inbound `x-request-id`) and sets the `x-request-id` response header. Mount first.
- **`auditContext({ module, action, recordType, recordIdParam? })`**: per-route label so a failed request can be audited with the correct module, action and record.

### `audit/audit.service.ts`

- **`getRequestMeta(request)`**: extracts `actorId`, `actorUsername`, `sessionId`, `ipAddress`, `userAgent`, `requestId`.
- **`record(entry, client?)`**: inserts one audit row. **Throws** on failure. Pass a transaction client to join a transaction.
- **`recordFromRequest(request, details, client?)`**: writes a SUCCESS row using request metadata. Use inside services.
- **`recordFailure(context)`**: failure hook for the error handler. **Never throws.**
- **`shouldAuditFailure(method, status)`**: decides whether a failed request is audited.
- **`recordSafe(entry)`**: writes a row but never throws. Use for failed logins and other non-transactional events.

---

## 3. How a request flows

```text
Request
  │
  ▼
requestId()                      sets request.requestId + x-request-id header
  │
  ▼
body parsers / security / auth   auth sets request.user { id, username, sessionId, ... }
  │
  ▼
auditContext({...})              labels the route (module, action, recordType)
  │
  ▼
controller ──► service ──► prisma.$transaction
                              ├─ business writes (tx.requisition.update, ...)
                              └─ recordFromRequest(request, details, tx)   ← same transaction
  │
  ├── success ─► controller returns { data }
  │
  └── anything thrown ─► createErrorHandler
                           ├─ mapError()              → { status, code, message, details }
                           ├─ logError()              → console (warn for 4xx, error for 5xx)
                           ├─ onFailure = recordFailure()
                           │     ├─ shouldAuditFailure()?
                           │     └─ record({ result: FAILURE, failureReason: code })   (own write, no transaction)
                           └─ response.status(status).json({ error: { code, message, requestId, details? } })
```

### How data is passed between functions

| From                | To                  | Data                                                                    |
| ------------------- | ------------------- | ----------------------------------------------------------------------- |
| `requestId()`       | everything          | `request.requestId`                                                     |
| auth middleware     | `getRequestMeta`    | `request.user` (`id`, `username`, `sessionId`)                          |
| `auditContext()`    | `recordFailure`     | `request.auditContext` (`module`, `action`, `recordType`)               |
| controller          | service             | validated input + `request` (for audit metadata)                        |
| service             | `recordFromRequest` | `AuditDetails` + transaction client `tx`                                |
| `recordFromRequest` | `record`            | full `AuditEntryInput` (details + request metadata + `result: SUCCESS`) |
| `record`            | `sanitizeForAudit`  | `oldValues`, `newValues`                                                |
| thrown error        | `mapError`          | any                                                                     |
