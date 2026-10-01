-- Echo · Brand habilitado para Reach Publi e Teu Viana (01/10/2026)
-- As duas marcas foram cadastradas pela migração 07 com modules = {"brand": true, ...},
-- chave que o app não reconhecia: o Plano ficava fora do menu do Brand.
-- Alteração pontual e idempotente: só estas duas marcas, só a chave de módulos,
-- preservando as demais flags, conteúdo, contratos e acessos.
UPDATE public.brands
SET modules = (coalesce(modules, '{}'::jsonb) - 'brand') || jsonb_build_object('biblioteca', true, 'plano', true),
    updated_at = now()
WHERE slug IN ('reach-publi', 'teu-viana')
  AND (modules ? 'brand' OR coalesce((modules->>'plano')::boolean, false) = false OR coalesce((modules->>'biblioteca')::boolean, true) = false);
