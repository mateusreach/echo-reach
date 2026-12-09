// Agenda de avaliações: migração real em Postgres (PGlite), com papéis e RLS.
// Execução: PGLITE_MODULE=/caminho/para/@electric-sql/pglite/dist/index.js node tests/unit/review-agenda-database.test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
const { PGlite } = await import(process.env.PGLITE_MODULE ? pathToFileURL(process.env.PGLITE_MODULE).href : "@electric-sql/pglite");
const db = new PGlite();

const ORG = "00000000-0000-4000-8000-000000000001";
const BRAND = "00000000-0000-4000-8000-0000000000b1";
const MATEUS = "00000000-0000-4000-8000-0000000000a1"; // administrador (direção)
const GUI = "00000000-0000-4000-8000-0000000000a2"; // liderança, sem permissão de avaliar
const JULIA = "00000000-0000-4000-8000-0000000000a3"; // equipe
const T1 = "00000000-0000-4000-8000-0000000000c1", T2 = "00000000-0000-4000-8000-0000000000c2", T3 = "00000000-0000-4000-8000-0000000000c3", T4 = "00000000-0000-4000-8000-0000000000c4";

await db.exec(`
CREATE ROLE authenticated; CREATE ROLE anon; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.actor', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated; GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
CREATE TYPE public.app_role AS ENUM ('agency_admin', 'agency_member', 'client');
CREATE TABLE organizations(id uuid PRIMARY KEY);
CREATE TABLE profiles(id uuid PRIMARY KEY, organization_id uuid, display_name text, email text, active boolean DEFAULT true, created_at timestamptz DEFAULT now());
CREATE TABLE user_roles(user_id uuid, role public.app_role, organization_id uuid);
CREATE TABLE user_permissions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, organization_id uuid, permission text, created_at timestamptz DEFAULT now());
CREATE TABLE brands(id uuid PRIMARY KEY, organization_id uuid, slug text);
CREATE TABLE brand_workflow_settings(brand_id uuid PRIMARY KEY, reviewer_id uuid);
CREATE TABLE workspace_tasks(id uuid PRIMARY KEY, brand_id uuid, title text, status text, material_type text, review_owner_id uuid, note text, completed_at timestamptz);
CREATE TABLE workspace_reviews(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), task_id uuid, brand_id uuid, scope text, decision text, phrases text[], comment text, checklist jsonb, reviewer_id uuid, reviewer_name text, created_at timestamptz DEFAULT now());
CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, brand_id uuid, kind text, title text, body text, link text);
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE FUNCTION has_role(_u uuid, _r public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = _u AND role = _r) $$;
CREATE FUNCTION has_permission(_p text, _u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT has_role(_u, 'agency_admin') OR EXISTS (SELECT 1 FROM user_permissions WHERE user_id = _u AND permission = _p) $$;
CREATE FUNCTION is_agency() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT EXISTS (SELECT 1 FROM user_roles WHERE user_id = auth.uid() AND role IN ('agency_admin', 'agency_member')) $$;
CREATE FUNCTION is_agency_org(o uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT is_agency() AND o = (SELECT organization_id FROM profiles WHERE id = auth.uid()) $$;
CREATE FUNCTION is_agency_for_brand(b uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT is_agency() AND EXISTS (SELECT 1 FROM brands x WHERE x.id = b AND is_agency_org(x.organization_id)) $$;
GRANT SELECT, UPDATE ON workspace_tasks TO authenticated; GRANT SELECT ON workspace_reviews TO authenticated;
INSERT INTO organizations VALUES ('${ORG}');
INSERT INTO profiles(id, organization_id, display_name) VALUES ('${MATEUS}', '${ORG}', 'Mateus Viana'), ('${GUI}', '${ORG}', 'Guilherme'), ('${JULIA}', '${ORG}', 'Júlia');
INSERT INTO user_roles VALUES ('${MATEUS}', 'agency_admin', '${ORG}'), ('${GUI}', 'agency_member', '${ORG}'), ('${JULIA}', 'agency_member', '${ORG}');
INSERT INTO user_permissions(user_id, permission) VALUES ('${GUI}', 'lideranca.administrar');
INSERT INTO brands VALUES ('${BRAND}', '${ORG}', 'fina');
INSERT INTO workspace_tasks(id, brand_id, title, status, material_type) VALUES
  ('${T1}', '${BRAND}', 'Artes', 'Iniciada', 'carrossel'), ('${T2}', '${BRAND}', 'Roteiros', 'Parada', NULL),
  ('${T3}', '${BRAND}', 'Vídeos', 'Ajuste', 'video'), ('${T4}', '${BRAND}', 'Legendas', 'Avaliação interna', NULL);
`);
await db.exec(readFileSync(new URL("../../supabase/migrations/20261209090000_echo_agenda_avaliacoes.sql", import.meta.url), "utf8"));

