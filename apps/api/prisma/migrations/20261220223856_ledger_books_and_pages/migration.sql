/*
  Warnings:

  - You are about to drop the column `contract_item_id` on the `srv_items` table. All the data in the column will be lost.
  - You are about to drop the column `contract_id` on the `stored_documents` table. All the data in the column will be lost.
  - You are about to drop the `store_contract_items` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `store_contracts` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[page_id,row_no]` on the table `stock_ledger_entries` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `entry_date` to the `stock_ledger_entries` table without a default value. This is not possible if the table is not empty.
  - Added the required column `page_id` to the `stock_ledger_entries` table without a default value. This is not possible if the table is not empty.
  - Added the required column `row_no` to the `stock_ledger_entries` table without a default value. This is not possible if the table is not empty.
  - Added the required column `signer_name_snapshot` to the `stock_ledger_entries` table without a default value. This is not possible if the table is not empty.
  - Made the column `srv_id` on table `stored_documents` required. This step will fail if there are existing NULL values in that column.

*/

-- =============================================================================
-- ledger_books_pre.sql  (paste at the VERY TOP of the new migration.sql,
-- BEFORE Prisma's generated statements)
--
-- Why: Prisma will drop the contract columns/tables. Postgres refuses to drop a
-- column that a trigger lists in "UPDATE OF ...", so these objects must go first.
-- The replacements are re-created in ledger_books_rules.sql (bottom of the file).
-- =============================================================================

DO $$
BEGIN
  IF to_regclass('public.srvs') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_srvs_validate ON srvs;
    ALTER TABLE srvs DROP CONSTRAINT IF EXISTS srvs_contract_required_for_delivery;
    ALTER TABLE srvs DROP CONSTRAINT IF EXISTS srvs_opening_balance_has_no_contract;
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('public.stored_documents') IS NOT NULL THEN
    ALTER TABLE stored_documents DROP CONSTRAINT IF EXISTS stored_documents_one_parent;
  END IF;
END $$;


-- CreateEnum
CREATE TYPE "LedgerType" AS ENUM ('IT', 'PRINTING', 'STATIONERY', 'GENERAL');

-- CreateEnum
CREATE TYPE "LedgerBookStatus" AS ENUM ('OPEN', 'FULL', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "LedgerPageStatus" AS ENUM ('ACTIVE', 'CARRIED');

-- CreateEnum
CREATE TYPE "LedgerYearStatus" AS ENUM ('OPEN', 'CLOSED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LedgerEntryType" ADD VALUE 'DONATION';
ALTER TYPE "LedgerEntryType" ADD VALUE 'TRANSFER_IN';
ALTER TYPE "LedgerEntryType" ADD VALUE 'BALANCE_BROUGHT_DOWN';
ALTER TYPE "LedgerEntryType" ADD VALUE 'BALANCE_CARRIED_DOWN';
ALTER TYPE "LedgerEntryType" ADD VALUE 'YEAR_CLOSING';
ALTER TYPE "LedgerEntryType" ADD VALUE 'YEAR_OPENING';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "StoredDocumentKind" ADD VALUE 'DONATION_LETTER';
ALTER TYPE "StoredDocumentKind" ADD VALUE 'ITEM_PHOTO';

-- DropForeignKey
ALTER TABLE "document_signatures" DROP CONSTRAINT "document_signatures_srv_id_fkey";

-- DropForeignKey
ALTER TABLE "srv_events" DROP CONSTRAINT "srv_events_srv_id_fkey";

-- DropForeignKey
ALTER TABLE "srv_items" DROP CONSTRAINT "srv_items_contract_item_id_fkey";

-- DropForeignKey
ALTER TABLE "srv_items" DROP CONSTRAINT "srv_items_srv_id_fkey";

-- DropForeignKey
ALTER TABLE "srvs" DROP CONSTRAINT "srvs_cancelled_by_id_fkey";

-- DropForeignKey
ALTER TABLE "srvs" DROP CONSTRAINT "srvs_contract_id_fkey";

-- DropForeignKey
ALTER TABLE "srvs" DROP CONSTRAINT "srvs_recorded_by_id_fkey";

-- DropForeignKey
ALTER TABLE "srvs" DROP CONSTRAINT "srvs_station_id_fkey";

-- DropForeignKey
ALTER TABLE "srvs" DROP CONSTRAINT "srvs_verified_by_id_fkey";

-- DropForeignKey
ALTER TABLE "stock_folios" DROP CONSTRAINT "stock_folios_station_id_fkey";

-- DropForeignKey
ALTER TABLE "stock_ledger_entries" DROP CONSTRAINT "stock_ledger_entries_srv_id_fkey";

-- DropForeignKey
ALTER TABLE "store_contract_items" DROP CONSTRAINT "store_contract_items_contract_id_fkey";

-- DropForeignKey
ALTER TABLE "store_contract_items" DROP CONSTRAINT "store_contract_items_item_id_fkey";

-- DropForeignKey
ALTER TABLE "store_contract_items" DROP CONSTRAINT "store_contract_items_unit_of_measure_id_fkey";

-- DropForeignKey
ALTER TABLE "store_contracts" DROP CONSTRAINT "store_contracts_created_by_id_fkey";

-- DropForeignKey
ALTER TABLE "store_contracts" DROP CONSTRAINT "store_contracts_station_id_fkey";

-- DropForeignKey
ALTER TABLE "stored_documents" DROP CONSTRAINT "stored_documents_contract_id_fkey";

-- DropForeignKey
ALTER TABLE "stored_documents" DROP CONSTRAINT "stored_documents_srv_id_fkey";

-- DropIndex
DROP INDEX "srv_items_contract_item_id_idx";

-- DropIndex
DROP INDEX "stored_documents_contract_id_kind_idx";

-- AlterTable
ALTER TABLE "srv_items" DROP COLUMN "contract_item_id",
ADD COLUMN     "target_ledger_type" "LedgerType";

-- Replace the contract-based SRV fields with the revised intake fields.
ALTER TABLE "srvs"
  DROP COLUMN "contract_id",
  ADD COLUMN "supplier_phone" VARCHAR(32),
  ADD COLUMN "supplier_email" VARCHAR(254),
  ADD COLUMN "receipt_voucher_number" VARCHAR(60);

-- AlterTable
ALTER TABLE "stock_folios" ALTER COLUMN "folio_number" DROP NOT NULL;

-- AlterTable
ALTER TABLE "stock_ledger_entries" ADD COLUMN     "entry_date" DATE NOT NULL,
ADD COLUMN     "page_id" UUID NOT NULL,
ADD COLUMN     "party_label" VARCHAR(200),
ADD COLUMN     "purpose" VARCHAR(200),
ADD COLUMN     "row_no" INTEGER NOT NULL,
ADD COLUMN     "signature_image_id" UUID,
ADD COLUMN     "signer_name_snapshot" VARCHAR(150) NOT NULL,
ADD COLUMN     "voucher_label" VARCHAR(60);

-- AlterTable
ALTER TABLE "stored_documents" DROP COLUMN "contract_id",
ALTER COLUMN "srv_id" SET NOT NULL;

-- DropTable
DROP TABLE "store_contract_items";

-- DropTable
DROP TABLE "store_contracts";

-- DropEnum
DROP TYPE "ContractStatus";

-- CreateTable
CREATE TABLE "ledger_books" (
    "id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "ledger_type" "LedgerType" NOT NULL,
    "book_number" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "total_pages" INTEGER NOT NULL DEFAULT 200,
    "rows_per_page" INTEGER NOT NULL DEFAULT 24,
    "status" "LedgerBookStatus" NOT NULL DEFAULT 'OPEN',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ledger_books_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_pages" (
    "id" UUID NOT NULL,
    "book_id" UUID NOT NULL,
    "page_number" INTEGER NOT NULL,
    "folio_id" UUID NOT NULL,
    "status" "LedgerPageStatus" NOT NULL DEFAULT 'ACTIVE',
    "previous_page_id" UUID,
    "article_name_snapshot" VARCHAR(200) NOT NULL,
    "unit_name_snapshot" VARCHAR(50) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_pages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_years" (
    "id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "status" "LedgerYearStatus" NOT NULL DEFAULT 'OPEN',
    "opened_on" DATE NOT NULL,
    "opened_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "opened_by_id" UUID NOT NULL,
    "closed_at" TIMESTAMP(3),
    "closed_by_id" UUID,

    CONSTRAINT "ledger_years_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ledger_books_station_id_ledger_type_status_idx" ON "ledger_books"("station_id", "ledger_type", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_books_station_id_ledger_type_book_number_key" ON "ledger_books"("station_id", "ledger_type", "book_number");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_pages_previous_page_id_key" ON "ledger_pages"("previous_page_id");

-- CreateIndex
CREATE INDEX "ledger_pages_folio_id_status_idx" ON "ledger_pages"("folio_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_pages_book_id_page_number_key" ON "ledger_pages"("book_id", "page_number");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_years_station_id_year_key" ON "ledger_years"("station_id", "year");

-- CreateIndex
CREATE INDEX "stock_ledger_entries_entry_date_idx" ON "stock_ledger_entries"("entry_date");

-- CreateIndex
CREATE UNIQUE INDEX "stock_ledger_entries_page_id_row_no_key" ON "stock_ledger_entries"("page_id", "row_no");

-- CreateIndex
CREATE INDEX "srvs_receipt_voucher_number_idx" ON "srvs"("receipt_voucher_number");

-- Re-add the SRV relations dropped by the migration.
-- AddForeignKey
ALTER TABLE "srv_items" ADD CONSTRAINT "srv_items_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entries" ADD CONSTRAINT "stock_ledger_entries_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_documents" ADD CONSTRAINT "stored_documents_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srv_events" ADD CONSTRAINT "srv_events_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_books" ADD CONSTRAINT "ledger_books_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_books" ADD CONSTRAINT "ledger_books_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_pages" ADD CONSTRAINT "ledger_pages_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "ledger_books"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_pages" ADD CONSTRAINT "ledger_pages_folio_id_fkey" FOREIGN KEY ("folio_id") REFERENCES "stock_folios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_pages" ADD CONSTRAINT "ledger_pages_previous_page_id_fkey" FOREIGN KEY ("previous_page_id") REFERENCES "ledger_pages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_years" ADD CONSTRAINT "ledger_years_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_years" ADD CONSTRAINT "ledger_years_opened_by_id_fkey" FOREIGN KEY ("opened_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_years" ADD CONSTRAINT "ledger_years_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entries" ADD CONSTRAINT "stock_ledger_entries_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "ledger_pages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entries" ADD CONSTRAINT "stock_ledger_entries_signature_image_id_fkey" FOREIGN KEY ("signature_image_id") REFERENCES "user_signatures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- =============================================================================
-- ledger_books_rules.sql  (paste at the BOTTOM of the new migration.sql)
--
-- Read the comment at the top of ledger_books_pre.sql first: that file goes at
-- the very TOP of the same migration.sql.
--
-- NOTE ON NEW ENUM VALUES: this migration adds values to LedgerEntryType and
-- StoredDocumentKind. Postgres does not allow USING a newly added enum value in
-- the same transaction, so every constraint below compares enum columns as text
-- (column::text) and the trigger functions only look at values at run time.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. CHECK CONSTRAINTS
-- -----------------------------------------------------------------------------

ALTER TABLE ledger_books
  ADD CONSTRAINT ledger_books_dimensions
    CHECK (book_number > 0 AND total_pages > 0 AND rows_per_page BETWEEN 4 AND 100);

ALTER TABLE ledger_pages
  ADD CONSTRAINT ledger_pages_number_positive CHECK (page_number > 0);

ALTER TABLE ledger_years
  ADD CONSTRAINT ledger_years_open_date_in_year
    CHECK (EXTRACT(YEAR FROM opened_on)::int = year),
  ADD CONSTRAINT ledger_years_closed_consistent
    CHECK ((status::text = 'CLOSED') = (closed_at IS NOT NULL)
           AND (closed_at IS NULL) = (closed_by_id IS NULL));

-- Ledger rows. Marker rows (carry-forward, year-end) move no stock; every other
-- row moves stock in exactly one direction.
ALTER TABLE stock_ledger_entries DROP CONSTRAINT ledger_entry_one_direction;
ALTER TABLE stock_ledger_entries DROP CONSTRAINT ledger_receipt_has_srv;

ALTER TABLE stock_ledger_entries
  ADD CONSTRAINT ledger_entry_direction CHECK (
    CASE
      WHEN entry_type::text IN ('BALANCE_BROUGHT_DOWN', 'BALANCE_CARRIED_DOWN', 'YEAR_CLOSING', 'YEAR_OPENING')
        THEN quantity_in = 0 AND quantity_out = 0
      ELSE (quantity_in > 0 AND quantity_out = 0) OR (quantity_in = 0 AND quantity_out > 0)
    END
  ),
  -- Every intake row must come from an SRV.
  ADD CONSTRAINT ledger_intake_has_srv
    CHECK (entry_type::text NOT IN ('RECEIPT', 'DONATION', 'RETURN', 'TRANSFER_IN') OR srv_id IS NOT NULL),
  ADD CONSTRAINT ledger_row_positive CHECK (row_no > 0),
  ADD CONSTRAINT ledger_signer_present CHECK (length(btrim(signer_name_snapshot)) > 0),
  -- "From whom received / To whom issued" (or the marker text) is always filled.
  ADD CONSTRAINT ledger_party_present CHECK (
    entry_type::text NOT IN ('ISSUE', 'RECEIPT', 'DONATION', 'RETURN', 'TRANSFER_IN',
                             'BALANCE_BROUGHT_DOWN', 'BALANCE_CARRIED_DOWN', 'YEAR_CLOSING', 'YEAR_OPENING')
    OR (party_label IS NOT NULL AND length(btrim(party_label)) > 0)
  ),
  -- An issue always carries its SIV reference (e.g. 118/22).
  ADD CONSTRAINT ledger_issue_has_voucher
    CHECK (entry_type::text <> 'ISSUE' OR (voucher_label IS NOT NULL AND length(btrim(voucher_label)) > 0));

-- Stock intake details that appear in the ledger.
ALTER TABLE srvs
  ADD CONSTRAINT srvs_received_from_required CHECK (
    status::text IN ('DRAFT', 'CANCELLED') OR entry_source::text = 'OPENING_BALANCE'
    OR (received_from IS NOT NULL AND length(btrim(received_from)) > 0)
  ),
  ADD CONSTRAINT srvs_receipt_voucher_required CHECK (
    entry_source::text <> 'CONTRACT_DELIVERY' OR status::text IN ('DRAFT', 'CANCELLED')
    OR (receipt_voucher_number IS NOT NULL AND length(btrim(receipt_voucher_number)) > 0)
  );


-- -----------------------------------------------------------------------------
-- 2. PARTIAL UNIQUE INDEXES
-- -----------------------------------------------------------------------------

-- One "current" (OPEN) book per station and ledger type.
CREATE UNIQUE INDEX ledger_books_one_open_per_type
  ON ledger_books (station_id, ledger_type) WHERE status = 'OPEN';

-- One page being written per article.
CREATE UNIQUE INDEX ledger_pages_one_active_per_folio
  ON ledger_pages (folio_id) WHERE status = 'ACTIVE';

-- One open year per station.
CREATE UNIQUE INDEX ledger_years_one_open_per_station
  ON ledger_years (station_id) WHERE status = 'OPEN';


-- -----------------------------------------------------------------------------
-- 3. LEDGER BOOKS: IDENTITY AND LAYOUT NEVER CHANGE ONCE PAGES EXIST
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION protect_ledger_books() RETURNS trigger AS $$
BEGIN
  IF NEW.station_id <> OLD.station_id OR NEW.ledger_type <> OLD.ledger_type
     OR NEW.book_number <> OLD.book_number THEN
    RAISE EXCEPTION 'A ledger book''s station, type and number cannot change'
      USING ERRCODE = 'check_violation';
  END IF;

  IF (NEW.rows_per_page <> OLD.rows_per_page OR NEW.total_pages <> OLD.total_pages)
     AND EXISTS (SELECT 1 FROM ledger_pages WHERE book_id = OLD.id) THEN
    RAISE EXCEPTION 'The page layout cannot change once pages have been used'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_books_protect
  BEFORE UPDATE ON ledger_books
  FOR EACH ROW EXECUTE FUNCTION protect_ledger_books();


-- -----------------------------------------------------------------------------
-- 4. LEDGER PAGES
--    Insert: the book is OPEN, pages are allocated in order (1, 2, 3...), within
--    the book's page count, for a folio of the same station; a continuation page
--    must continue a CARRIED page of the same article.
--    Update: only ACTIVE -> CARRIED.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_ledger_page() RETURNS trigger AS $$
DECLARE
  book_status   text;
  book_station  uuid;
  book_pages    int;
  next_no       int;
  folio_station uuid;
  prev_folio    uuid;
  prev_status   text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Lock the book so two articles cannot claim the same page number.
    SELECT status::text, station_id, total_pages
      INTO book_status, book_station, book_pages
      FROM ledger_books WHERE id = NEW.book_id FOR UPDATE;

    IF book_status IS DISTINCT FROM 'OPEN' THEN
      RAISE EXCEPTION 'This ledger book is not open for new pages' USING ERRCODE = 'check_violation';
    END IF;

    SELECT COALESCE(max(page_number), 0) + 1 INTO next_no FROM ledger_pages WHERE book_id = NEW.book_id;
    IF NEW.page_number <> next_no THEN
      RAISE EXCEPTION 'The next free page of this book is %', next_no USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.page_number > book_pages THEN
      RAISE EXCEPTION 'This ledger book has no free pages left' USING ERRCODE = 'check_violation';
    END IF;

    SELECT station_id INTO folio_station FROM stock_folios WHERE id = NEW.folio_id;
    IF folio_station IS DISTINCT FROM book_station THEN
      RAISE EXCEPTION 'The article and the ledger book belong to different stations'
        USING ERRCODE = 'check_violation';
    END IF;

    IF NEW.previous_page_id IS NOT NULL THEN
      SELECT folio_id, status::text INTO prev_folio, prev_status
        FROM ledger_pages WHERE id = NEW.previous_page_id;
      IF prev_folio IS DISTINCT FROM NEW.folio_id OR prev_status IS DISTINCT FROM 'CARRIED' THEN
        RAISE EXCEPTION 'A continuation page must continue a carried page of the same article'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  -- UPDATE
  IF NEW.book_id <> OLD.book_id OR NEW.page_number <> OLD.page_number OR NEW.folio_id <> OLD.folio_id
     OR NEW.previous_page_id IS DISTINCT FROM OLD.previous_page_id
     OR NEW.article_name_snapshot <> OLD.article_name_snapshot
     OR NEW.unit_name_snapshot <> OLD.unit_name_snapshot THEN
    RAISE EXCEPTION 'Only the status of a ledger page may change' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status <> OLD.status AND NOT (OLD.status::text = 'ACTIVE' AND NEW.status::text = 'CARRIED') THEN
    RAISE EXCEPTION 'A ledger page can only move from ACTIVE to CARRIED' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_pages_validate
  BEFORE INSERT OR UPDATE ON ledger_pages
  FOR EACH ROW EXECUTE FUNCTION validate_ledger_page();


-- -----------------------------------------------------------------------------
-- 5. LEDGER YEARS
--    - Years open in order; the previous year must be CLOSED first.
--    - The opening date is not in the future.
--    - Closing: nothing may be waiting for verification or countersignature, and
--      every active page must already carry its "Closing stock" line for 31/12.
--    - A closed year never changes.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_ledger_year() RETURNS trigger AS $$
DECLARE
  today  date := (now() AT TIME ZONE 'Africa/Accra')::date;
  latest int;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status::text <> 'OPEN' THEN
      RAISE EXCEPTION 'A new ledger year starts OPEN' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.opened_on > today THEN
      RAISE EXCEPTION 'The opening date cannot be in the future' USING ERRCODE = 'check_violation';
    END IF;

    SELECT max(year) INTO latest FROM ledger_years WHERE station_id = NEW.station_id;
    IF latest IS NOT NULL THEN
      IF NEW.year <> latest + 1 THEN
        RAISE EXCEPTION 'Ledger years must be opened in order (next year is %)', latest + 1
          USING ERRCODE = 'check_violation';
      END IF;
      IF EXISTS (SELECT 1 FROM ledger_years
                  WHERE station_id = NEW.station_id AND year = latest AND status::text <> 'CLOSED') THEN
        RAISE EXCEPTION 'Close the previous ledger year first' USING ERRCODE = 'check_violation';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  -- UPDATE
  IF NEW.station_id <> OLD.station_id OR NEW.year <> OLD.year OR NEW.opened_on <> OLD.opened_on
     OR NEW.opened_by_id <> OLD.opened_by_id THEN
    RAISE EXCEPTION 'A ledger year''s station, year and opening details cannot change'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.status::text = 'CLOSED' THEN
    RAISE EXCEPTION 'A closed ledger year cannot be changed' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status::text = 'CLOSED' THEN
    IF EXISTS (SELECT 1 FROM srvs WHERE station_id = NEW.station_id AND status::text = 'PENDING_VERIFICATION') THEN
      RAISE EXCEPTION 'Stock receipts are still waiting for verification' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM sivs WHERE station_id = NEW.station_id AND status::text = 'PENDING_COUNTERSIGNATURE') THEN
      RAISE EXCEPTION 'Issue vouchers are still waiting for countersignature' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (
      SELECT 1
        FROM ledger_pages p JOIN ledger_books b ON b.id = p.book_id
       WHERE b.station_id = NEW.station_id AND p.status::text = 'ACTIVE'
         AND NOT EXISTS (
           SELECT 1 FROM stock_ledger_entries e
            WHERE e.page_id = p.id AND e.entry_type::text = 'YEAR_CLOSING'
              AND e.entry_date = make_date(NEW.year, 12, 31)
         )
    ) THEN
      RAISE EXCEPTION 'Every article page must carry its closing stock line before the year can be closed'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ledger_years_validate
  BEFORE INSERT OR UPDATE ON ledger_years
  FOR EACH ROW EXECUTE FUNCTION validate_ledger_year();


-- -----------------------------------------------------------------------------
-- 6. LEDGER ROWS: PAGE, ROW NUMBER, CARRY-FORWARD AND DATE RULES
--    - The page is ACTIVE and belongs to the same article (folio).
--    - Rows are contiguous: the next row number is exactly max(row)+1.
--    - The last row of a page is reserved for "Bal c/d" (carried down).
--    - A continuation page starts with "Bal b/d"; "Bal b/d" is only ever row 1
--      of a continuation page.
--    - The station must have an OPEN ledger year (nothing moves between
--      31/12 and the opening of the new year).
--    - Movements are dated today (no backdating). Year-end lines are dated
--      31/12 (closing) and the chosen opening date (opening). Carry-forward
--      lines are dated today, or 31/12 when the year is being closed late.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_ledger_entry_page() RETURNS trigger AS $$
DECLARE
  pg_folio     uuid;
  pg_status    text;
  pg_previous  uuid;
  pg_book      uuid;
  rows_per_pg  int;
  book_station uuid;
  next_row     int;
  yr_year      int;
  yr_opened    date;
  today        date := (now() AT TIME ZONE 'Africa/Accra')::date;
  year_end     date;
  etype        text := NEW.entry_type::text;
BEGIN
  SELECT folio_id, status::text, previous_page_id, book_id
    INTO pg_folio, pg_status, pg_previous, pg_book
    FROM ledger_pages WHERE id = NEW.page_id FOR UPDATE;

  IF pg_folio IS NULL THEN
    RAISE EXCEPTION 'Ledger page not found' USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF pg_folio <> NEW.folio_id THEN
    RAISE EXCEPTION 'The page belongs to a different article' USING ERRCODE = 'check_violation';
  END IF;
  IF pg_status <> 'ACTIVE' THEN
    RAISE EXCEPTION 'This ledger page is full and has been carried forward' USING ERRCODE = 'check_violation';
  END IF;

  SELECT rows_per_page, station_id INTO rows_per_pg, book_station FROM ledger_books WHERE id = pg_book;

  SELECT COALESCE(max(row_no), 0) + 1 INTO next_row FROM stock_ledger_entries WHERE page_id = NEW.page_id;
  IF NEW.row_no <> next_row THEN
    RAISE EXCEPTION 'The next row on this page is %', next_row USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.row_no > rows_per_pg THEN
    RAISE EXCEPTION 'This ledger page is full' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.row_no = rows_per_pg AND etype <> 'BALANCE_CARRIED_DOWN' THEN
    RAISE EXCEPTION 'The last row of a page is reserved for the balance carried down'
      USING ERRCODE = 'check_violation';
  END IF;

  IF etype = 'BALANCE_BROUGHT_DOWN' AND (NEW.row_no <> 1 OR pg_previous IS NULL) THEN
    RAISE EXCEPTION 'Balance brought down is only written as row 1 of a continuation page'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.row_no = 1 AND pg_previous IS NOT NULL AND etype <> 'BALANCE_BROUGHT_DOWN' THEN
    RAISE EXCEPTION 'A continuation page starts with the balance brought down'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Year lock
  SELECT year, opened_on INTO yr_year, yr_opened
    FROM ledger_years WHERE station_id = book_station AND status::text = 'OPEN';
  IF yr_year IS NULL THEN
    RAISE EXCEPTION 'The ledger is closed. Open the new year before recording stock movement'
      USING ERRCODE = 'check_violation';
  END IF;
  year_end := make_date(yr_year, 12, 31);

  IF etype = 'YEAR_CLOSING' THEN
    IF NEW.entry_date <> year_end THEN
      RAISE EXCEPTION 'Closing stock lines are dated 31 December' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF etype = 'YEAR_OPENING' THEN
    IF NEW.entry_date <> yr_opened THEN
      RAISE EXCEPTION 'Opening stock lines carry the chosen opening date' USING ERRCODE = 'check_violation';
    END IF;
  ELSIF etype IN ('BALANCE_BROUGHT_DOWN', 'BALANCE_CARRIED_DOWN') THEN
    IF NEW.entry_date <> today AND NOT (today > year_end AND NEW.entry_date = year_end) THEN
      RAISE EXCEPTION 'Carry-forward lines are dated today' USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF NEW.entry_date <> today THEN
      RAISE EXCEPTION 'Entries are dated today and cannot be backdated' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.entry_date < yr_opened OR NEW.entry_date > year_end THEN
      RAISE EXCEPTION 'The ledger is not open for this date' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Runs after trg_stock_ledger_apply (balance) and before trg_stock_ledger_srv_check.
CREATE TRIGGER trg_stock_ledger_page_check
  BEFORE INSERT ON stock_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION validate_ledger_entry_page();

-- Writing "Bal c/d" turns the page over automatically.
CREATE OR REPLACE FUNCTION mark_page_carried() RETURNS trigger AS $$
BEGIN
  IF NEW.entry_type::text = 'BALANCE_CARRIED_DOWN' THEN
    UPDATE ledger_pages SET status = 'CARRIED' WHERE id = NEW.page_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_ledger_mark_carried
  AFTER INSERT ON stock_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION mark_page_carried();


-- -----------------------------------------------------------------------------
-- 7. LEDGER ROWS THAT COME FROM AN SRV
--    Replaces the earlier version: only a POSTED SRV writes rows, at its own
--    station, and the row type must match the SRV's source.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_ledger_srv_entry() RETURNS trigger AS $$
DECLARE
  srv_status    text;
  srv_station   uuid;
  srv_source    text;
  expected_type text;
BEGIN
  IF NEW.srv_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT status::text, station_id, entry_source::text
    INTO srv_status, srv_station, srv_source
    FROM srvs WHERE id = NEW.srv_id;

  IF srv_status IS DISTINCT FROM 'POSTED' THEN
    RAISE EXCEPTION 'Ledger entries can only be written for a POSTED SRV' USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM stock_folios f WHERE f.id = NEW.folio_id AND f.station_id = srv_station) THEN
    RAISE EXCEPTION 'The article belongs to a different station than the SRV' USING ERRCODE = 'check_violation';
  END IF;

  expected_type := CASE srv_source
    WHEN 'CONTRACT_DELIVERY' THEN 'RECEIPT'
    WHEN 'OTHER'             THEN 'RECEIPT'
    WHEN 'DONATION'          THEN 'DONATION'
    WHEN 'RETURN'            THEN 'RETURN'
    WHEN 'TRANSFER_IN'       THEN 'TRANSFER_IN'
    WHEN 'OPENING_BALANCE'   THEN 'OPENING_BALANCE'
  END;

  IF NEW.entry_type::text <> expected_type THEN
    RAISE EXCEPTION 'An SRV of source % writes % rows, not %', srv_source, expected_type, NEW.entry_type
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- -----------------------------------------------------------------------------
-- 8. SRV: RECORDER / VERIFIER ROLES (contract checks removed)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_srv() RETURNS trigger AS $$
DECLARE
  recorder_roles text[];
  verifier_roles text[];
BEGIN
  SELECT COALESCE(array_agg(r.code::text), ARRAY[]::text[]) INTO recorder_roles
    FROM user_roles ur JOIN roles r ON r.id = ur.role_id
   WHERE ur.user_id = NEW.recorded_by_id AND ur.status = 'ACTIVE';

  IF NEW.entry_source::text = 'OPENING_BALANCE' THEN
    IF NOT ('STOCK_CONTROL_OFFICER' = ANY (recorder_roles)) THEN
      RAISE EXCEPTION 'Opening balances must be recorded by a Stock Control Officer'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF NOT (recorder_roles && ARRAY['STORE_KEEPER', 'SENIOR_STORE_KEEPER']) THEN
      RAISE EXCEPTION 'Stock receipts must be recorded by a Storekeeper or Senior Storekeeper'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.verified_by_id IS NOT NULL THEN
    SELECT COALESCE(array_agg(r.code::text), ARRAY[]::text[]) INTO verifier_roles
      FROM user_roles ur JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = NEW.verified_by_id AND ur.status = 'ACTIVE';

    IF NEW.entry_source::text = 'OPENING_BALANCE' THEN
      IF NOT ('SENIOR_STORE_KEEPER' = ANY (verifier_roles)) THEN
        RAISE EXCEPTION 'Opening balances must be confirmed by a Senior Storekeeper'
          USING ERRCODE = 'check_violation';
      END IF;
    ELSE
      IF NOT (verifier_roles && ARRAY['SENIOR_STORE_KEEPER', 'STOCK_CONTROL_OFFICER']) THEN
        RAISE EXCEPTION 'Stock receipts must be verified by a Senior Storekeeper or Stock Control Officer'
          USING ERRCODE = 'check_violation';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_srvs_validate
  BEFORE INSERT OR UPDATE OF recorded_by_id, verified_by_id, entry_source, station_id ON srvs
  FOR EACH ROW EXECUTE FUNCTION validate_srv();


-- -----------------------------------------------------------------------------
-- 9. SRV TRANSITIONS: same as before, plus the photo rule.
--    A supplier delivery cannot be submitted without at least one photo of the
--    contract pages and one of the tax invoice.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_srv_transitions() RETURNS trigger AS $$
BEGIN
  IF OLD.status::text IN ('POSTED', 'CANCELLED') THEN
    RAISE EXCEPTION 'A % SRV can no longer be changed; use an adjustment entry for corrections', OLD.status
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM (VALUES
      ('DRAFT',                'PENDING_VERIFICATION'),
      ('DRAFT',                'CANCELLED'),
      ('PENDING_VERIFICATION', 'DRAFT'),
      ('PENDING_VERIFICATION', 'POSTED'),
      ('PENDING_VERIFICATION', 'CANCELLED')
    ) AS t(from_s, to_s)
    WHERE t.from_s = OLD.status::text AND t.to_s = NEW.status::text
  ) THEN
    RAISE EXCEPTION 'SRV status change % -> % is not allowed', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status::text = 'PENDING_VERIFICATION' AND NEW.entry_source::text = 'CONTRACT_DELIVERY' THEN
    IF NOT EXISTS (SELECT 1 FROM stored_documents d
                    WHERE d.srv_id = NEW.id AND d.kind::text = 'CONTRACT' AND d.removed_at IS NULL) THEN
      RAISE EXCEPTION 'Attach at least one photo of the contract pages before submitting'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM stored_documents d
                    WHERE d.srv_id = NEW.id AND d.kind::text = 'TAX_INVOICE' AND d.removed_at IS NULL) THEN
      RAISE EXCEPTION 'Attach at least one photo of the tax invoice before submitting'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- -----------------------------------------------------------------------------
-- 10. STORED DOCUMENTS: never deleted; only the removal fields may change
--     (replaces the earlier version, which mentioned contract_id)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION protect_stored_documents() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Stored documents cannot be deleted; mark them removed instead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.kind             IS DISTINCT FROM OLD.kind
     OR NEW.srv_id            IS DISTINCT FROM OLD.srv_id
     OR NEW.page_number       IS DISTINCT FROM OLD.page_number
     OR NEW.storage_key       IS DISTINCT FROM OLD.storage_key
     OR NEW.mime_type         IS DISTINCT FROM OLD.mime_type
     OR NEW.size_bytes        IS DISTINCT FROM OLD.size_bytes
     OR NEW.sha256            IS DISTINCT FROM OLD.sha256
     OR NEW.uploaded_by_id    IS DISTINCT FROM OLD.uploaded_by_id
     OR NEW.uploaded_at       IS DISTINCT FROM OLD.uploaded_at THEN
    RAISE EXCEPTION 'Only the removal fields may change on a stored document'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF OLD.removed_at IS NOT NULL AND NEW.removed_at IS DISTINCT FROM OLD.removed_at THEN
    RAISE EXCEPTION 'A removed document cannot be changed again' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- -----------------------------------------------------------------------------
-- 11. BOOKS, PAGES AND YEARS ARE NEVER DELETED
-- -----------------------------------------------------------------------------

CREATE TRIGGER trg_ledger_books_no_delete
  BEFORE DELETE ON ledger_books
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_ledger_pages_no_delete
  BEFORE DELETE ON ledger_pages
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_ledger_years_no_delete
  BEFORE DELETE ON ledger_years
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();