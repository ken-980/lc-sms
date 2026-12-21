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
    RAISE EXCEPTION 'SRV lines are locked once the SRV leaves DRAFT'
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  SELECT station_id INTO parent_station FROM srvs WHERE id = NEW.srv_id;
  SELECT item_id, station_id
    INTO folio_item, folio_station
    FROM stock_folios
   WHERE id = NEW.folio_id;

  IF folio_item IS DISTINCT FROM NEW.item_id
     OR folio_station IS DISTINCT FROM parent_station THEN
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

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
