import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(
  process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE).href : "@electric-sql/pglite"
);
const db = new PGlite();
const a = "11111111-1111-4111-8111-111111111111",
  b = "22222222-2222-4222-8222-222222222222";
await db.exec(`CREATE ROLE authenticated; CREATE ROLE service_role; CREATE TABLE brands(id uuid primary key);
INSERT INTO brands VALUES ('${a}'),('${b}');
CREATE FUNCTION is_agency_for_brand(id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true)='team' AND id::text=current_setting('test.brand',true) $$;
CREATE FUNCTION is_brand_member(id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.role',true)='client' AND id::text=current_setting('test.brand',true) $$;
CREATE FUNCTION has_brand_permission(p text,id uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT current_setting('test.permission',true)='yes' $$;`);
await db.exec(
  readFileSync(
    new URL("../../supabase/migrations/20261001130000_brand_maps.sql", import.meta.url),
    "utf8",
  ),
);
await db.exec(`SET ROLE authenticated; SET test.role='team'; SET test.brand='${a}';`);
const map = (
  await db.query("INSERT INTO brand_maps(brand_id,title) VALUES ($1,$2) RETURNING *", [
    a,
    "Estratégia",
  ])
).rows[0];
assert.equal(map.visibility, "interno");
await assert.rejects(() =>
  db.query("INSERT INTO brand_maps(brand_id,title) VALUES ($1,$2)", [b, "Outra marca"]),
);
const updated = (
  await db.query(
    "UPDATE brand_maps SET title='Revisada',visibility='cliente' WHERE id=$1 AND version=1 RETURNING *",
    [map.id],
  )
).rows[0];
assert.equal(updated.version, 2);
assert.equal(
  (
    await db.query(
      "UPDATE brand_maps SET title='Sobrescrita' WHERE id=$1 AND version=1 RETURNING *",
      [map.id],
    )
  ).rows.length,
  0,
  "rejeita versão antiga",
);
await assert.rejects(() => db.query("UPDATE brand_maps SET brand_id=$1 WHERE id=$2", [b, map.id]));
await db.exec("SET test.role='client'; SET test.permission='yes';");
assert.equal((await db.query("SELECT * FROM brand_maps")).rows.length, 1);
assert.equal(
  (await db.query("UPDATE brand_maps SET title='Cliente editou' RETURNING *")).rows.length,
  0,
  "cliente somente leitura",
);
await assert.rejects(() =>
  db.query("INSERT INTO brand_maps(brand_id,title) VALUES ($1,$2)", [a, "Cliente criou"]),
);
await db.exec("SET test.permission='no'");
assert.equal(
  (await db.query("SELECT * FROM brand_maps")).rows.length,
  0,
  "respeita acesso ao plano",
);
await db.exec(`SET test.permission='yes'; SET test.brand='${b}'`);
assert.equal(
  (await db.query("SELECT * FROM brand_maps")).rows.length,
  0,
  "isola cliente de outra marca",
);
await db.exec(
  `SET test.role='team'; SET test.brand='${a}'; UPDATE brand_maps SET archived=true; SET test.role='client';`,
);
assert.equal(
  (await db.query("SELECT * FROM brand_maps")).rows.length,
  0,
  "arquivo sai da visão do cliente",
);
await db.exec(
  `SET test.role='team'; UPDATE brand_maps SET archived=false,visibility='interno'; SET test.role='client';`,
);
assert.equal(
  (await db.query("SELECT * FROM brand_maps")).rows.length,
  0,
  "painel interno invisível ao cliente",
);
await db.close();
console.log(
  "Banco MAPA: migração, versão, RLS por marca, compartilhamento, arquivo e cliente somente leitura. OK",
);
