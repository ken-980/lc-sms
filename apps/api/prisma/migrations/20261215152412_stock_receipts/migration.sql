-- CreateEnum
CREATE TYPE "StockReceiptSource" AS ENUM ('CONTRACT_DELIVERY', 'RETURN', 'TRANSFER_IN', 'DONATION', 'OPENING_BALANCE', 'OTHER');

-- CreateEnum
CREATE TYPE "SrvStatus" AS ENUM ('DRAFT', 'PENDING_VERIFICATION', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "StoredDocumentKind" AS ENUM ('CONTRACT', 'TAX_INVOICE', 'DELIVERY_NOTE', 'OTHER');

-- CreateEnum
CREATE TYPE "ContractStatus" AS ENUM ('ACTIVE', 'CLOSED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "DocumentType" ADD VALUE 'SRV';

-- AlterTable
ALTER TABLE "document_signatures" ADD COLUMN     "srv_id" UUID;

-- AlterTable
ALTER TABLE "stock_ledger_entries" ADD COLUMN     "srv_id" UUID;

-- CreateTable
CREATE TABLE "item_unit_conversions" (
    "id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "unit_of_measure_id" UUID NOT NULL,
    "factor_to_base" DECIMAL(18,4) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_unit_conversions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_contracts" (
    "id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "reference_number" VARCHAR(80) NOT NULL,
    "contract_date" DATE NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "supplier_name" VARCHAR(200) NOT NULL,
    "supplier_address" VARCHAR(300),
    "supplier_tin" VARCHAR(40),
    "quotation_date" DATE,
    "amount" DECIMAL(18,2),
    "amount_includes_tax" BOOLEAN NOT NULL DEFAULT true,
    "notes" VARCHAR(1000),
    "status" "ContractStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "store_contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_contract_items" (
    "id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "line_number" INTEGER NOT NULL,
    "item_id" UUID,
    "description" VARCHAR(300) NOT NULL,
    "quantity" DECIMAL(18,4) NOT NULL,
    "unit_of_measure_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "store_contract_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "srvs" (
    "id" UUID NOT NULL,
    "srv_number" VARCHAR(40),
    "station_id" UUID NOT NULL,
    "entry_source" "StockReceiptSource" NOT NULL,
    "status" "SrvStatus" NOT NULL DEFAULT 'DRAFT',
    "receipt_date" DATE NOT NULL,
    "received_from" VARCHAR(200),
    "on_account_of" VARCHAR(300),
    "contract_id" UUID,
    "delivery_note_number" VARCHAR(60),
    "return_voucher_ref" VARCHAR(60),
    "invoice_number" VARCHAR(60),
    "invoice_date" DATE,
    "supplier_tin" VARCHAR(40),
    "invoice_exclusive_total" DECIMAL(18,2),
    "nhil_amount" DECIMAL(18,2),
    "get_fund_amount" DECIMAL(18,2),
    "vat_amount" DECIMAL(18,2),
    "invoice_total" DECIMAL(18,2),
    "remarks" VARCHAR(1000),
    "total_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "recorded_by_id" UUID NOT NULL,
    "verified_by_id" UUID,
    "verified_at" TIMESTAMP(3),
    "posted_at" TIMESTAMP(3),
    "cancelled_by_id" UUID,
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "srvs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "srv_items" (
    "id" UUID NOT NULL,
    "srv_id" UUID NOT NULL,
    "line_number" INTEGER NOT NULL,
    "item_id" UUID NOT NULL,
    "folio_id" UUID NOT NULL,
    "contract_item_id" UUID,
    "receipt_unit_id" UUID NOT NULL,
    "conversion_factor" DECIMAL(18,4) NOT NULL DEFAULT 1,
    "quantity_received" DECIMAL(18,4) NOT NULL,
    "quantity_accepted" DECIMAL(18,4) NOT NULL,
    "quantity_rejected" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "rejection_reason" VARCHAR(255),
    "base_quantity_accepted" DECIMAL(18,4) NOT NULL,
    "unit_price" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tax_allocated" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "ledger_unit_cost" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "ledger_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "batch_number" VARCHAR(60),
    "expiry_date" DATE,
    "credit_to_group" VARCHAR(20),
    "credit_to_head" VARCHAR(20),
    "credit_to_item" VARCHAR(20),
    "notes" VARCHAR(255),

    CONSTRAINT "srv_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stored_documents" (
    "id" UUID NOT NULL,
    "kind" "StoredDocumentKind" NOT NULL,
    "contract_id" UUID,
    "srv_id" UUID,
    "page_number" INTEGER NOT NULL DEFAULT 1,
    "storage_key" VARCHAR(512) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "original_file_name" VARCHAR(255),
    "description" VARCHAR(200),
    "uploaded_by_id" UUID NOT NULL,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "removed_at" TIMESTAMP(3),
    "removed_by_id" UUID,
    "remove_reason" VARCHAR(255),

    CONSTRAINT "stored_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "item_unit_conversions_item_id_unit_of_measure_id_key" ON "item_unit_conversions"("item_id", "unit_of_measure_id");

-- CreateIndex
CREATE INDEX "store_contracts_supplier_name_idx" ON "store_contracts"("supplier_name");

-- CreateIndex
CREATE INDEX "store_contracts_status_idx" ON "store_contracts"("status");

-- CreateIndex
CREATE UNIQUE INDEX "store_contracts_station_id_reference_number_key" ON "store_contracts"("station_id", "reference_number");

-- CreateIndex
CREATE INDEX "store_contract_items_item_id_idx" ON "store_contract_items"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "store_contract_items_contract_id_line_number_key" ON "store_contract_items"("contract_id", "line_number");

-- CreateIndex
CREATE INDEX "srvs_station_id_status_idx" ON "srvs"("station_id", "status");

-- CreateIndex
CREATE INDEX "srvs_contract_id_idx" ON "srvs"("contract_id");

-- CreateIndex
CREATE INDEX "srvs_receipt_date_idx" ON "srvs"("receipt_date");

-- CreateIndex
CREATE INDEX "srvs_recorded_by_id_idx" ON "srvs"("recorded_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "srvs_station_id_srv_number_key" ON "srvs"("station_id", "srv_number");

-- CreateIndex
CREATE INDEX "srv_items_item_id_idx" ON "srv_items"("item_id");

-- CreateIndex
CREATE INDEX "srv_items_folio_id_idx" ON "srv_items"("folio_id");

-- CreateIndex
CREATE INDEX "srv_items_contract_item_id_idx" ON "srv_items"("contract_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "srv_items_srv_id_line_number_key" ON "srv_items"("srv_id", "line_number");

-- CreateIndex
CREATE INDEX "stored_documents_contract_id_kind_idx" ON "stored_documents"("contract_id", "kind");

-- CreateIndex
CREATE INDEX "stored_documents_srv_id_kind_idx" ON "stored_documents"("srv_id", "kind");

-- CreateIndex
CREATE INDEX "document_signatures_srv_id_idx" ON "document_signatures"("srv_id");

-- CreateIndex
CREATE INDEX "stock_ledger_entries_srv_id_idx" ON "stock_ledger_entries"("srv_id");

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entries" ADD CONSTRAINT "stock_ledger_entries_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_unit_conversions" ADD CONSTRAINT "item_unit_conversions_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_unit_conversions" ADD CONSTRAINT "item_unit_conversions_unit_of_measure_id_fkey" FOREIGN KEY ("unit_of_measure_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_contracts" ADD CONSTRAINT "store_contracts_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_contracts" ADD CONSTRAINT "store_contracts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_contract_items" ADD CONSTRAINT "store_contract_items_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "store_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_contract_items" ADD CONSTRAINT "store_contract_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "store_contract_items" ADD CONSTRAINT "store_contract_items_unit_of_measure_id_fkey" FOREIGN KEY ("unit_of_measure_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "store_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_verified_by_id_fkey" FOREIGN KEY ("verified_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srvs" ADD CONSTRAINT "srvs_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srv_items" ADD CONSTRAINT "srv_items_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srv_items" ADD CONSTRAINT "srv_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srv_items" ADD CONSTRAINT "srv_items_folio_id_fkey" FOREIGN KEY ("folio_id") REFERENCES "stock_folios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srv_items" ADD CONSTRAINT "srv_items_contract_item_id_fkey" FOREIGN KEY ("contract_item_id") REFERENCES "store_contract_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srv_items" ADD CONSTRAINT "srv_items_receipt_unit_id_fkey" FOREIGN KEY ("receipt_unit_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_documents" ADD CONSTRAINT "stored_documents_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "store_contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_documents" ADD CONSTRAINT "stored_documents_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_documents" ADD CONSTRAINT "stored_documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stored_documents" ADD CONSTRAINT "stored_documents_removed_by_id_fkey" FOREIGN KEY ("removed_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;










-- =============================================================================
-- stock_receipts_rules.sql  (PHASE 3: SRV, contracts, documents, conversions)
--
-- HOW TO USE
--   1. pnpm prisma migrate dev --create-only --name stock_receipts
--   2. Paste this ENTIRE file at the BOTTOM of the new migration.sql.
--   3. pnpm prisma migrate dev
--
-- Do not re-run admin_rules.sql or requisition_rules.sql. This file reuses
-- prevent_modification() from admin_rules.sql.
-- NOTE: no statement here uses the new DocumentType value 'SRV' (Postgres does
-- not allow using a new enum value in the same transaction that adds it).
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. SIGNATURES CAN NOW BELONG TO AN SRV
-- -----------------------------------------------------------------------------

ALTER TABLE document_signatures DROP CONSTRAINT document_signatures_one_document;
ALTER TABLE document_signatures
  ADD CONSTRAINT document_signatures_one_document CHECK (
    (requisition_id IS NOT NULL)::int + (siv_id IS NOT NULL)::int + (srv_id IS NOT NULL)::int = 1
  );

CREATE UNIQUE INDEX document_signatures_one_live_per_srv_capacity
  ON document_signatures (srv_id, capacity)
  WHERE voided_at IS NULL AND srv_id IS NOT NULL;

-- Same rules as before, now also protecting srv_id.
CREATE OR REPLACE FUNCTION protect_document_signatures() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Signatures cannot be deleted' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.capacity             IS DISTINCT FROM OLD.capacity
     OR NEW.requisition_id       IS DISTINCT FROM OLD.requisition_id
     OR NEW.siv_id               IS DISTINCT FROM OLD.siv_id
     OR NEW.srv_id               IS DISTINCT FROM OLD.srv_id
     OR NEW.signer_id            IS DISTINCT FROM OLD.signer_id
     OR NEW.signer_name_snapshot IS DISTINCT FROM OLD.signer_name_snapshot
     OR NEW.signer_rank_snapshot IS DISTINCT FROM OLD.signer_rank_snapshot
     OR NEW.signature_image_id   IS DISTINCT FROM OLD.signature_image_id
     OR NEW.content_hash         IS DISTINCT FROM OLD.content_hash
     OR NEW.signed_at            IS DISTINCT FROM OLD.signed_at THEN
    RAISE EXCEPTION 'Only voided_at / voided_reason may change on a signature'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF OLD.voided_at IS NOT NULL AND NEW.voided_at IS DISTINCT FROM OLD.voided_at THEN
    RAISE EXCEPTION 'A voided signature cannot be changed' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- -----------------------------------------------------------------------------
-- 2. CHECK CONSTRAINTS
-- -----------------------------------------------------------------------------

ALTER TABLE item_unit_conversions
  ADD CONSTRAINT item_unit_conversions_factor_positive CHECK (factor_to_base > 0);

ALTER TABLE store_contract_items
  ADD CONSTRAINT store_contract_items_qty_positive CHECK (quantity > 0);

ALTER TABLE srvs
  ADD CONSTRAINT srvs_verifier_differs_from_recorder
    CHECK (verified_by_id IS NULL OR verified_by_id <> recorded_by_id),
  -- Numbered once it leaves DRAFT (opening balances have no paper SRV number).
  ADD CONSTRAINT srvs_number_once_left_draft
    CHECK (status IN ('DRAFT', 'CANCELLED') OR entry_source = 'OPENING_BALANCE' OR srv_number IS NOT NULL),
  -- No stock without a contract, except the explicit other sources.
  ADD CONSTRAINT srvs_contract_required_for_delivery
    CHECK (entry_source <> 'CONTRACT_DELIVERY' OR contract_id IS NOT NULL),
  ADD CONSTRAINT srvs_opening_balance_has_no_contract
    CHECK (entry_source <> 'OPENING_BALANCE' OR contract_id IS NULL),
  ADD CONSTRAINT srvs_posted_has_verifier
    CHECK (status <> 'POSTED' OR (verified_by_id IS NOT NULL AND posted_at IS NOT NULL)),
  ADD CONSTRAINT srvs_cancelled_has_reason
    CHECK (status <> 'CANCELLED' OR cancel_reason IS NOT NULL),
  ADD CONSTRAINT srvs_total_nonneg CHECK (total_value >= 0);

ALTER TABLE srv_items
  ADD CONSTRAINT srv_items_quantities_valid CHECK (
    quantity_received > 0
    AND quantity_accepted >= 0
    AND quantity_rejected >= 0
    AND quantity_accepted + quantity_rejected = quantity_received
  ),
  ADD CONSTRAINT srv_items_rejection_has_reason
    CHECK (quantity_rejected = 0 OR rejection_reason IS NOT NULL),
  ADD CONSTRAINT srv_items_factor_positive CHECK (conversion_factor > 0),
  -- baseQty = acceptedQty x factor (tolerance for decimal scale).
  ADD CONSTRAINT srv_items_base_quantity_matches CHECK (
    abs(base_quantity_accepted - quantity_accepted * conversion_factor) < 0.0001
  ),
  ADD CONSTRAINT srv_items_money_nonneg CHECK (
    unit_price >= 0 AND amount >= 0 AND tax_allocated >= 0
    AND ledger_unit_cost >= 0 AND ledger_value >= 0
  );

ALTER TABLE stored_documents
  ADD CONSTRAINT stored_documents_one_parent
    CHECK ((contract_id IS NOT NULL)::int + (srv_id IS NOT NULL)::int = 1),
  ADD CONSTRAINT stored_documents_size_positive CHECK (size_bytes > 0),
  ADD CONSTRAINT stored_documents_removal_consistent
    CHECK ((removed_at IS NULL) = (removed_by_id IS NULL)),
  ADD CONSTRAINT stored_documents_removal_has_reason
    CHECK (removed_at IS NULL OR remove_reason IS NOT NULL);

-- Every RECEIPT ledger entry must come from an SRV.
ALTER TABLE stock_ledger_entries
  ADD CONSTRAINT ledger_receipt_has_srv CHECK (entry_type <> 'RECEIPT' OR srv_id IS NOT NULL);


  -- One ledger row per SRV per folio: a retried posting cannot double-count stock.
CREATE UNIQUE INDEX stock_ledger_entries_one_srv_folio
  ON stock_ledger_entries (srv_id, folio_id)
  WHERE srv_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 3. SRV: RECORDER / VERIFIER ROLES AND STATION
--    - Normal receipts: recorded by STORE_KEEPER or SENIOR_STORE_KEEPER;
--      verified by a SENIOR_STORE_KEEPER or STOCK_CONTROL_OFFICER.
--    - Opening balances: recorded by STOCK_CONTROL_OFFICER; confirmed by a
--      SENIOR_STORE_KEEPER.
--    - The verifier is never the recorder (CHECK above).
--    - A contract must belong to the same station as the SRV.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_srv() RETURNS trigger AS $$
DECLARE
  recorder_roles   text[];
  verifier_roles   text[];
  contract_station uuid;
BEGIN
  SELECT COALESCE(array_agg(r.code::text), ARRAY[]::text[]) INTO recorder_roles
    FROM user_roles ur JOIN roles r ON r.id = ur.role_id
   WHERE ur.user_id = NEW.recorded_by_id AND ur.status = 'ACTIVE';

  IF NEW.entry_source = 'OPENING_BALANCE' THEN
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

    IF NEW.entry_source = 'OPENING_BALANCE' THEN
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

  IF NEW.contract_id IS NOT NULL THEN
    SELECT station_id INTO contract_station FROM store_contracts WHERE id = NEW.contract_id;
    IF contract_station IS DISTINCT FROM NEW.station_id THEN
      RAISE EXCEPTION 'The contract belongs to a different station' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_srvs_validate
  BEFORE INSERT OR UPDATE OF recorded_by_id, verified_by_id, entry_source, contract_id, station_id ON srvs
  FOR EACH ROW EXECUTE FUNCTION validate_srv();


-- -----------------------------------------------------------------------------
-- 4. SRV: ONLY ALLOWED STATUS TRANSITIONS; POSTED/CANCELLED NEVER CHANGE
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_srv_transitions() RETURNS trigger AS $$
BEGIN
  IF OLD.status IN ('POSTED', 'CANCELLED') THEN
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

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_srvs_transitions
  BEFORE UPDATE ON srvs
  FOR EACH ROW EXECUTE FUNCTION enforce_srv_transitions();


-- -----------------------------------------------------------------------------
-- 5. SRV LINES: DRAFT ONLY, FOLIO MUST MATCH ITEM + STATION, UNIT MUST BE VALID
--    Receipt unit must be the item's base unit (factor 1) or an active
--    conversion with exactly the factor copied onto the line.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_srv_item() RETURNS trigger AS $$
DECLARE
  parent_status  text;
  parent_station uuid;
  folio_item     uuid;
  folio_station  uuid;
  base_unit      uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT status::text INTO parent_status FROM srvs WHERE id = OLD.srv_id;
  ELSE
    SELECT status::text INTO parent_status FROM srvs WHERE id = NEW.srv_id;
  END IF;

  IF parent_status IS DISTINCT FROM 'DRAFT' THEN
    RAISE EXCEPTION 'SRV lines are locked once the SRV leaves DRAFT' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  SELECT station_id INTO parent_station FROM srvs WHERE id = NEW.srv_id;
  SELECT item_id, station_id INTO folio_item, folio_station FROM stock_folios WHERE id = NEW.folio_id;

  IF folio_item IS DISTINCT FROM NEW.item_id OR folio_station IS DISTINCT FROM parent_station THEN
    RAISE EXCEPTION 'The ledger folio must belong to this item at this station'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT unit_of_measure_id INTO base_unit FROM items WHERE id = NEW.item_id;

  IF NEW.receipt_unit_id = base_unit THEN
    IF NEW.conversion_factor <> 1 THEN
      RAISE EXCEPTION 'Conversion factor must be 1 when the receipt unit is the ledger unit'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF NOT EXISTS (
    SELECT 1 FROM item_unit_conversions c
     WHERE c.item_id = NEW.item_id
       AND c.unit_of_measure_id = NEW.receipt_unit_id
       AND c.is_active
       AND c.factor_to_base = NEW.conversion_factor
  ) THEN
    RAISE EXCEPTION 'No active unit conversion with this factor exists for the item'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.contract_item_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1
        FROM store_contract_items ci
        JOIN srvs s ON s.id = NEW.srv_id
       WHERE ci.id = NEW.contract_item_id
         AND ci.contract_id = s.contract_id
    ) THEN
      RAISE EXCEPTION 'The contract line does not belong to this SRV''s contract'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;



CREATE TRIGGER trg_srv_items_validate
  BEFORE INSERT OR UPDATE OR DELETE ON srv_items
  FOR EACH ROW EXECUTE FUNCTION validate_srv_item();


-- -----------------------------------------------------------------------------
-- 6. LEDGER ENTRIES THAT COME FROM AN SRV
--    Only a POSTED SRV may write ledger rows, at its own station, with the
--    right entry type for its source.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_ledger_srv_entry() RETURNS trigger AS $$
DECLARE
  srv_status  text;
  srv_station uuid;
  srv_source  text;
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
    RAISE EXCEPTION 'The folio belongs to a different station than the SRV' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.entry_type = 'OPENING_BALANCE' AND srv_source <> 'OPENING_BALANCE' THEN
    RAISE EXCEPTION 'OPENING_BALANCE entries must come from an opening-balance SRV' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.entry_type = 'RECEIPT' AND srv_source = 'OPENING_BALANCE' THEN
    RAISE EXCEPTION 'An opening-balance SRV must write OPENING_BALANCE entries' USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_ledger_srv_check
  BEFORE INSERT ON stock_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION validate_ledger_srv_entry();


-- -----------------------------------------------------------------------------
-- 7. DOCUMENT PHOTOS: NEVER DELETED; ONLY REMOVAL FIELDS MAY CHANGE
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION protect_stored_documents() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Stored documents cannot be deleted; mark them removed instead'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.kind             IS DISTINCT FROM OLD.kind
     OR NEW.contract_id       IS DISTINCT FROM OLD.contract_id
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

CREATE TRIGGER trg_stored_documents_protect
  BEFORE UPDATE OR DELETE ON stored_documents
  FOR EACH ROW EXECUTE FUNCTION protect_stored_documents();

CREATE TRIGGER trg_stored_documents_no_truncate
  BEFORE TRUNCATE ON stored_documents
  FOR EACH STATEMENT EXECUTE FUNCTION prevent_modification();
