import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE).href : "@electric-sql/pglite");
const db = new PGlite();
const a = "11111111-1111-4111-8111-111111111111", b = "22222222-2222-4222-8222-222222222222", user = "33333333-3333-4333-8333-333333333333";
await db.exec(`CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE SCHEMA storage;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '${user}'::uuid $$;
CREATE TABLE brands(id uuid primary key, modules jsonb DEFAULT '{"plano":true}');
CREATE TABLE profiles(id uuid primary key,display_name text); INSERT INTO profiles VALUES ('${user}','Equipe');
INSERT INTO brands(id) VALUES ('${a}'),('${b}');
CREATE FUNCTION is_agency_for_brand(id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true)='team' AND id::text=current_setting('test.brand',true) $$;
CREATE FUNCTION is_brand_member(id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true)='client' AND id::text=current_setting('test.brand',true) $$;
CREATE FUNCTION has_brand_permission(p text,id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.permission',true)='yes' $$;
CREATE TABLE storage.buckets(id text primary key,name text,public boolean);
CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid(),bucket_id text,name text); ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION storage.foldername(n text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array(n,'/') $$;
GRANT USAGE ON SCHEMA public,auth,storage TO authenticated;
GRANT SELECT,UPDATE ON brands TO authenticated; GRANT SELECT,INSERT,DELETE ON storage.objects TO authenticated;
SET test.role='team'; SET test.brand='${a}'; SET test.permission='yes';`);
for (const table of ["brand_home_sections", "objectives", "espaco360_initiatives", "espaco360_campaigns", "brand_section_versions"]) {
  await db.exec(`CREATE TABLE ${table}(brand_id uuid, title text); ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;
  CREATE POLICY initial_read ON ${table} FOR SELECT TO authenticated USING (is_agency_for_brand(brand_id) OR is_brand_member(brand_id));
  GRANT SELECT ON ${table} TO authenticated; INSERT INTO ${table} VALUES ('${a}','Legado');`);
}
await db.exec(readFileSync(new URL("../../supabase/migrations/20261001000001_visual_plans.sql",import.meta.url),"utf8"));
const doc = { title: "Plano", period: "2026", status: "rascunho", sections: [
  { id:"public",title:"Publicado",visible:true,notes:"SEGREDO",blocks:[{files:[{url:`storage://${a}/foto.png`}]}] },
  { id:"private",title:"Interno",visible:false,notes:"SEGREDO",blocks:[] },
] };
await db.exec("SET ROLE authenticated;");
await db.query("INSERT INTO brand_plan_documents(brand_id,document) VALUES($1,$2)",[a,JSON.stringify(doc)]);
await assert.rejects(() => db.query("INSERT INTO brand_plan_documents(brand_id,document) VALUES($1,$2)",[b,JSON.stringify(doc)]));
await assert.rejects(() => db.query("SELECT publish_visual_plan($1,9)",[a]));
const published = (await db.query("SELECT publish_visual_plan($1,1) AS result",[a])).rows[0].result;
assert.equal(published.document.sections.length,1); assert.equal(published.document.sections[0].notes,"");
assert.equal((await db.query("SELECT * FROM brand_plan_events")).rows.length,1);
const revised = (await db.query("UPDATE brand_plan_documents SET document=$1 WHERE brand_id=$2 AND version=1 RETURNING version", [JSON.stringify({ ...doc, title: "Revisado" }), a])).rows[0];
assert.equal(revised.version,2,"banco avança a versão também fora da interface");
assert.equal((await db.query("UPDATE brand_plan_documents SET document=$1 WHERE brand_id=$2 AND version=1 RETURNING *",[JSON.stringify(doc),a])).rows.length,0,"rejeita gravação de versão antiga");
await db.exec(`INSERT INTO storage.objects(bucket_id,name) VALUES ('plan-assets','${a}/foto.png'),('plan-assets','${a}/draft.png'); SET test.role='client';`);
assert.equal((await db.query("SELECT * FROM brand_plan_documents")).rows.length,0,"cliente não lê rascunho");
assert.equal((await db.query("SELECT * FROM brand_plan_publications")).rows.length,1);
assert.equal((await db.query("SELECT * FROM brand_plan_events")).rows.length,0,"histórico e comentários internos ocultos");
assert.equal((await db.query("SELECT * FROM brand_home_sections")).rows.length,0,"campos legados deixam de aparecer após publicação visual");
assert.equal((await db.query("SELECT * FROM storage.objects")).rows.length,1,"somente arquivo publicado acessível");
await assert.rejects(() => db.query("SELECT publish_visual_plan($1,1)",[a]));
await assert.rejects(() => db.exec("UPDATE brands SET plan_kind='consulta'"));
await db.exec("SET test.permission='no'"); assert.equal((await db.query("SELECT * FROM brand_plan_publications")).rows.length,0);
await db.exec(`SET test.permission='yes'; SET test.brand='${b}'`); assert.equal((await db.query("SELECT * FROM brand_plan_publications")).rows.length,0,"isola marca");
await db.exec(`SET test.role='team'; SET test.brand='${a}'; UPDATE brands SET plan_kind='consulta' WHERE id='${a}'; SET test.role='client';`);
assert.equal((await db.query("SELECT * FROM brand_plan_publications")).rows.length,0,"consulta indisponível por SQL direto");
assert.equal((await db.query("SELECT * FROM storage.objects")).rows.length,0,"arquivos da consulta restritos");
for (const table of ["brand_home_sections", "objectives", "espaco360_initiatives", "espaco360_campaigns", "brand_section_versions"]) assert.equal((await db.query(`SELECT * FROM ${table}`)).rows.length,0,`consulta oculta ${table}`);
await db.exec("SET test.role='team'"); await assert.rejects(() => db.query("SELECT publish_visual_plan($1,1)",[a]));
await db.close(); console.log("Banco: migração, publicação sanitizada, rascunho, permissões por marca, Consulta, legado, arquivos e autorização da agência. OK");
