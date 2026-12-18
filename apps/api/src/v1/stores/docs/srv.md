# Stock Receipts (SRV), Contracts, Photos, Conversions & Ledger Reference

**Module mount:** `/api/v1/stores` (via `src/v1/stores/stores.routes.index.ts`)

**Middleware baseline:** Every router in this module applies `authenticate` and `requireFullSession`, then enforces route-level permissions via `requirePermission(...)`. Station scope is derived from `resolveStationId(req)`—never from a client-supplied `stationId`.

---

## 1. Workflow Transitions & Segregation Rules

### SRV Lifecycle

```text
DRAFT ──(submit: recorder + re-auth + signature)──▶ PENDING_VERIFICATION
  ▲                                                        │
  │                                        ┌───────────────┼───────────────┐
  │                                        ▼               ▼               ▼
  └────(return: verifier + note;     (post: verifier   (cancel: recorder  (cancel: recorder
        voids STORE_KEEPER sig)       + re-auth + sig;    or verifier     or verifier
                                      locks & ledger)    + reason)        + reason)
                                           │               │               │
                                           ▼               ▼               ▼
                                        POSTED         CANCELLED       CANCELLED

```

### Segregation & Signature Rules

- **Draft editing & submission:** Only `recordedById` can edit `DRAFT` lines or submit. `submitSrv` requires recent re-auth (`<= 5` min), an active `UserSignatureImage`, at least one line with `quantityAccepted > 0`, and required photos for `CONTRACT_DELIVERY` (controlled by `contract_photo_required` and `srv_invoice_photo_required`).
- **Return:** `srv:verify` returns `PENDING_VERIFICATION` to `DRAFT` with a mandatory `note`, voids active `STORE_KEEPER` signatures on the SRV, records `SrvEvent(RETURNED)`, and notifies the recorder.
- **Post (Verifier Segregation):**
- Recorder is **Junior / non-Senior Storekeeper** → verifier must be a `SENIOR_STORE_KEEPER` other than `recordedById`.
- Recorder is a **`SENIOR_STORE_KEEPER`** → verifier must be a `STOCK_CONTROL_OFFICER`.
- `postSrv` executes in one transaction: lock `srvs` row → check `PENDING_VERIFICATION` & recorder signature `contentHash` → lock `stock_folios` in ascending `id` order → mark SRV `POSTED` first → insert `StockLedgerEntry` rows (`RECEIPT` or `OPENING_BALANCE`) → update `StockFolio.averageUnitCost` via weighted average (never overwriting `balance`) → sign as `SUPERVISING_OFFICER` → record `SrvEvent(POSTED)` & audit log.

- **Cancellation:** Recorder may cancel `DRAFT`; recorder or verifier may cancel `PENDING_VERIFICATION`. `POSTED` SRVs are immutable.
- **Opening Balances (`OPENING_BALANCE`):** Created only by `STOCK_CONTROL_OFFICER` with no contract/invoice and no allocated `SRV-<year>-<7 digits>` number; confirmed (posted) by a Senior Storekeeper; refuses folios that already have an `OPENING_BALANCE` entry.

### Contract Lifecycle

- `ACTIVE` → `CLOSED` (`POST /contracts/:id/close`) or `CANCELLED` (`POST /contracts/:id/cancel`).
- `PATCH /contracts/:id` allows full edits only until a `POSTED` SRV references the contract; afterward only `notes` and `status` may change.

---

## 2. Endpoint Reference

### A & B — Ledger, Items, Conversions, Categories & Units (`item.ledger.routes.ts`)

