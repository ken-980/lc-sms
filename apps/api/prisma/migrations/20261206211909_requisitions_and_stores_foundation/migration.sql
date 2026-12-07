-- CreateEnum
CREATE TYPE "ItemStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "RequisitionType" AS ENUM ('DEPARTMENT_STAFF', 'DEPARTMENT_HEAD');

-- CreateEnum
CREATE TYPE "RequisitionStatus" AS ENUM ('DRAFT', 'PENDING_DEPARTMENTAL_APPROVAL', 'RETURNED_FOR_CORRECTION', 'REJECTED_BY_DEPARTMENT_HEAD', 'APPROVED_BY_DEPARTMENT_HEAD', 'PENDING_STORES_VERIFICATION', 'ISSUED_AWAITING_COLLECTION', 'COLLECTED', 'REJECTED_INSUFFICIENT_STOCK', 'CANCELLED');

-- CreateEnum
CREATE TYPE "IssueOutcome" AS ENUM ('FULLY_ISSUED', 'PARTIALLY_ISSUED');

-- CreateEnum
CREATE TYPE "LineOutcome" AS ENUM ('ISSUED_IN_FULL', 'ISSUED_IN_PART', 'NIL');

-- CreateEnum
CREATE TYPE "ShortfallReason" AS ENUM ('NOT_IN_STOCK', 'INSUFFICIENT_STOCK', 'CANNOT_FULFIL', 'OTHER');

-- CreateEnum
CREATE TYPE "RequisitionAction" AS ENUM ('CREATED', 'SUBMITTED', 'RESUBMITTED', 'APPROVED', 'RETURNED', 'REJECTED', 'POSTED_TO_STORES', 'RECALLED', 'CANCELLED', 'PROCESSING_STARTED', 'ISSUED', 'REJECTED_NO_STOCK', 'COLLECTED', 'COLLECTED_ON_BEHALF', 'RECEIPT_PROBLEM_REPORTED');

