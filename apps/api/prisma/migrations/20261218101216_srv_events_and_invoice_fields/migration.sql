/*
  Warnings:

  - You are about to drop the column `get_fund_amount` on the `srvs` table. All the data in the column will be lost.
  - You are about to drop the column `nhil_amount` on the `srvs` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "SrvAction" AS ENUM ('CREATED', 'SUBMITTED', 'RETURNED', 'POSTED', 'CANCELLED', 'DOCUMENT_ADDED', 'DOCUMENT_REMOVED');

-- AlterTable
ALTER TABLE "srvs" DROP COLUMN "get_fund_amount",
DROP COLUMN "nhil_amount";

-- CreateTable
CREATE TABLE "srv_events" (
    "id" UUID NOT NULL,
    "srv_id" UUID NOT NULL,
    "action" "SrvAction" NOT NULL,
    "from_status" "SrvStatus",
    "to_status" "SrvStatus" NOT NULL,
    "actor_id" UUID NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "srv_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "srv_events_srv_id_created_at_idx" ON "srv_events"("srv_id", "created_at");

-- CreateIndex
CREATE INDEX "srv_events_actor_id_created_at_idx" ON "srv_events"("actor_id", "created_at");

-- CreateIndex
CREATE INDEX "srv_events_action_idx" ON "srv_events"("action");

-- CreateIndex
CREATE INDEX "srvs_supplier_tin_invoice_number_idx" ON "srvs"("supplier_tin", "invoice_number");

-- AddForeignKey
ALTER TABLE "srv_events" ADD CONSTRAINT "srv_events_srv_id_fkey" FOREIGN KEY ("srv_id") REFERENCES "srvs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "srv_events" ADD CONSTRAINT "srv_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- =============================================================================
-- srv_events_rules.sql
--
-- HOW TO USE
--   1. pnpm prisma migrate dev --create-only --name srv_events_and_invoice_fields
--   2. Paste this ENTIRE file at the BOTTOM of the new migration.sql.
--      (Prisma will also generate two DROP COLUMN statements for nhil_amount and
--      get_fund_amount on srvs. That is expected; the columns hold no data yet.)
--   3. pnpm prisma migrate dev
--
-- Reuses prevent_modification() from admin_rules.sql.
-- =============================================================================

-- A return or cancellation must always carry the verifier's / user's note.
ALTER TABLE srv_events
  ADD CONSTRAINT srv_events_note_required
    CHECK (action NOT IN ('RETURNED', 'CANCELLED') OR (note IS NOT NULL AND length(btrim(note)) > 0)),
  -- CREATED is the only event without a previous status.
  ADD CONSTRAINT srv_events_from_status_rule
    CHECK ((action = 'CREATED') = (from_status IS NULL));

-- Append-only history.
CREATE TRIGGER trg_srv_events_no_update_delete
  BEFORE UPDATE OR DELETE ON srv_events
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_srv_events_no_truncate
  BEFORE TRUNCATE ON srv_events
  FOR EACH STATEMENT EXECUTE FUNCTION prevent_modification();

-- Least-privilege template (run once by a DBA, as before):
--   REVOKE UPDATE, DELETE, TRUNCATE ON srv_events FROM lands_app;