# Stores Ledger, Books, Simplified Stock Intake & Year-End Reference

**Module mount:** `/api/v1/stores` (via `src/v1/stores/stores.routes.index.ts`)  
**Timezone:** `Africa/Accra` (all movement dates are stamped as today's calendar date in `Africa/Accra`; backdating is forbidden)  
**Accounting model:** Quantities-only. No unit prices, taxes, line amounts, or stock values exist anywhere in SRV, SIV, or Ledger DTOs. `StockFolio.balance` is maintained exclusively by database triggers and is never written directly by application code.

---

## 1. Core Concepts & Paper-Faithful Rules

- **Books & Pages:**
  - One `OPEN` `LedgerBook` per station and ledger type (`IT`, `PRINTING`, `STATIONERY`, `GENERAL`) acts as the current book for that type.
  - Each `LedgerPage` belongs to **one article** (`StockFolio`) and holds **24 rows** (`ledger_rows_per_page = 24`); each book holds **200 pages** (`ledger_pages_per_book = 200`).
  - Rows `1–23` hold ordinary movements or opening markers; **row `24` is reserved exclusively for `BALANCE_CARRIED_DOWN` (`Bal c/d`)**.
  - When row `24` is reached, the writer records `Bal c/d to page N` (or `Bal c/d to <Book> page N` when rolling into a new book), marks the page `CARRIED`, opens a continuation page (`previousPageId` linked), writes `Bal b/d from page M` on **row `1`** (quantity `0`, balance preserved—even at zero balance), and writes the movement on **row `2`**.
  - When a book allocates its 200th page, its status becomes `FULL`.
- **Entry Types & Ink Hints:**
  - `ISSUE` (`blue` ink hint)
  - `RECEIPT`, `DONATION`, `RETURN`, `TRANSFER_IN`, `OPENING_BALANCE` (`neutral` ink hint)
  - `ADJUSTMENT` (`red` ink hint)
  - Marker rows (quantity `0`): `BALANCE_BROUGHT_DOWN`, `BALANCE_CARRIED_DOWN`, `YEAR_CLOSING`, `YEAR_OPENING` (`neutral` ink hint)
- **Access & Guards:**
  - Every route requires `authenticate`, `requireFullSession`, and explicit `requirePermission(...)`.
  - Station scope is resolved via `resolveStationId(req)`. Read-all roles (`SUPER_ADMIN`, `SYSTEM_ADMIN`, `ACCOUNTS_OFFICER`, `INTERNAL_AUDITOR`) can inspect across stations; all `DEPARTMENT_*` roles are refused on every ledger, balance, book, and entry-detail endpoint.

---

## 2. Single Ledger Writer & Post Previews

All `StockLedgerEntry` writes flow exclusively through `writeLedgerEntries(tx, inputs)` (`src/v1/stores/services/ledger.writer.service.ts`) inside the caller's transaction:

1. Verifies an `OPEN` `LedgerYear` exists for the station (`409 LEDGER_CLOSED` if closed).
2. Locks `stock_folios` rows in ascending `id` order, then locks the active `ledger_pages` row.
3. Allocates the first page for a new article using `targetLedgerType` (`422 LEDGER_TYPE_REQUIRED` if missing; `409 LEDGER_NO_OPEN_BOOK` if no `OPEN` book exists for that type).
4. Handles row-24 carry-forwards and marks books `FULL` when the last page is allocated (`409 LEDGER_BOOK_FULL` if full).
5. Stamps `entryDate` (`Africa/Accra` today), `quantityIn` / `quantityOut`, `balanceAfter`, `voucherLabel`, `partyLabel`, `purpose` (max 200 chars), and the acting signer's `signerNameSnapshot` and `signatureImageId`.

### Preview Endpoints

| Method & Path                              | Permission   | Purpose                                                                                                                                                                         |
| :----------------------------------------- | :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/v1/stores/srvs/:id/post-preview` | `srv:verify` | Read-only preview of ledger rows, target book/page, resulting balances, and flags (`first_page_for_article`, `new_page_will_be_opened`, `ledger_closed`) before posting an SRV. |
| `GET /api/v1/stores/sivs/:id/post-preview` | `siv:issue`  | Read-only preview of `ISSUE` ledger rows, target book/page, resulting balances, and flags before issuing an SIV.                                                                |

---

## 3. Simplified Stock Intake (SRV) & Photos

- **Contract Register Removed:** Contract CRUD, contract photo uploads, tax/costing calculations, manual folio creation (`POST /ledger/folios`), direct opening-balance routes, and `FOLIO_MISSING` errors are removed. Folios are auto-created (get-or-create by `itemId` and `stationId`) when saving SRV lines.
- **Entry Source → Ledger Entry Type Mapping:**
  - `CONTRACT_DELIVERY` / `OTHER` → `RECEIPT` (`voucherLabel = receiptVoucherNumber`)
  - `DONATION` → `DONATION`
  - `RETURN` → `RETURN`
  - `TRANSFER_IN` → `TRANSFER_IN`
  - `OPENING_BALANCE` → `OPENING_BALANCE` (recorded by `STOCK_CONTROL_OFFICER`, confirmed/posted by `SENIOR_STORE_KEEPER`, no `srvNumber` or `voucherLabel`)
- **Photo Rules:** Photos attach to SRVs only (`POST /api/v1/stores/srvs/:id/documents?kind=CONTRACT|TAX_INVOICE|DELIVERY_NOTE|DONATION_LETTER|ITEM_PHOTO|OTHER&page=1`). `CONTRACT_DELIVERY` requires at least one `CONTRACT` photo and one `TAX_INVOICE` photo before submission (`srv_item_photo_required` defaults to `false`).

| Method & Path                         | Permission / Guard           | Purpose                                                                                                                                                                                                   |
| :------------------------------------ | :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/stores/srvs`            | `srv:create`                 | Creates a `DRAFT` SRV (`receivedFrom`, `supplierPhone`, `supplierEmail`, `supplierTin`, `receiptVoucherNumber`, `deliveryNoteNumber`, `onAccountOf`, `returnVoucherRef`, `invoiceNumber`, `invoiceDate`). |
| `PUT /api/v1/stores/srvs/:id/lines`   | `srv:create`                 | Replaces `DRAFT` lines; auto-creates station folio, derives conversion factor and base quantities, and requires `targetLedgerType` if the article has no page yet.                                        |
| `GET /api/v1/stores/srvs`             | `srv:read`                   | Lists station SRVs (`scope=mine\|station`; junior-only storekeepers always see only their own records).                                                                                                   |
| `GET /api/v1/stores/srvs/:id`         | `srv:read`                   | Quantities-only SRV detail with lines, photos, `SrvEvent` timeline, `latestReturnNote`, signatures, and non-blocking warnings.                                                                            |
| `GET /api/v1/stores/srvs/:id/print`   | `srv:print`                  | Printable quantities-only SRV payload.                                                                                                                                                                    |
| `POST /api/v1/stores/srvs/:id/submit` | `srv:create` + re-auth + sig | Allocates `SRV-<year>-<7 digits>` (restarting at `0000001` each January), signs as `STORE_KEEPER`, transitions `DRAFT` → `PENDING_VERIFICATION`.                                                          |
| `POST /api/v1/stores/srvs/:id/return` | `srv:verify`                 | Returns `PENDING_VERIFICATION` → `DRAFT` with required `note`, voids `STORE_KEEPER` signature, notifies recorder.                                                                                         |
| `POST /api/v1/stores/srvs/:id/post`   | `srv:verify` + re-auth + sig | Enforces segregation (Senior verifies Junior; Stock Control verifies Senior), writes ledger entries via `writeLedgerEntries`, signs as `SUPERVISING_OFFICER`, transitions to `POSTED`.                    |
| `POST /api/v1/stores/srvs/:id/cancel` | `srv:create`                 | Cancels `DRAFT` (recorder) or `PENDING_VERIFICATION` (recorder or verifier) with required `reason`.                                                                                                       |

---

## 4. Ledger Books, Pages, Articles & Row Details

| Method & Path                                           | Permission            | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| :------------------------------------------------------ | :-------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/v1/stores/ledger/books`                      | `ledger:manage-books` | Creates `"<Type> Book N"` (`OPEN`); returns `409` if an `OPEN` book of that `ledgerType` already exists at the station.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GET /api/v1/stores/ledger/books`                       | `ledger:read`         | Lists ledger books (`ledgerType`, `status`, `page`, `pageSize`) with `pagesUsed` and `pagesTotal`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `GET /api/v1/stores/ledger/books/:id`                   | `ledger:read`         | Book contents index (page number, article, unit, balance, status, previous/next page links) with `q` and `status` filters.                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `GET /api/v1/stores/ledger/books/:id/pages/:pageNumber` | `ledger:read`         | Paper-faithful page view: header, rows `1..N` (`date`, `voucherLabel`, `partyLabel`, `purpose`, `quantity`, `balance`, `type`, `inkColorHint`, `signature.name`, `signature.imageUrl`), `blankRowsCount`, and prev/next page links.                                                                                                                                                                                                                                                                                                                                                      |
| `GET /api/v1/stores/ledger/articles`                    | `ledger:read`         | Searches articles (`?search=`) and returns each folio's `currentPage` and full `pages` history.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `GET /api/v1/stores/ledger/entries/:id/details`         | `ledger:read`         | Drill-down for a ledger row:<br>• **`ISSUE`:** SIV (number, dates, lines with requested/issued/Nil reason, issuing & countersigning signatures with images) + Requisition (number, department, requester, purpose, lines, history, all signatures with images, collection confirmation).<br>• **`INTAKE`:** SRV (source, supplier/donor contact, R.V., delivery note, invoice, lines, recorder & verifier signatures with images, `SrvEvent` timeline, photos grouped by kind with authenticated URLs).<br>• **`MARKER`:** Actor, timestamp, previous/next page links, and `LedgerYear`. |
| `GET /api/v1/stores/ledger/folios`                      | `ledger:read`         | Paginated station folios (quantities-only).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `GET /api/v1/stores/ledger/folios/:id`                  | `ledger:read`         | Station folio header (includes `maximumStock`, `minimumStock`, `reorderLevel` only for Stock Control, Accounts, and Auditor).                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `GET /api/v1/stores/ledger/folios/:id/entries`          | `ledger:read`         | Cursor-paginated ledger entries with full-range quantity totals and `sequenceVerified`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `GET /api/v1/stores/ledger/balances`                    | `ledger:read`         | Station item balance summary (`ok` / `reorder` / `zero`) with no monetary fields.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

---

## 5. Year-End Rollover, Article Transfers & Numbering

### Year-End & Book Rollover (`ledger:manage-years`)

| Method & Path                                   | Permission / Guard                    | Purpose                                                                                                                                                                                                              |
| :---------------------------------------------- | :------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/stores/ledger/year`                | `ledger:read`                         | Returns the station's current `year`, `status`, `openedOn`, `closedOn`, and `movementsLocked`.                                                                                                                       |
| `GET /api/v1/stores/ledger/years/close-preview` | `ledger:manage-years`                 | Lists blockers (`PENDING_VERIFICATION` SRVs, `PENDING_COUNTERSIGNATURE` SIVs) and `closingPagesCount`.                                                                                                               |
| `POST /api/v1/stores/ledger/years/close`        | `ledger:manage-years` + re-auth + sig | Fails with `409` if blockers exist; otherwise writes `YEAR_CLOSING` (`"Closing Stock as @ 31/12/YYYY"`, quantity `0`, dated `31/12/YYYY`) on every `ACTIVE` page (including zero stock) and marks the year `CLOSED`. |
| `POST /api/v1/stores/ledger/years/open`         | `ledger:manage-years` + re-auth + sig | Validates `openedOn` is between `01/01/YYYY` and today (`Africa/Accra`), creates the `OPEN` year, and writes `YEAR_OPENING` (`"Opening Stock as @ 4/01/YYYY"`) on every `ACTIVE` page.                               |

> While no `LedgerYear` is `OPEN`, SRV post, SIV submit/countersign/issue, and adjustments return `409 LEDGER_CLOSED`. Requisitions can still be created, approved, and queued for Stores.

### Article Transfer (`ledger:transfer-article`)

| Method & Path                                           | Permission / Guard                        | Purpose                                                                                                                                                                                                                |
| :------------------------------------------------------ | :---------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/v1/stores/ledger/articles/:folioId/preview`   | `ledger:transfer-article`                 | Previews transferring an article's active page to `?toLedgerType=IT\|PRINTING\|STATIONERY\|GENERAL`.                                                                                                                   |
| `POST /api/v1/stores/ledger/articles/:folioId/transfer` | `ledger:transfer-article` + re-auth + sig | Requires `{ toLedgerType, reason }`; writes `Bal c/d to <Book> page N` on the current page, marks it `CARRIED`, opens a new page in the target type's `OPEN` book, and writes `Bal b/d from <Book> page M` on row `1`. |

### SIV `<n>/<yy>` Numbering & Department `shortName`

- **SIV Numbering:** Sequential `<n>/<yy>` per station and year (e.g., `202/26`), restarting at `1` each January. `PUT /api/v1/stores/siv-numbering` (`{ year, lastNumber }`) configures the one-time starting counter before any SIV is numbered in that year.
- **Department `shortName`:** Used as `partyLabel` on `ISSUE` ledger entries (falls back to `Department.name` when `shortName` is null).

---

## 6. Error Codes

| Error Code                  | HTTP Status | Meaning                                                                                                                                |
| :-------------------------- | :---------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| `LEDGER_CLOSED`             | `409`       | No `OPEN` `LedgerYear` exists for the station; stock movements are locked.                                                             |
| `LEDGER_NO_OPEN_BOOK`       | `409`       | No `OPEN` `LedgerBook` exists for the target `ledgerType` at the station.                                                              |
| `LEDGER_BOOK_FULL`          | `409`       | The `OPEN` book has reached `ledger_pages_per_book` (`200`) and cannot allocate another page.                                          |
| `LEDGER_TYPE_REQUIRED`      | `422`       | An article has no active `LedgerPage` and no `targetLedgerType` was supplied.                                                          |
| `SIGNATURE_REQUIRED`        | `422`       | Acting user has no active `UserSignatureImage`.                                                                                        |
| `REAUTH_REQUIRED`           | `401`       | Re-authentication is missing or older than 5 minutes.                                                                                  |
| `INVALID_STATUS_TRANSITION` | `409`       | Action attempted on an SRV/SIV/year in an incompatible state.                                                                          |
| `CONFLICT`                  | `409`       | Duplicate `OPEN` book of the same type, pending year-close blockers, SIV numbering already active, or signature content-hash mismatch. |
| `FORBIDDEN`                 | `403`       | Missing permission, cross-station access, verifier segregation violation, or department role accessing ledger endpoints.               |

---

## 7. Seed & Settings Baseline (`src/v1/stores/seed/ledger-books.seed.ts`)

- **New Senior Storekeeper Permissions:** `ledger:manage-books`, `ledger:manage-years`, `ledger:transfer-article`.
- **Retired Grants (permission rows retained):** `contract:create`, `contract:update`, `contract:read`, `ledger:manage-folios`, `ledger:record-opening-balance`.
- **Settings (`update: {}`):** `ledger_rows_per_page = 24`, `ledger_pages_per_book = 200`, `srv_item_photo_required = false`.
- **Dev Seed Fixtures:** One `OPEN` book per ledger type (`IT`, `PRINTING`, `STATIONERY`, `GENERAL`), `LedgerYear` opened on `4 January` of the current year, SIV sequence initialized at `201` (next SIV `202/<yy>`), departments `"Estate"` and `"Dir. Sec."`, A4 Paper `BOX = 5` conversion, and opening balances posted via `OPENING_BALANCE` SRVs.
