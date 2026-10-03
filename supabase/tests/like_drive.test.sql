-- Execute after the Drive migration. Uses a temporary table and rolls back.
BEGIN;
CREATE TEMP TABLE drive_asset_test(id uuid DEFAULT gen_random_uuid(),item_id uuid DEFAULT gen_random_uuid(),assets jsonb,sent boolean DEFAULT false);
CREATE TRIGGER check_drive BEFORE INSERT OR UPDATE ON drive_asset_test FOR EACH ROW EXECUTE FUNCTION public.like_validate_drive_assets();
DO $$
DECLARE a jsonb := '[{"url":"https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view","type":"link","drive":{"fileId":"1AbCdEfGhIjKlMnOpQrStUvWx","accessConfirmed":false}}]';
BEGIN
  INSERT INTO drive_asset_test(assets) VALUES(a);
  BEGIN
    INSERT INTO drive_asset_test(assets,sent) VALUES(a,true);
    RAISE EXCEPTION 'TEST FAILED: unconfirmed media accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Confira o compartilhamento%' THEN RAISE; END IF;
  END;
  INSERT INTO drive_asset_test(assets,sent) VALUES(jsonb_set(a,'{0,drive,accessConfirmed}','true'),true);
  BEGIN
    INSERT INTO drive_asset_test(assets) VALUES(jsonb_set(a,'{0,url}','"https://drive.google.com.evil.test/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view"'));
    RAISE EXCEPTION 'TEST FAILED: unsafe URL accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Referência do Google Drive inválida%' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO drive_asset_test(assets) VALUES(jsonb_set(a,'{0,drive,fileId}','"differentId"'));
    RAISE EXCEPTION 'TEST FAILED: mismatched ID accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM NOT LIKE 'Referência do Google Drive inválida%' THEN RAISE; END IF;
  END;
END $$;
ROLLBACK;
SELECT 'Drive reference and sharing acknowledgement checks passed' AS result;
