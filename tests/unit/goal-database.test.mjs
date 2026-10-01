// Execução: PGLITE_MODULE=/caminho/para/@electric-sql/pglite/dist/index.js node tests/unit/goal-database.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(
  process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE).href : "@electric-sql/pglite"
);
const db = new PGlite();
await db.exec(`CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.actor',true),'')::uuid $$;
CREATE FUNCTION public.is_agency_org(org uuid) RETURNS boolean LANGUAGE sql AS $$ SELECT org::text = current_setting('test.org',true) $$;
CREATE TABLE workspace_goals(id uuid primary key,organization_id uuid,title text,metric text,active boolean default true,week_start date,recurring boolean);
CREATE TABLE biblioteca_categorias(id uuid primary key);
`);
await db.exec(
  readFileSync(
    new URL(
      "../../supabase/migrations/20261001120000_echo_metas_checklist_categorias.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
const org = "11111111-1111-4111-8111-111111111111",
  goal = "22222222-2222-4222-8222-222222222222";
await db.exec(
  `SET test.actor='${org}'; SET test.org='${org}'; INSERT INTO workspace_goals(id,organization_id,title,metric,week_start,recurring,checklist) VALUES ('${goal}','${org}','Stories','checklist','2026-09-28',true,'[{"id":"a","title":"Roteiro"},{"id":"b","title":"Peças"}]');`,
);
const set = async (week, item, done) =>
  db.query("select echo_set_goal_item($1,$2,$3,$4)", [goal, week, item, done]);
await set("2026-09-28", "a", true);
await set("2026-09-28", "a", true);
let rows = (await db.query("select * from workspace_goal_occurrences")).rows;
assert.equal(rows.length, 1);
assert.equal(Object.keys(rows[0].completed).length, 1);
await set("2026-10-05", "b", true);
assert.equal((await db.query("select * from workspace_goal_occurrences")).rows.length, 2);
await set("2026-09-28", "a", false);
assert.equal(
  Object.keys(
    (
      await db.query(
        "select completed from workspace_goal_occurrences where week_start='2026-09-28'",
      )
    ).rows[0].completed,
  ).length,
  0,
);
await assert.rejects(() => set("2026-09-28", "missing", true));
await assert.rejects(() => set("2026-09-29", "a", true));
await db.exec(`SET test.org='33333333-3333-4333-8333-333333333333'`);
await assert.rejects(() => set("2026-09-28", "a", true));
await db.exec(
  "GRANT USAGE ON SCHEMA auth TO authenticated; GRANT SELECT ON workspace_goals TO authenticated; SET ROLE authenticated;",
);
assert.equal(
  (await db.query("select * from workspace_goal_occurrences")).rows.length,
  0,
  "RLS isola outra agência",
);
await assert.rejects(() => db.exec("delete from workspace_goal_occurrences"));
await db.close();
console.log("Banco: migração, idempotência, semanas, reabertura, validação e isolamento. OK");
