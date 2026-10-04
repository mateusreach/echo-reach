-- Formatos iniciais para o Like: só preenche lacunas, sem alterar identidade existente.
INSERT INTO public.brand_identity_channels (brand_id, key, name, active, order_index)
SELECT b.id, 'instagram', 'Instagram', true, 0
FROM public.brands b
WHERE NOT EXISTS (
  SELECT 1 FROM public.brand_identity_channels c
  WHERE c.brand_id = b.id AND c.key = 'instagram'
);

INSERT INTO public.brand_identity_presets (channel_id, name, format, dimension, active, order_index)
SELECT c.id, p.name, p.format, p.dimension, true, p.order_index
FROM public.brand_identity_channels c
CROSS JOIN (VALUES
  ('Feed', 'estatico', '1080×1350', 0),
  ('Stories', 'stories', '1080×1920', 1),
  ('Carrossel', 'carrossel', '1080×1350', 2),
  ('Vídeo vertical', 'video', '1080×1920', 3)
) AS p(name, format, dimension, order_index)
WHERE c.key = 'instagram'
  AND NOT EXISTS (
    SELECT 1 FROM public.brand_identity_presets x
    WHERE x.channel_id = c.id AND x.format = p.format
  );