| Method & Path                                  | Permission                  | Purpose                                                                                                                             |
| ---------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/stores/ledger/folios`             | `ledger:read`               | Paginated station folios (`q`, `categoryId`, `status`, `sort`, `page`, `pageSize`) via `sendList`.                                  |
| `GET /api/v1/stores/ledger/folios/:id`         | `ledger:read`               | Station-scoped folio header; includes `maximumStock`, `minimumStock`, `reorderLevel` only for Stock Control, Accounts, and Auditor. |
| `GET /api/v1/stores/ledger/folios/:id/entries` | `ledger:read`               | Cursor-paginated ledger entries (`createdAt ASC, id ASC`) with full-range totals and `sequenceVerified`.                            |
| `GET /api/v1/stores/ledger/balances`           | `ledger:read`               | Station item balance summary (`ok` / `reorder` / `zero`) and aggregate counts.                                                      |
| `GET /api/v1/stores/items/search`              | `item:read`                 | Active item lookup for requisitions/stores with no stock quantities exposed.                                                        |
| `POST /api/v1/stores/items`                    | `item:create`               | Creates an item in the resolved station.                                                                                            |
| `PATCH /api/v1/stores/items/:id`               | `item:update`               | Updates item master fields and audits changes.                                                                                      |
| `GET /api/v1/stores/items/:id/conversions`     | `item:read`                 | Returns base unit and configured `ItemUnitConversion` rows.                                                                         |
| `PUT /api/v1/stores/items/:id/conversions`     | `item:update`               | Upserts conversions (`factorToBase > 0`, base unit forbidden); historical SRV lines keep snapshotted factors.                       |
| `GET / POST /api/v1/stores/item-categories`    | `item:read` / `item:update` | Lists or creates item categories.                                                                                                   |
| `GET / POST /api/v1/stores/units-of-measure`   | `item:read` / `item:update` | Lists or creates units of measure.                                                                                                  |
| `POST /api/v1/stores/ledger/folios`            | `ledger:manage-folios`      | Creates a station folio.                                                                                                            |

### C & D — Contracts & Document Photos (`contracts.documents.routes.ts`)

| Method & Path                                        | Permission / Guard                        | Purpose                                                                                                                                                      |
| ---------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | -------- | ------------------------------------------------ |
| `POST /api/v1/stores/contracts`                      | `contract:create`                         | Creates a station-unique contract with line items.                                                                                                           |
| `GET /api/v1/stores/contracts`                       | `contract:read`                           | Lists station contracts (`q`, `status`, `supplier`, `from`, `to`, `page`, `pageSize`).                                                                       |
| `GET /api/v1/stores/contracts/:id`                   | `contract:read`                           | Contract detail with active photos and per-line `ordered`, `received` (from `POSTED` SRVs), `remaining`, and linked SRVs.                                    |
| `GET /api/v1/stores/contracts/:id/outstanding-lines` | `contract:read`                           | Suggested SRV lines for remaining contract quantities.                                                                                                       |
| `PATCH /api/v1/stores/contracts/:id`                 | `contract:update`                         | Full edit pre-posting; notes/status only after a `POSTED` SRV.                                                                                               |
| `POST /api/v1/stores/contracts/:id/close`            | `contract:update`                         | Transitions contract to `CLOSED`.                                                                                                                            |
| `POST /api/v1/stores/contracts/:id/cancel`           | `contract:update`                         | Transitions contract to `CANCELLED` with required `reason`.                                                                                                  |
| `POST /api/v1/stores/contracts/:id/documents`        | `document:upload`                         | Raw JPEG/PNG/WebP (`<= 10 MB`), `sharp`-normalized (auto-rotate, strip metadata, max `2400px`, JPEG ~85), stored at `documents/contracts/<id>/<sha256>.jpg`. |
| `POST /api/v1/stores/srvs/:id/documents`             | `document:upload`                         | Same pipeline for SRVs (`?kind=TAX_INVOICE                                                                                                                   | DELIVERY_NOTE | CONTRACT | OTHER&page=1`); logs `SrvEvent(DOCUMENT_ADDED)`. |
| `GET /api/v1/stores/documents/:id/file`              | `contract:read`                           | Authenticated image stream (`Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`).                                                          |
| `DELETE /api/v1/stores/documents/:id`                | `document:upload` + `requireRecentReauth` | Soft-removes document (`removedAt`, `removedById`, `removeReason`); blocked on `POSTED` SRVs; logs `SrvEvent(DOCUMENT_REMOVED)`.                             |

### E, F & G — SRV Drafts, Costing & Transitions (`srv.routes.ts`, `srv.workflow.routes.ts`)

| Method & Path                         | Permission   | Purpose                                                                                                                 |
| ------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/stores/srvs`            | `srv:create` | Creates a `DRAFT` SRV (`OPENING_BALANCE` restricted to `STOCK_CONTROL_OFFICER`).                                        |
| `PUT /api/v1/stores/srvs/:id/lines`   | `srv:create` | Replaces `DRAFT` lines; derives `folioId`, `conversionFactor`, `quantityRejected`, `baseQuantityAccepted`, and costing. |
| `GET /api/v1/stores/srvs`             | `srv:read`   | Lists station SRVs (junior-only storekeepers see only their own records).                                               |
| `GET /api/v1/stores/srvs/:id`         | `srv:read`   | Full SRV detail with lines, photos, events, `latestReturnNote`, signatures, and non-blocking `warnings`.                |
| `GET /api/v1/stores/srvs/:id/print`   | `srv:print`  | Printable SRV payload with generation timestamp.                                                                        |
| `POST /api/v1/stores/srvs/:id/submit` | `srv:create` | Allocates `SRV-<year>-<7 digits>` (with `P2002` retry), signs as `STORE_KEEPER`, moves to `PENDING_VERIFICATION`.       |
| `POST /api/v1/stores/srvs/:id/return` | `srv:verify` | Returns to `DRAFT` with `note`, voids `STORE_KEEPER` signature, notifies recorder.                                      |
| `POST /api/v1/stores/srvs/:id/post`   | `srv:verify` | Atomic lock, hash check, SRV → `POSTED`, ledger entries, weighted `averageUnitCost`, `SUPERVISING_OFFICER` signature.   |
| `POST /api/v1/stores/srvs/:id/cancel` | `srv:create` | Cancels `DRAFT` or `PENDING_VERIFICATION` SRV with `reason`.                                                            |