const as = async (user) => { await db.exec(`RESET ROLE; SET test.actor = '${user}'; SET ROLE authenticated;`); };
const q = async (sql, params) => (await db.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
const fails = async (sql, params, re) => { await assert.rejects(() => db.query(sql, params), re); };
const root = async () => db.exec("RESET ROLE;");

// Datas a partir de hoje no fuso configurado. Para o teste, todos os dias têm avaliação.
await root();
await db.exec(`UPDATE review_agenda_settings SET weekdays = '{0,1,2,3,4,5,6}'`);
const today = (await one(`SELECT echo_review_today('${ORG}')::text AS d`)).d;
const plus = (n) => { const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const tomorrow = plus(1);

// Janelas criadas para a organização, sem horário presumido.
const windows = await q(`SELECT key, starts_at, capacity FROM review_windows WHERE organization_id = '${ORG}' ORDER BY key`);
assert.equal(windows.length, 4);
assert.ok(windows.every((w) => w.starts_at === null && w.capacity === null), "janelas sem horário/capacidade até a direção configurar");

// 1. Agendar para amanhã um material em produção, sem mudar o status.
await as(JULIA);
const b1 = (await one(`SELECT echo_review_book($1, $2, 'tarde_inicio', NULL, 'Prioridade do cliente') AS id`, [T1, tomorrow])).id;
let t1 = await one(`SELECT status FROM workspace_tasks WHERE id = $1`, [T1]);
assert.equal(t1.status, "Iniciada", "agendar não muda o status");
let bk = await one(`SELECT * FROM review_bookings WHERE id = $1`, [b1]);
assert.equal(bk.state, "ativo"); assert.equal(bk.stage, "arte"); assert.equal(bk.round, 1); assert.equal(bk.ready_at, null);
assert.equal(bk.reviewer_id, MATEUS, "avaliador padrão = direção pelo cadastro, sem nome fixo");

// 2. Sem duplicidade (mesmo material/etapa/rodada), inclusive por outra pessoa.
await as(GUI);
await fails(`SELECT echo_review_book($1, $2, 'manha_inicio')`, [T1, tomorrow], /já tem uma avaliação agendada/);
// Não pode escrever direto na tabela (só pelas funções).
await fails(`INSERT INTO review_bookings(organization_id, brand_id, task_id, review_date, window_key) VALUES ('${ORG}', '${BRAND}', '${T2}', '${tomorrow}', 'manha_inicio')`, [], /permission denied/);
// Avaliador sem permissão de avaliar é recusado.
await fails(`SELECT echo_review_book($1, $2, 'tarde_inicio', $3)`, [T2, tomorrow, GUI], /permissão para avaliar/);
// Data passada é recusada.
await fails(`SELECT echo_review_book($1, $2, 'tarde_inicio')`, [T2, plus(-1)], /hoje ou uma data futura/);

// 3. Fila: mais dois na mesma janela; uma urgência entra explicitamente no topo.
const b2 = (await one(`SELECT echo_review_book($1, $2, 'tarde_inicio') AS id`, [T2, tomorrow])).id;
const b4 = (await one(`SELECT echo_review_book($1, $2, 'tarde_inicio', NULL, NULL, NULL, $3) AS id`, [T4, tomorrow, b1])).id;
const order = async () => (await q(`SELECT id FROM review_bookings WHERE state = 'ativo' AND review_date = $1 AND window_key = 'tarde_inicio' ORDER BY position`, [tomorrow])).map((r) => r.id);
assert.deepEqual(await order(), [b4, b1, b2], "urgência inserida antes do primeiro");
assert.ok((await one(`SELECT ready_at FROM review_bookings WHERE id = $1`, [b4])).ready_at, "material já em avaliação entra como pronto");
// Reordenar (descer o b4 para o fim) persiste e é compartilhado.
await as(JULIA);
await q(`SELECT echo_review_move($1, $2, 'tarde_inicio', NULL)`, [b4, tomorrow]);
assert.deepEqual(await order(), [b1, b2, b4]);
await q(`SELECT echo_review_move($1, $2, 'tarde_inicio', $3)`, [b2, tomorrow, b1]);
assert.deepEqual(await order(), [b2, b1, b4]);

// 4. Ficou pronto: a mesma reserva vira "pronta", com a mesma posição; o avaliador vem da reserva.
await q(`UPDATE workspace_tasks SET status = 'Avaliação interna' WHERE id = $1`, [T1]);
bk = await one(`SELECT * FROM review_bookings WHERE id = $1`, [b1]);
assert.ok(bk.ready_at, "pronto"); assert.equal(bk.review_date.toISOString().slice(0, 10), tomorrow); assert.equal(bk.window_key, "tarde_inicio");
assert.deepEqual(await order(), [b2, b1, b4], "posição preservada");
assert.equal((await one(`SELECT count(*)::int AS n FROM review_bookings WHERE task_id = $1`, [T1])).n, 1, "nenhuma reserva nova");
assert.equal((await one(`SELECT review_owner_id FROM workspace_tasks WHERE id = $1`, [T1])).review_owner_id, MATEUS);
// Saiu de avaliação interna antes de ser avaliado: deixa de estar pronto.
await q(`UPDATE workspace_tasks SET status = 'Iniciada' WHERE id = $1`, [T1]);
assert.equal((await one(`SELECT ready_at FROM review_bookings WHERE id = $1`, [b1])).ready_at, null);
await q(`UPDATE workspace_tasks SET status = 'Avaliação interna' WHERE id = $1`, [T1]);

// 5. Reagendar e cancelar não mexem na entrega; o histórico guarda tudo.
await q(`SELECT echo_review_move($1, $2, 'manha_inicio', NULL)`, [b2, plus(2)]);
assert.equal((await one(`SELECT status FROM workspace_tasks WHERE id = $1`, [T2])).status, "Parada");
await q(`SELECT echo_review_cancel($1, 'Material não ficou pronto')`, [b2]);
assert.equal((await one(`SELECT state FROM review_bookings WHERE id = $1`, [b2])).state, "cancelado");
assert.equal((await one(`SELECT status FROM workspace_tasks WHERE id = $1`, [T2])).status, "Parada", "cancelar mantém a entrega intacta");
const ev = (await q(`SELECT kind FROM review_booking_events WHERE booking_id = $1 ORDER BY created_at, kind`, [b2])).map((r) => r.kind);
assert.deepEqual(ev.sort(), ["agendado", "cancelado", "reagendado"]);
// Depois de cancelar, pode reservar de novo (liberou a capacidade e a unicidade).
const b2b = (await one(`SELECT echo_review_book($1, $2, 'manha_fim') AS id`, [T2, plus(3)])).id;
assert.ok(b2b);
// Reagendar exige dia disponível e janela ativa (configuração da direção).
await root();
await db.exec(`UPDATE review_windows SET active = false WHERE key = 'tarde_fim'`);
await as(JULIA);
await fails(`SELECT echo_review_move($1, $2, 'tarde_fim', NULL)`, [b2b, plus(3)], /desativada/);

// 6. Configuração: só a direção altera janelas e dias.
const changed = await q(`UPDATE review_windows SET capacity = 3 WHERE key = 'manha_inicio' RETURNING key`).catch(() => []);
assert.equal(changed.length, 0, "equipe não altera a configuração");
await as(MATEUS);
assert.equal((await q(`UPDATE review_windows SET capacity = 3, starts_at = '08:30', ends_at = '10:00' WHERE key = 'manha_inicio' RETURNING key`)).length, 1);
await fails(`UPDATE review_agenda_settings SET timezone = 'Lua/Base'`, [], /Fuso horário inválido/);

// 7. Decisão: organizar a agenda não dá permissão para aprovar.
await as(GUI);
await fails(`SELECT echo_decide_internal_review($1, 'aprovado', '{}', '', '[]')`, [T1], /não tem permissão/);
await as(MATEUS);
assert.equal((await one(`SELECT echo_decide_internal_review($1, 'ajuste', '{"Ajustar CTA"}', 'Trocar o CTA', '[]') AS s`, [T1])).s, "Ajuste");
bk = await one(`SELECT * FROM review_bookings WHERE id = $1`, [b1]);
assert.equal(bk.state, "realizado"); assert.equal(bk.outcome, "ajuste"); assert.ok(bk.review_id);
assert.equal((await one(`SELECT status FROM workspace_tasks WHERE id = $1`, [T1])).status, "Ajuste", "transição existente preservada");
// Nova rodada vinculada ao mesmo material, preservando a decisão anterior.
await as(JULIA);
const r2 = (await one(`SELECT echo_review_book($1, $2, 'tarde_inicio') AS id`, [T1, plus(1)])).id;
assert.equal((await one(`SELECT round FROM review_bookings WHERE id = $1`, [r2])).round, 2);
assert.equal((await one(`SELECT count(*)::int AS n FROM review_bookings WHERE task_id = $1`, [T1])).n, 2);
assert.equal((await one(`SELECT count(*)::int AS n FROM workspace_reviews WHERE task_id = $1`, [T1])).n, 1);
// Aprovar conclui só esta etapa (não a demanda toda).
await q(`UPDATE workspace_tasks SET status = 'Avaliação interna' WHERE id = $1`, [T1]);
await as(MATEUS);
assert.equal((await one(`SELECT echo_decide_internal_review($1, 'aprovado', '{}', '', '[]') AS s`, [T1])).s, "Concluído");
assert.equal((await one(`SELECT status FROM workspace_tasks WHERE id = $1`, [T2])).status, "Parada");
// Material concluído não recebe nova reserva.
await fails(`SELECT echo_review_book($1, $2, 'tarde_inicio')`, [T1, plus(1)], /já passou da avaliação interna/);

// 8. Notificação só para mudanças relevantes feitas por outra pessoa.
await root();
const notes = await q(`SELECT title FROM notifications WHERE user_id = '${MATEUS}' ORDER BY title`);
assert.ok(notes.some((n) => n.title === "Avaliação cancelada") && notes.some((n) => n.title === "Avaliação reagendada"));

console.log("review-agenda-database: ok");