-- CreateEnum
CREATE TYPE "SivStatus" AS ENUM ('DRAFT', 'PENDING_COUNTERSIGNATURE', 'ISSUED_AWAITING_COLLECTION', 'COLLECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SignatureCapacity" AS ENUM ('REQUESTER', 'DEPARTMENT_HEAD_APPROVER', 'STORE_KEEPER', 'SUPERVISING_OFFICER', 'RECIPIENT');

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('OPENING_BALANCE', 'RECEIPT', 'ISSUE', 'RETURN', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "DocumentType" AS ENUM ('REQUISITION', 'SIV');

-- AlterTable
ALTER TABLE "departments" ADD COLUMN     "station_id" UUID;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "rank" VARCHAR(100),
ADD COLUMN     "station_id" UUID;

-- CreateTable
CREATE TABLE "stations" (
    "id" UUID NOT NULL,
    "code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_categories" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "units_of_measure" (
    "id" UUID NOT NULL,
    "code" VARCHAR(16) NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "allows_decimals" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "units_of_measure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "category_id" UUID NOT NULL,
    "unit_of_measure_id" UUID NOT NULL,
    "minimum_stock" DECIMAL(18,4),
    "maximum_stock" DECIMAL(18,4),
    "reorder_level" DECIMAL(18,4),
    "is_sensitive" BOOLEAN NOT NULL DEFAULT false,
    "status" "ItemStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_sequences" (
    "id" UUID NOT NULL,
    "document_type" "DocumentType" NOT NULL,
    "station_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "document_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_signatures" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "storage_key" VARCHAR(512) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "uploaded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "superseded_at" TIMESTAMP(3),

    CONSTRAINT "user_signatures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_signatures" (
    "id" UUID NOT NULL,
    "capacity" "SignatureCapacity" NOT NULL,
    "requisition_id" UUID,
    "siv_id" UUID,
    "signer_id" UUID NOT NULL,
    "signer_name_snapshot" VARCHAR(150) NOT NULL,
    "signer_rank_snapshot" VARCHAR(100),
    "signature_image_id" UUID,
    "content_hash" VARCHAR(64) NOT NULL,
    "signed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(512),
    "session_id" UUID,
    "voided_at" TIMESTAMP(3),
    "voided_reason" VARCHAR(255),

    CONSTRAINT "document_signatures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requisitions" (
    "id" UUID NOT NULL,
    "requisition_number" VARCHAR(40),
    "station_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "requested_by_id" UUID NOT NULL,
    "requisition_type" "RequisitionType" NOT NULL,
    "status" "RequisitionStatus" NOT NULL DEFAULT 'DRAFT',
    "purpose" TEXT,
    "required_date" DATE,
    "content_version" INTEGER NOT NULL DEFAULT 1,
    "submitted_at" TIMESTAMP(3),
    "approved_by_id" UUID,
    "approved_at" TIMESTAMP(3),
    "posted_to_stores_at" TIMESTAMP(3),
    "processing_started_by_id" UUID,
    "processing_started_at" TIMESTAMP(3),
    "issued_at" TIMESTAMP(3),
    "collected_at" TIMESTAMP(3),
    "issue_outcome" "IssueOutcome",
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "requisitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requisition_items" (
    "id" UUID NOT NULL,
    "requisition_id" UUID NOT NULL,
    "line_number" INTEGER NOT NULL,
    "item_id" UUID NOT NULL,
    "unit_of_measure_id" UUID NOT NULL,
    "quantity_requested" DECIMAL(18,4) NOT NULL,
    "works_order_number" VARCHAR(50),
    "remarks" VARCHAR(500),
    "quantity_issued" DECIMAL(18,4),
    "line_outcome" "LineOutcome",
    "shortfall_reason" "ShortfallReason",
    "stores_remarks" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "requisition_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requisition_events" (
    "id" UUID NOT NULL,
    "requisition_id" UUID NOT NULL,
    "action" "RequisitionAction" NOT NULL,
    "from_status" "RequisitionStatus",
    "to_status" "RequisitionStatus" NOT NULL,
    "actor_id" UUID NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "requisition_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sivs" (
    "id" UUID NOT NULL,
    "siv_number" VARCHAR(40),
    "station_id" UUID NOT NULL,
    "requisition_id" UUID NOT NULL,
    "status" "SivStatus" NOT NULL DEFAULT 'DRAFT',
    "issued_by_id" UUID NOT NULL,
    "requires_countersignature" BOOLEAN NOT NULL,
    "countersigned_by_id" UUID,
    "countersigned_at" TIMESTAMP(3),
    "issue_date" DATE NOT NULL,
    "issued_at" TIMESTAMP(3),
    "collected_by_id" UUID,
    "collected_at" TIMESTAMP(3),
    "collected_on_behalf" BOOLEAN NOT NULL DEFAULT false,
    "collection_note" TEXT,
    "problem_reported_at" TIMESTAMP(3),
    "problem_note" TEXT,
    "remarks" VARCHAR(500),
    "cancelled_by_id" UUID,
    "cancelled_at" TIMESTAMP(3),
    "cancel_reason" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sivs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "siv_items" (
    "id" UUID NOT NULL,
    "siv_id" UUID NOT NULL,
    "requisition_item_id" UUID NOT NULL,
    "line_number" INTEGER NOT NULL,
    "item_id" UUID NOT NULL,
    "unit_of_measure_id" UUID NOT NULL,
    "folio_id" UUID,
    "folio_number_print" VARCHAR(32),
    "quantity_requested" DECIMAL(18,4) NOT NULL,
    "quantity_issued" DECIMAL(18,4) NOT NULL,
    "line_outcome" "LineOutcome" NOT NULL,
    "shortfall_reason" "ShortfallReason",
    "unit_cost" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "notes" VARCHAR(255),

    CONSTRAINT "siv_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_folios" (
    "id" UUID NOT NULL,
    "item_id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "folio_number" VARCHAR(32) NOT NULL,
    "balance" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "average_unit_cost" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_folios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_ledger_entries" (
    "id" UUID NOT NULL,
    "folio_id" UUID NOT NULL,
    "entry_type" "LedgerEntryType" NOT NULL,
    "quantity_in" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "quantity_out" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "balance_after" DECIMAL(18,4) NOT NULL,
    "unit_cost" DECIMAL(18,4) NOT NULL DEFAULT 0,
    "total_value" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "siv_id" UUID,
    "remarks" VARCHAR(500),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" VARCHAR(60) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "body" VARCHAR(500),
    "link_path" VARCHAR(255),
    "record_type" VARCHAR(50),
    "record_id" VARCHAR(64),
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stations_code_key" ON "stations"("code");

-- CreateIndex
CREATE UNIQUE INDEX "item_categories_code_key" ON "item_categories"("code");

-- CreateIndex
CREATE UNIQUE INDEX "item_categories_name_key" ON "item_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "units_of_measure_code_key" ON "units_of_measure"("code");

-- CreateIndex
CREATE UNIQUE INDEX "items_code_key" ON "items"("code");

-- CreateIndex
CREATE INDEX "items_category_id_idx" ON "items"("category_id");

-- CreateIndex
CREATE INDEX "items_status_idx" ON "items"("status");

-- CreateIndex
CREATE INDEX "items_name_idx" ON "items"("name");

-- CreateIndex
CREATE INDEX "items_deleted_at_idx" ON "items"("deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "document_sequences_document_type_station_id_year_key" ON "document_sequences"("document_type", "station_id", "year");

-- CreateIndex
CREATE INDEX "user_signatures_user_id_is_active_idx" ON "user_signatures"("user_id", "is_active");

-- CreateIndex
CREATE INDEX "document_signatures_requisition_id_idx" ON "document_signatures"("requisition_id");

-- CreateIndex
CREATE INDEX "document_signatures_siv_id_idx" ON "document_signatures"("siv_id");

-- CreateIndex
CREATE INDEX "document_signatures_signer_id_idx" ON "document_signatures"("signer_id");

-- CreateIndex
CREATE UNIQUE INDEX "requisitions_requisition_number_key" ON "requisitions"("requisition_number");

-- CreateIndex
CREATE INDEX "requisitions_department_id_status_idx" ON "requisitions"("department_id", "status");

-- CreateIndex
CREATE INDEX "requisitions_station_id_status_idx" ON "requisitions"("station_id", "status");

-- CreateIndex
CREATE INDEX "requisitions_requested_by_id_status_idx" ON "requisitions"("requested_by_id", "status");

-- CreateIndex
CREATE INDEX "requisitions_status_posted_to_stores_at_idx" ON "requisitions"("status", "posted_to_stores_at");

-- CreateIndex
CREATE INDEX "requisitions_approved_by_id_idx" ON "requisitions"("approved_by_id");

-- CreateIndex
CREATE INDEX "requisitions_deleted_at_idx" ON "requisitions"("deleted_at");

-- CreateIndex
CREATE INDEX "requisition_items_item_id_idx" ON "requisition_items"("item_id");

-- CreateIndex
CREATE UNIQUE INDEX "requisition_items_requisition_id_item_id_key" ON "requisition_items"("requisition_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "requisition_items_requisition_id_line_number_key" ON "requisition_items"("requisition_id", "line_number");

-- CreateIndex
CREATE INDEX "requisition_events_requisition_id_created_at_idx" ON "requisition_events"("requisition_id", "created_at");

-- CreateIndex
CREATE INDEX "requisition_events_actor_id_created_at_idx" ON "requisition_events"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "requisition_events_action_idx" ON "requisition_events"("action");

-- CreateIndex
CREATE UNIQUE INDEX "sivs_requisition_id_key" ON "sivs"("requisition_id");

-- CreateIndex
CREATE INDEX "sivs_status_idx" ON "sivs"("status");

-- CreateIndex
CREATE INDEX "sivs_station_id_status_idx" ON "sivs"("station_id", "status");

-- CreateIndex
CREATE INDEX "sivs_issued_by_id_idx" ON "sivs"("issued_by_id");

-- CreateIndex
CREATE INDEX "sivs_issued_at_idx" ON "sivs"("issued_at");

-- CreateIndex
CREATE UNIQUE INDEX "sivs_station_id_siv_number_key" ON "sivs"("station_id", "siv_number");

-- CreateIndex
CREATE UNIQUE INDEX "siv_items_requisition_item_id_key" ON "siv_items"("requisition_item_id");

-- CreateIndex
CREATE INDEX "siv_items_item_id_idx" ON "siv_items"("item_id");

-- CreateIndex
CREATE INDEX "siv_items_folio_id_idx" ON "siv_items"("folio_id");

-- CreateIndex
CREATE UNIQUE INDEX "siv_items_siv_id_line_number_key" ON "siv_items"("siv_id", "line_number");

-- CreateIndex
CREATE UNIQUE INDEX "stock_folios_item_id_station_id_key" ON "stock_folios"("item_id", "station_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_folios_station_id_folio_number_key" ON "stock_folios"("station_id", "folio_number");

-- CreateIndex
CREATE INDEX "stock_ledger_entries_folio_id_created_at_idx" ON "stock_ledger_entries"("folio_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_ledger_entries_siv_id_idx" ON "stock_ledger_entries"("siv_id");

-- CreateIndex
CREATE INDEX "stock_ledger_entries_entry_type_idx" ON "stock_ledger_entries"("entry_type");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");

-- CreateIndex
CREATE INDEX "departments_station_id_idx" ON "departments"("station_id");

-- CreateIndex
CREATE INDEX "users_station_id_idx" ON "users"("station_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "item_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_unit_of_measure_id_fkey" FOREIGN KEY ("unit_of_measure_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_signatures" ADD CONSTRAINT "user_signatures_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "requisitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_siv_id_fkey" FOREIGN KEY ("siv_id") REFERENCES "sivs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_signer_id_fkey" FOREIGN KEY ("signer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_signatures" ADD CONSTRAINT "document_signatures_signature_image_id_fkey" FOREIGN KEY ("signature_image_id") REFERENCES "user_signatures"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_processing_started_by_id_fkey" FOREIGN KEY ("processing_started_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisition_items" ADD CONSTRAINT "requisition_items_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "requisitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisition_items" ADD CONSTRAINT "requisition_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisition_items" ADD CONSTRAINT "requisition_items_unit_of_measure_id_fkey" FOREIGN KEY ("unit_of_measure_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisition_events" ADD CONSTRAINT "requisition_events_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "requisitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisition_events" ADD CONSTRAINT "requisition_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sivs" ADD CONSTRAINT "sivs_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sivs" ADD CONSTRAINT "sivs_requisition_id_fkey" FOREIGN KEY ("requisition_id") REFERENCES "requisitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sivs" ADD CONSTRAINT "sivs_issued_by_id_fkey" FOREIGN KEY ("issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sivs" ADD CONSTRAINT "sivs_countersigned_by_id_fkey" FOREIGN KEY ("countersigned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sivs" ADD CONSTRAINT "sivs_collected_by_id_fkey" FOREIGN KEY ("collected_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sivs" ADD CONSTRAINT "sivs_cancelled_by_id_fkey" FOREIGN KEY ("cancelled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siv_items" ADD CONSTRAINT "siv_items_siv_id_fkey" FOREIGN KEY ("siv_id") REFERENCES "sivs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siv_items" ADD CONSTRAINT "siv_items_requisition_item_id_fkey" FOREIGN KEY ("requisition_item_id") REFERENCES "requisition_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siv_items" ADD CONSTRAINT "siv_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siv_items" ADD CONSTRAINT "siv_items_unit_of_measure_id_fkey" FOREIGN KEY ("unit_of_measure_id") REFERENCES "units_of_measure"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "siv_items" ADD CONSTRAINT "siv_items_folio_id_fkey" FOREIGN KEY ("folio_id") REFERENCES "stock_folios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_folios" ADD CONSTRAINT "stock_folios_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_folios" ADD CONSTRAINT "stock_folios_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "stations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entries" ADD CONSTRAINT "stock_ledger_entries_folio_id_fkey" FOREIGN KEY ("folio_id") REFERENCES "stock_folios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entries" ADD CONSTRAINT "stock_ledger_entries_siv_id_fkey" FOREIGN KEY ("siv_id") REFERENCES "sivs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_ledger_entries" ADD CONSTRAINT "stock_ledger_entries_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- =============================================================================
-- requisition_rules.sql  (PHASE 2: requisitions, SIV, signatures, ledger)
--
-- HOW TO USE
--   1. pnpm prisma migrate dev --create-only --name requisitions_and_stores_foundation
--   2. Open the new migration.sql and paste this ENTIRE file at the BOTTOM.
--   3. pnpm prisma migrate dev
--
-- Do NOT re-run admin_rules.sql. It is already part of the first migration.
-- Reuses prevent_modification() created by admin_rules.sql.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- 1. CHECK CONSTRAINTS
-- -----------------------------------------------------------------------------

ALTER TABLE requisitions
  -- Nobody approves their own requisition.
  ADD CONSTRAINT requisitions_approver_not_requester
    CHECK (approved_by_id IS NULL OR approved_by_id <> requested_by_id),
  -- Department Head requisitions have no approval step.
  ADD CONSTRAINT requisitions_head_type_has_no_approver
    CHECK (requisition_type <> 'DEPARTMENT_HEAD' OR approved_by_id IS NULL),
  -- Drafts (and cancelled drafts) have no number; everything else does.
  ADD CONSTRAINT requisitions_number_once_submitted
    CHECK (status IN ('DRAFT', 'CANCELLED') OR requisition_number IS NOT NULL),
  -- A Staff requisition can never reach Stores without Department Head approval.
  ADD CONSTRAINT requisitions_staff_needs_approval_before_stores
    CHECK (
      requisition_type = 'DEPARTMENT_HEAD'
      OR status NOT IN ('PENDING_STORES_VERIFICATION', 'ISSUED_AWAITING_COLLECTION',
                        'COLLECTED', 'REJECTED_INSUFFICIENT_STOCK')
      OR approved_by_id IS NOT NULL
    ),
  -- issue_outcome is present exactly when goods have been issued.
  ADD CONSTRAINT requisitions_outcome_matches_status
    CHECK ((status IN ('ISSUED_AWAITING_COLLECTION', 'COLLECTED')) = (issue_outcome IS NOT NULL));

ALTER TABLE requisition_items
  ADD CONSTRAINT requisition_items_qty_positive CHECK (quantity_requested > 0),
  ADD CONSTRAINT requisition_items_issued_within_requested
    CHECK (quantity_issued IS NULL OR (quantity_issued >= 0 AND quantity_issued <= quantity_requested));

ALTER TABLE sivs
  ADD CONSTRAINT sivs_countersigner_differs_from_issuer
    CHECK (countersigned_by_id IS NULL OR countersigned_by_id <> issued_by_id),
  ADD CONSTRAINT sivs_number_once_left_draft
    CHECK (status IN ('DRAFT', 'CANCELLED') OR siv_number IS NOT NULL),
  -- Junior Storekeeper SIVs cannot release goods without a countersignature.
  ADD CONSTRAINT sivs_countersigned_before_release
    CHECK (
      NOT requires_countersignature
      OR status IN ('DRAFT', 'PENDING_COUNTERSIGNATURE', 'CANCELLED')
      OR countersigned_by_id IS NOT NULL
    ),
  ADD CONSTRAINT sivs_on_behalf_needs_note
    CHECK (NOT collected_on_behalf OR collection_note IS NOT NULL);

ALTER TABLE siv_items
  ADD CONSTRAINT siv_items_issued_within_requested
    CHECK (quantity_issued >= 0 AND quantity_issued <= quantity_requested),
  ADD CONSTRAINT siv_items_cost_nonneg CHECK (unit_cost >= 0 AND total_value >= 0),
  ADD CONSTRAINT siv_items_issue_needs_folio CHECK (quantity_issued = 0 OR folio_id IS NOT NULL);

ALTER TABLE items
  ADD CONSTRAINT items_levels_nonneg CHECK (
    (minimum_stock IS NULL OR minimum_stock >= 0)
    AND (maximum_stock IS NULL OR maximum_stock >= 0)
    AND (reorder_level IS NULL OR reorder_level >= 0)
  ),
  ADD CONSTRAINT items_max_not_below_min CHECK (
    minimum_stock IS NULL OR maximum_stock IS NULL OR maximum_stock >= minimum_stock
  );

ALTER TABLE document_sequences
  ADD CONSTRAINT document_sequences_nonneg CHECK (last_number >= 0);

ALTER TABLE document_signatures
  ADD CONSTRAINT document_signatures_one_document CHECK (
    (requisition_id IS NOT NULL)::int + (siv_id IS NOT NULL)::int = 1
  );

ALTER TABLE stock_folios
  ADD CONSTRAINT stock_folios_balance_nonneg CHECK (balance >= 0);

ALTER TABLE stock_ledger_entries
  ADD CONSTRAINT ledger_entry_one_direction CHECK (
    (quantity_in > 0 AND quantity_out = 0) OR (quantity_in = 0 AND quantity_out > 0)
  ),
  ADD CONSTRAINT ledger_balance_nonneg CHECK (balance_after >= 0),
  ADD CONSTRAINT ledger_issue_has_siv CHECK (entry_type <> 'ISSUE' OR siv_id IS NOT NULL),
  ADD CONSTRAINT ledger_opening_is_inward CHECK (entry_type <> 'OPENING_BALANCE' OR quantity_in > 0);


-- -----------------------------------------------------------------------------
-- 2. PARTIAL UNIQUE INDEXES
-- -----------------------------------------------------------------------------

-- Only one active signature image per user (old ones stay as history).
CREATE UNIQUE INDEX user_signatures_one_active_per_user
  ON user_signatures (user_id) WHERE is_active;

-- One opening balance per folio.
CREATE UNIQUE INDEX ledger_one_opening_balance_per_folio
  ON stock_ledger_entries (folio_id) WHERE entry_type = 'OPENING_BALANCE';

-- One live (non-voided) signature per capacity per document.
CREATE UNIQUE INDEX document_signatures_one_live_per_requisition_capacity
  ON document_signatures (requisition_id, capacity)
  WHERE voided_at IS NULL AND requisition_id IS NOT NULL;

CREATE UNIQUE INDEX document_signatures_one_live_per_siv_capacity
  ON document_signatures (siv_id, capacity)
  WHERE voided_at IS NULL AND siv_id IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 3. ROLE EXCLUSIONS (in addition to the admin rules already in place)
--    - STORE_KEEPER and SENIOR_STORE_KEEPER are mutually exclusive.
--    - A user cannot be both DEPARTMENT_HEAD and DEPARTMENT_STAFF.
--      (Requisition type comes from Department.head_id, so a head must never
--      also hold the staff role.)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_role_exclusions() RETURNS trigger AS $$
DECLARE
  new_code text;
  clash    int;
BEGIN
  IF NEW.status <> 'ACTIVE' THEN
    RETURN NEW;
  END IF;

  SELECT code INTO new_code FROM roles WHERE id = NEW.role_id;

  SELECT count(*) INTO clash
    FROM user_roles ur
    JOIN roles r ON r.id = ur.role_id
   WHERE ur.user_id = NEW.user_id AND ur.status = 'ACTIVE' AND ur.id <> NEW.id
     AND (
          (new_code = 'STORE_KEEPER'        AND r.code = 'SENIOR_STORE_KEEPER')
       OR (new_code = 'SENIOR_STORE_KEEPER' AND r.code = 'STORE_KEEPER')
       OR (new_code = 'DEPARTMENT_HEAD'    AND r.code = 'DEPARTMENT_STAFF')
       OR (new_code = 'DEPARTMENT_STAFF'   AND r.code = 'DEPARTMENT_HEAD')
     );

  IF clash > 0 THEN
    RAISE EXCEPTION 'Role % conflicts with a role this user already holds', new_code
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_user_roles_exclusions
  BEFORE INSERT OR UPDATE OF status, role_id, user_id ON user_roles
  FOR EACH ROW EXECUTE FUNCTION enforce_role_exclusions();


-- -----------------------------------------------------------------------------
-- 4. REQUISITION: REQUESTER, TYPE AND STATION CHECKS (on insert)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_requisition_requester() RETURNS trigger AS $$
DECLARE
  requester_dept uuid;
  dept_head      uuid;
  dept_station   uuid;
BEGIN
  SELECT department_id INTO requester_dept FROM users WHERE id = NEW.requested_by_id;
  IF requester_dept IS DISTINCT FROM NEW.department_id THEN
    RAISE EXCEPTION 'Requester must belong to the requisition''s department'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT head_id, station_id INTO dept_head, dept_station
    FROM departments WHERE id = NEW.department_id;

  IF dept_station IS NOT NULL AND dept_station <> NEW.station_id THEN
    RAISE EXCEPTION 'Requisition station must match the department''s station'
      USING ERRCODE = 'check_violation';
  END IF;

  IF dept_head IS NOT DISTINCT FROM NEW.requested_by_id THEN
    IF NEW.requisition_type <> 'DEPARTMENT_HEAD' THEN
      RAISE EXCEPTION 'A department head''s requisition must be of type DEPARTMENT_HEAD'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    IF NEW.requisition_type <> 'DEPARTMENT_STAFF' THEN
      RAISE EXCEPTION 'Only the department head may raise a DEPARTMENT_HEAD requisition'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- SUPER_ADMIN / SYSTEM_ADMIN (without DEPARTMENT_STAFF) and Stores-only roles cannot requisition.
  IF NOT EXISTS (
    SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
     WHERE ur.user_id = NEW.requested_by_id AND ur.status = 'ACTIVE'
       AND r.code IN ('DEPARTMENT_STAFF', 'DEPARTMENT_HEAD')
  ) THEN
    RAISE EXCEPTION 'Requester must hold DEPARTMENT_STAFF or DEPARTMENT_HEAD'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_requisitions_validate_requester
  BEFORE INSERT ON requisitions
  FOR EACH ROW EXECUTE FUNCTION validate_requisition_requester();


-- -----------------------------------------------------------------------------
-- 5. REQUISITION: APPROVER MUST BE THE DEPARTMENT HEAD (when approval is recorded)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_requisition_approver() RETURNS trigger AS $$
BEGIN
  IF NEW.approved_by_id IS NOT NULL
     AND NEW.approved_by_id IS DISTINCT FROM OLD.approved_by_id THEN
    IF NOT EXISTS (
      SELECT 1 FROM departments
       WHERE id = NEW.department_id AND head_id = NEW.approved_by_id
    ) THEN
      RAISE EXCEPTION 'Only the head of the requisition''s department may approve it'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_requisitions_validate_approver
  BEFORE UPDATE OF approved_by_id ON requisitions
  FOR EACH ROW EXECUTE FUNCTION validate_requisition_approver();


-- -----------------------------------------------------------------------------
-- 6. REQUISITION: ONLY ALLOWED STATUS TRANSITIONS
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION enforce_requisition_transitions() RETURNS trigger AS $$
BEGIN
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM (VALUES
      ('DRAFT',                         'PENDING_DEPARTMENTAL_APPROVAL'),
      ('DRAFT',                         'PENDING_STORES_VERIFICATION'),
      ('DRAFT',                         'CANCELLED'),
      ('PENDING_DEPARTMENTAL_APPROVAL', 'APPROVED_BY_DEPARTMENT_HEAD'),
      ('PENDING_DEPARTMENTAL_APPROVAL', 'REJECTED_BY_DEPARTMENT_HEAD'),
      ('PENDING_DEPARTMENTAL_APPROVAL', 'RETURNED_FOR_CORRECTION'),
      ('PENDING_DEPARTMENTAL_APPROVAL', 'CANCELLED'),
      ('RETURNED_FOR_CORRECTION',       'PENDING_DEPARTMENTAL_APPROVAL'),
      ('RETURNED_FOR_CORRECTION',       'CANCELLED'),
      ('APPROVED_BY_DEPARTMENT_HEAD',   'PENDING_STORES_VERIFICATION'),
      ('APPROVED_BY_DEPARTMENT_HEAD',   'CANCELLED'),
      ('PENDING_STORES_VERIFICATION',   'ISSUED_AWAITING_COLLECTION'),
      ('PENDING_STORES_VERIFICATION',   'REJECTED_INSUFFICIENT_STOCK'),
      ('PENDING_STORES_VERIFICATION',   'APPROVED_BY_DEPARTMENT_HEAD'), -- recall (staff type)
      ('PENDING_STORES_VERIFICATION',   'DRAFT'),                        -- recall (head type)
      ('ISSUED_AWAITING_COLLECTION',    'COLLECTED')
    ) AS t(from_s, to_s)
    WHERE t.from_s = OLD.status::text AND t.to_s = NEW.status::text
  ) THEN
    RAISE EXCEPTION 'Requisition status change % -> % is not allowed', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;

  -- Type-specific routing.
  IF OLD.status = 'DRAFT' AND NEW.status = 'PENDING_DEPARTMENTAL_APPROVAL'
     AND NEW.requisition_type <> 'DEPARTMENT_STAFF' THEN
    RAISE EXCEPTION 'Department Head requisitions do not go to departmental approval'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.status = 'DRAFT' AND NEW.status = 'PENDING_STORES_VERIFICATION'
     AND NEW.requisition_type <> 'DEPARTMENT_HEAD' THEN
    RAISE EXCEPTION 'Staff requisitions must be approved by the Department Head first'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status = 'APPROVED_BY_DEPARTMENT_HEAD'
     AND OLD.status = 'PENDING_DEPARTMENTAL_APPROVAL'
     AND NEW.approved_by_id IS NULL THEN
    RAISE EXCEPTION 'approved_by_id is required when a requisition is approved'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Recall is only possible before a Storekeeper has opened the requisition.
  IF OLD.status = 'PENDING_STORES_VERIFICATION'
     AND NEW.status IN ('APPROVED_BY_DEPARTMENT_HEAD', 'DRAFT') THEN
    IF OLD.processing_started_at IS NOT NULL THEN
      RAISE EXCEPTION 'Requisition cannot be recalled after Stores has started processing it'
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'APPROVED_BY_DEPARTMENT_HEAD' AND NEW.requisition_type <> 'DEPARTMENT_STAFF' THEN
      RAISE EXCEPTION 'Only staff requisitions recall to APPROVED' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status = 'DRAFT' AND NEW.requisition_type <> 'DEPARTMENT_HEAD' THEN
      RAISE EXCEPTION 'Only head requisitions recall to DRAFT' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_requisitions_transitions
  BEFORE UPDATE OF status ON requisitions
  FOR EACH ROW EXECUTE FUNCTION enforce_requisition_transitions();


-- -----------------------------------------------------------------------------
-- 7. REQUISITION LINES: EDITABLE ONLY IN DRAFT / RETURNED_FOR_CORRECTION
--    (the Storekeeper's issuance columns may still be written later)
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION protect_requisition_items() RETURNS trigger AS $$
DECLARE
  parent_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT status::text INTO parent_status FROM requisitions WHERE id = OLD.requisition_id;
  ELSE
    SELECT status::text INTO parent_status FROM requisitions WHERE id = NEW.requisition_id;
  END IF;

  IF parent_status IN ('DRAFT', 'RETURNED_FOR_CORRECTION') THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.requisition_id     IS DISTINCT FROM OLD.requisition_id
       OR NEW.item_id            IS DISTINCT FROM OLD.item_id
       OR NEW.unit_of_measure_id IS DISTINCT FROM OLD.unit_of_measure_id
       OR NEW.quantity_requested IS DISTINCT FROM OLD.quantity_requested
       OR NEW.works_order_number IS DISTINCT FROM OLD.works_order_number
       OR NEW.remarks            IS DISTINCT FROM OLD.remarks
       OR NEW.line_number        IS DISTINCT FROM OLD.line_number THEN
      RAISE EXCEPTION 'Requested lines are locked once the requisition leaves DRAFT/RETURNED_FOR_CORRECTION'
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Lines can only be added or removed while the requisition is DRAFT or RETURNED_FOR_CORRECTION'
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_requisition_items_protect
  BEFORE INSERT OR UPDATE OR DELETE ON requisition_items
  FOR EACH ROW EXECUTE FUNCTION protect_requisition_items();


-- -----------------------------------------------------------------------------
-- 8. SIV: ISSUER AND COUNTERSIGNER RULES
--    - issuer holds STORE_KEEPER or SENIOR_STORE_KEEPER
--    - issuer is NOT the requester
--    - requires_countersignature = (issuer is a junior STORE_KEEPER)
--    - countersigner holds SENIOR_STORE_KEEPER
--    - a SIV can only be created for a requisition in PENDING_STORES_VERIFICATION
--      at the same station
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION validate_siv() RETURNS trigger AS $$
DECLARE
  req_requester uuid;
  req_status    text;
  req_station   uuid;
  issuer_role   text;
BEGIN
  SELECT requested_by_id, status::text, station_id
    INTO req_requester, req_status, req_station
    FROM requisitions WHERE id = NEW.requisition_id;

  IF NEW.issued_by_id = req_requester THEN
    RAISE EXCEPTION 'The issuer cannot be the requester' USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF req_status <> 'PENDING_STORES_VERIFICATION' THEN
      RAISE EXCEPTION 'A SIV can only be created for a requisition pending Stores verification'
        USING ERRCODE = 'check_violation';
    END IF;
    IF req_station <> NEW.station_id THEN
      RAISE EXCEPTION 'SIV station must match the requisition''s station'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  SELECT r.code INTO issuer_role
    FROM user_roles ur JOIN roles r ON r.id = ur.role_id
   WHERE ur.user_id = NEW.issued_by_id AND ur.status = 'ACTIVE'
     AND r.code IN ('STORE_KEEPER', 'SENIOR_STORE_KEEPER')
   LIMIT 1;

  IF issuer_role IS NULL THEN
    RAISE EXCEPTION 'Issuer must be a STORE_KEEPER or SENIOR_STORE_KEEPER' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.requires_countersignature <> (issuer_role = 'STORE_KEEPER') THEN
    RAISE EXCEPTION 'requires_countersignature must be true for STORE_KEEPER and false for SENIOR_STORE_KEEPER'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.countersigned_by_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = NEW.countersigned_by_id AND ur.status = 'ACTIVE'
         AND r.code = 'SENIOR_STORE_KEEPER'
    ) THEN
      RAISE EXCEPTION 'Countersigner must be a SENIOR_STORE_KEEPER' USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sivs_validate
  BEFORE INSERT OR UPDATE OF issued_by_id, countersigned_by_id, requires_countersignature ON sivs
  FOR EACH ROW EXECUTE FUNCTION validate_siv();


-- -----------------------------------------------------------------------------
-- 9. SIV LINES: EDITABLE ONLY WHILE THE SIV IS A DRAFT
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION protect_siv_items() RETURNS trigger AS $$
DECLARE
  parent_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT status::text INTO parent_status FROM sivs WHERE id = OLD.siv_id;
  ELSE
    SELECT status::text INTO parent_status FROM sivs WHERE id = NEW.siv_id;
  END IF;

  IF parent_status = 'DRAFT' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'SIV lines are locked once the SIV leaves DRAFT' USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_siv_items_protect
  BEFORE INSERT OR UPDATE OR DELETE ON siv_items
  FOR EACH ROW EXECUTE FUNCTION protect_siv_items();


-- -----------------------------------------------------------------------------
-- 10. SIGNATURES: ONLY VOIDING IS ALLOWED AFTER CREATION
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION protect_document_signatures() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Signatures cannot be deleted' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.capacity             IS DISTINCT FROM OLD.capacity
     OR NEW.requisition_id       IS DISTINCT FROM OLD.requisition_id
     OR NEW.siv_id               IS DISTINCT FROM OLD.siv_id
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

CREATE TRIGGER trg_document_signatures_protect
  BEFORE UPDATE OR DELETE ON document_signatures
  FOR EACH ROW EXECUTE FUNCTION protect_document_signatures();


-- -----------------------------------------------------------------------------
-- 11. LEDGER INTEGRITY
--     The trigger locks the folio row, blocks negative stock, verifies the
--     running balance supplied by the application, and is the only writer of
--     stock_folios.balance.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION apply_ledger_entry() RETURNS trigger AS $$
DECLARE
  current_balance numeric;
  expected        numeric;
BEGIN
  SELECT balance INTO current_balance FROM stock_folios WHERE id = NEW.folio_id FOR UPDATE;
  IF current_balance IS NULL THEN
    RAISE EXCEPTION 'Stock folio not found' USING ERRCODE = 'foreign_key_violation';
  END IF;

  expected := current_balance + NEW.quantity_in - NEW.quantity_out;

  IF expected < 0 THEN
    RAISE EXCEPTION 'Insufficient stock on folio (balance %, requested %)',
      current_balance, NEW.quantity_out USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.balance_after <> expected THEN
    RAISE EXCEPTION 'Ledger balance mismatch: expected %, got %', expected, NEW.balance_after
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE stock_folios SET balance = expected, updated_at = now() WHERE id = NEW.folio_id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_ledger_apply
  BEFORE INSERT ON stock_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION apply_ledger_entry();


-- -----------------------------------------------------------------------------
-- 12. APPEND-ONLY TABLES (reuses prevent_modification() from admin_rules.sql)
-- -----------------------------------------------------------------------------

CREATE TRIGGER trg_stock_ledger_no_update_delete
  BEFORE UPDATE OR DELETE ON stock_ledger_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_stock_ledger_no_truncate
  BEFORE TRUNCATE ON stock_ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_requisition_events_no_update_delete
  BEFORE UPDATE OR DELETE ON requisition_events
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_requisition_events_no_truncate
  BEFORE TRUNCATE ON requisition_events
  FOR EACH STATEMENT EXECUTE FUNCTION prevent_modification();


-- -----------------------------------------------------------------------------
-- 13. LEAST-PRIVILEGE TEMPLATE (run once by a DBA, as in admin_rules.sql)
--
--    REVOKE UPDATE, DELETE, TRUNCATE ON stock_ledger_entries, requisition_events FROM lands_app;
-- -----------------------------------------------------------------------------