---

## 3. Costing & Non-Blocking Warnings

- **Costing formula (computed at `PUT /lines` and re-verified at `submit` before leaving `DRAFT`):**
- `amount = accepted × unitPrice`
- `TAX_INCLUSIVE` (default): `taxPool = max(0, invoiceTotal - invoiceExclusiveTotal)` (0 if either is missing), allocated pro rata to `amount` with rounding remainder on the final line; `ledgerUnitCost = (amount + taxAllocated) / baseQuantityAccepted`. (Example: 200 boxes × 400, taxes 16,000, 5 reams/box → GHS 96/ream, total 96,000.)
- `TAX_EXCLUSIVE`: `taxPool = 0`.

- **Non-blocking warnings (`GET /srvs/:id`):** `EXCEEDS_CONTRACT_REMAINING`, `INVOICE_TOTAL_MISMATCH`, `DUPLICATE_INVOICE`, `MISSING_REQUIRED_PHOTO`.

---

## 4. Error Codes

| Code / Status                                                | Trigger                                                                                                                                       |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `UNAUTHORIZED` (`401`)                                       | Missing/invalid session or incomplete setup steps.                                                                                            |
| `REAUTH_REQUIRED` (`401`)                                    | Missing or expired (`> 5 min`) re-authentication timestamp for signing/removal.                                                               |
| `FORBIDDEN` (`403`)                                          | Missing permission, cross-station access, recorder/verifier segregation violation, or non-Stock-Control `OPENING_BALANCE`.                    |
| `NOT_FOUND` (`404`)                                          | Resource not found at the caller's station (including cross-station folio/contract/SRV lookups).                                              |
| `CONFLICT` (`409`)                                           | Duplicate contract reference/photo hash, signature `contentHash` mismatch, duplicate `OPENING_BALANCE` folio, or `P2002` sequence exhaustion. |
| `INVALID_STATUS_TRANSITION` (`409`)                          | Editing/submitting non-`DRAFT`, posting non-`PENDING_VERIFICATION`, editing posted contract fields, or removing a document on a `POSTED` SRV. |
| `FOLIO_MISSING` (`422`)                                      | One or more SRV lines lack a `StockFolio` at the station (triggers Stock Control notification).                                               |
| `SIGNATURE_REQUIRED` (`422`)                                 | Actor has no active `UserSignatureImage` when submitting or posting.                                                                          |
| `CONTRACT_PHOTO_REQUIRED` / `INVOICE_PHOTO_REQUIRED` (`422`) | Required `CONTRACT_DELIVERY` photos missing at submit when enabled in `SystemSetting`.                                                        |
| `VALIDATION_ERROR` (`400` / `422`)                           | Invalid Zod payload, non-whole quantity on non-decimal unit, or base-unit conversion attempt.                                                 |

---

## 5. Seed & Settings (H)

- **Permissions:** `srv:create`, `srv:read`, `srv:verify`, `srv:print`, `contract:create`, `contract:update`, `contract:read`, `document:upload`, `ledger:manage-folios`, `item:create`, `item:update`.
- **System settings (`update: {}`):** `stock_cost_basis = "TAX_INCLUSIVE"`, `srv_invoice_photo_required = true`, `contract_photo_required = true`.
- **Dev seed:** A4 Paper `BOX = 5` conversion; contract `SCR/ACS713/V.38/37` (`Altimate Addolax Limited`, `"A4 White Papers"`, 200 boxes, no photos).
