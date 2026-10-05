-- Cadastros do anexo: apenas na organização identificada pelo e-mail de Mateus.
-- Sem senhas, sem criação de auth.users e sem conceder acesso administrativo.
DO $$
DECLARE org uuid; person record; client record; b uuid; template uuid; existing_front uuid; lead integer;
BEGIN
 SELECT organization_id INTO org FROM public.profiles WHERE lower(email)='mateus@reachbrasil.com.br';
 IF org IS NULL THEN SELECT id INTO org FROM public.organizations WHERE slug='reach'; END IF;
 IF org IS NULL THEN RAISE EXCEPTION 'Cadastros Reach não aplicados: identifique a organização de Mateus antes de executar esta migração.'; END IF;
 FOR person IN SELECT * FROM (VALUES
  ('Mateus Viana','mateus@reachbrasil.com.br'),('Guilherme','guilherme@reachbrasil.com.br'),('Júlia','julia@reachbrasil.com.br'),('João','joao@reachbrasil.com.br')) AS p(name,email) LOOP
  INSERT INTO public.team_members(organization_id,name,email,kind,user_id)
  SELECT org,person.name,person.email,'agency',(SELECT id FROM public.profiles WHERE lower(email)=person.email AND organization_id=org)
  WHERE NOT EXISTS(SELECT 1 FROM public.team_members WHERE organization_id=org AND (lower(email)=person.email OR lower(name)=lower(person.name)));
 END LOOP;
 FOR client IN SELECT * FROM (VALUES
 ('Brito','brito','Feed do Instagram'),('Isabela Gomes','isabela-gomes','Feed do Instagram'),('Spirale','spirale','Feed do Instagram'),('Gaby Mota Cachos','gaby-mota-cachos','Feed do Instagram'),('Gamô Ateliê','gamo-atelie','Feed do Instagram'),('Eliza','eliza','Feed do Instagram'),('Zelus','zelus','Feed do Instagram'),('Esense','esense','Feed do Instagram'),('A Emporium','emporium','Feed do Instagram'),('Fina Fragrância','fina-fragrancia','Feed do Instagram'),('Pão de Queijo da Maria','pao-de-queijo-da-maria','Feed do Instagram'),('Dra. Giuliana','dra-giuliana','Feed do Instagram'),('Teu Viana','teu-viana','Feed do Instagram'),('Reach Publi','reach-publi','Feed do Instagram'),
 ('Fina Fragrância','fina-fragrancia','Gestão do TikTok'),('Reach Publi','reach-publi','Gestão do TikTok'),('Teu Viana','teu-viana','Gestão do TikTok'),('Eliza','eliza','Stories Posts Fixos'),('Zelus','zelus','Stories Gravação Semanal'),('Isabela Gomes','isabela-gomes','Stories Dicas'),('Spirale','spirale','Stories Dicas')) AS c(name,slug,model) LOOP
  SELECT id INTO b FROM public.brands WHERE organization_id=org AND (slug=client.slug OR lower(name)=lower(client.name)) LIMIT 1;
  IF b IS NULL THEN
    INSERT INTO public.brands(organization_id,name,slug,status) VALUES(org,client.name,client.slug,'onboarding') ON CONFLICT(slug) DO NOTHING RETURNING id INTO b;
  END IF;
  IF b IS NULL THEN CONTINUE; END IF;
  SELECT id INTO template FROM public.workspace_templates WHERE organization_id=org AND name=client.model LIMIT 1;
  SELECT greatest(7,coalesce(max((v->>'days_before')::integer),7)) INTO lead FROM public.workspace_templates t CROSS JOIN LATERAL jsonb_array_elements(t.tasks) v WHERE t.id=template;
  SELECT id INTO existing_front FROM public.workspace_fronts WHERE brand_id=b AND (name=client.model OR (client.model='Feed do Instagram' AND name='Feed') OR (client.model='Gestão do TikTok' AND name='TikTok') OR (client.model LIKE 'Stories%' AND name='Stories')) LIMIT 1;
  IF existing_front IS NULL THEN
   INSERT INTO public.workspace_fronts(brand_id,name,recurrence,lead_days,template_id) VALUES(b,client.model,'weekly',lead,template);
  ELSE
   UPDATE public.workspace_fronts SET template_id=template,lead_days=greatest(lead_days,lead) WHERE id=existing_front AND template_id IS NULL;
   END IF;
 END LOOP;
END $$;