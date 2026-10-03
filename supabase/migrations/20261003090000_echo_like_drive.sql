-- Mídias do Like ficam no Drive; referências e decisões permanecem no Echo.
ALTER TABLE public.like_settings ADD COLUMN IF NOT EXISTS drive_folder_url text;
ALTER TABLE public.like_settings ADD CONSTRAINT like_settings_drive_folder_url_check
  CHECK (drive_folder_url IS NULL OR drive_folder_url ~ '^https://drive[.]google[.]com/drive/(u/[0-9]+/)?folders/[A-Za-z0-9_-]{10,200}([/?#].*)?$');

-- Validate the reference, not just a client-provided file ID. No tokens are stored.
CREATE OR REPLACE FUNCTION public.like_drive_file_id(p_url text) RETURNS text
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT substring(p_url from '^https://drive[.]google[.]com/file/d/([A-Za-z0-9_-]{10,200})/view(?:[?]resourcekey=[A-Za-z0-9_-]{1,200})?$')
$$;

CREATE OR REPLACE FUNCTION public.like_validate_drive_assets() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE asset jsonb; file_id text; sending boolean;
BEGIN
  sending := NEW.sent AND (TG_OP = 'INSERT' OR NOT OLD.sent);
  IF jsonb_typeof(NEW.assets) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Lista de mídias inválida.'; END IF;
  FOR asset IN SELECT value FROM jsonb_array_elements(NEW.assets) LOOP
    IF asset ? 'drive' OR asset->>'url' LIKE 'https://drive.google.com/%' THEN
      file_id := public.like_drive_file_id(asset->>'url');
      IF file_id IS NULL OR file_id IS DISTINCT FROM asset->'drive'->>'fileId' OR asset->>'type' IS DISTINCT FROM 'link' THEN
        RAISE EXCEPTION 'Referência do Google Drive inválida.';
      END IF;
      IF sending AND asset->'drive'->>'accessConfirmed' IS DISTINCT FROM 'true' THEN
        RAISE EXCEPTION 'Confira o compartilhamento dos arquivos do Drive com os avaliadores antes de enviar.';
      END IF;
      IF sending AND EXISTS (
        SELECT 1 FROM public.like_versions v, LATERAL jsonb_array_elements(v.assets) a
        WHERE v.item_id = NEW.item_id AND v.id <> NEW.id AND v.sent
          AND public.like_drive_file_id(a->>'url') = file_id
      ) THEN RAISE EXCEPTION 'Use um novo arquivo do Drive para esta revisão e preserve o arquivo anterior.'; END IF;
    END IF;
  END LOOP;
  RETURN NEW;
END $$;
CREATE TRIGGER like_validate_drive_assets BEFORE INSERT OR UPDATE ON public.like_versions
  FOR EACH ROW EXECUTE FUNCTION public.like_validate_drive_assets();

-- O módulo só é reativado após publicar e verificar a aplicação.
-- UPDATE public.platform_modules SET status='active', reason=NULL, updated_at=now() WHERE module='like';
