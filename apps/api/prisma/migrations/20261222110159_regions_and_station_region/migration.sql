-- DropIndex
DROP INDEX "srvs_supplier_tin_invoice_number_idx";

-- AlterTable
ALTER TABLE "stations" ADD COLUMN     "region_id" UUID,
ADD COLUMN     "town" VARCHAR(100);

-- CreateTable
CREATE TABLE "regions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(8) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "capital" VARCHAR(80),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "regions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "regions_code_key" ON "regions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "regions_name_key" ON "regions"("name");

-- CreateIndex
CREATE INDEX "stations_region_id_idx" ON "stations"("region_id");

-- AddForeignKey
ALTER TABLE "stations" ADD CONSTRAINT "stations_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;







-- =============================================================================
-- regions_stations_rules.sql
--
-- HOW TO USE
--   1. pnpm prisma migrate dev --create-only --name regions_and_station_region
--   2. Paste this ENTIRE file at the BOTTOM of the new migration.sql.
--   3. pnpm prisma migrate reset --force   (stations.region_id is required, so the
--      existing dev station row must be recreated by the seed)
--
-- Reuses prevent_modification() from admin_rules.sql.
-- =============================================================================

-- Codes are printed on documents (REQ-GARO-2026-000001), so keep them tidy.
ALTER TABLE regions
  ADD CONSTRAINT regions_code_format CHECK (code ~ '^[A-Z]{2,8}$');

ALTER TABLE stations
  ADD CONSTRAINT stations_code_format CHECK (code ~ '^[A-Z][A-Z0-9]{1,15}$');

-- A station's code is permanent (it is part of every requisition number), and a
-- station cannot be deactivated while it is still in use.
CREATE OR REPLACE FUNCTION protect_station() RETURNS trigger AS $$
BEGIN
  IF NEW.code <> OLD.code THEN
    RAISE EXCEPTION 'A station code cannot be changed because it appears on issued documents'
      USING ERRCODE = 'check_violation';
  END IF;

  IF OLD.is_active AND NOT NEW.is_active THEN
    IF EXISTS (SELECT 1 FROM users
                WHERE station_id = OLD.id AND status = 'ACTIVE' AND deleted_at IS NULL) THEN
      RAISE EXCEPTION 'This station still has active users' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM departments
                WHERE station_id = OLD.id AND status = 'ACTIVE' AND deleted_at IS NULL) THEN
      RAISE EXCEPTION 'This station still has active departments' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM ledger_years
                WHERE station_id = OLD.id AND status::text = 'OPEN') THEN
      RAISE EXCEPTION 'Close the station''s open ledger year before deactivating it'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stations_protect
  BEFORE UPDATE ON stations
  FOR EACH ROW EXECUTE FUNCTION protect_station();

-- Stations and regions are never deleted.
CREATE TRIGGER trg_stations_no_delete
  BEFORE DELETE ON stations
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();

CREATE TRIGGER trg_regions_no_delete
  BEFORE DELETE ON regions
  FOR EACH ROW EXECUTE FUNCTION prevent_modification();