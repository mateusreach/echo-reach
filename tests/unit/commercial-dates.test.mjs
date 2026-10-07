// Datas do calendário: feriados móveis, datas comerciais, ramos, aniversário e duração.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

const src = readFileSync(new URL("../../src/lib/commercial-dates.ts", import.meta.url), "utf8");
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const m = await import(`data:text/javascript;base64,${Buffer.from(js).toString("base64")}`);
const base = { ...m.DEFAULT_SETTINGS };
const find = (list, title, year) => list.find((d) => d.title === title && d.start.startsWith(String(year)));

test("Páscoa e datas móveis", () => {
  const p = (y) => { const d = m.easter(y); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  assert.equal(p(2024), "2024-3-31");
  assert.equal(p(2025), "2025-4-20");
  assert.equal(p(2026), "2026-4-5");
  assert.equal(p(2027), "2027-3-28");
  const y26 = m.datesBetween("2026-01-01", "2026-12-31", { agency: base });
  assert.equal(find(y26, "Carnaval", 2026).start, "2026-02-17");
  assert.equal(find(y26, "Sexta-feira Santa", 2026).start, "2026-04-03");
  assert.equal(find(y26, "Corpus Christi", 2026).start, "2026-06-04");
  assert.equal(find(y26, "Dia das Mães", 2026).start, "2026-05-10");
  assert.equal(find(y26, "Dia dos Pais", 2026).start, "2026-08-09");
  assert.equal(find(y26, "Black Friday", 2026).start, "2026-11-27");
  assert.equal(find(y26, "Cyber Monday", 2026).start, "2026-11-30");
  const y25 = m.datesBetween("2025-01-01", "2025-12-31", { agency: base });
  assert.equal(find(y25, "Black Friday", 2025).start, "2025-11-28");
  assert.equal(find(y25, "Dia das Mães", 2025).start, "2025-05-11");
});

test("Ramo do cliente liga as datas do segmento; sem ramo, não aparecem", () => {
  const sem = m.datesBetween("2026-10-01", "2026-10-31", { agency: base });
  assert.ok(!sem.some((d) => d.title === "Dia do Médico"));
  const saude = m.datesBetween("2026-10-01", "2026-10-31", { agency: base, client: { ...base, segments: ["saude"] } });
  assert.ok(saude.some((d) => d.title === "Dia do Médico" && d.start === "2026-10-18"));
  const rosa = saude.find((d) => d.title === "Outubro Rosa");
  assert.equal(rosa.start, "2026-10-01"); assert.equal(rosa.end, "2026-10-31");
  assert.equal(find(m.datesBetween("2024-01-01", "2024-12-31", { agency: base, client: { ...base, segments: ["tecnologia"] } }), "Dia do Programador", 2024).start, "2024-09-12");
  assert.deepEqual(m.suggestSegments("Clínica de dermatologia"), ["saude"]);
});

test("Feriados desligados, data desligada e Natal sem duplicar", () => {
  const off = m.datesBetween("2026-04-01", "2026-04-30", { agency: { ...base, showHolidays: false } });
  assert.ok(!off.some((d) => d.kind === "feriado"));
  const semPascoa = m.datesBetween("2026-04-01", "2026-04-30", { agency: { ...base, disabledKeys: ["pascoa"] } });
  assert.ok(!semPascoa.some((d) => d.title === "Páscoa"));
  const dez = m.datesBetween("2026-12-25", "2026-12-25", { agency: base });
  assert.equal(dez.filter((d) => d.title === "Natal").length, 1);
});

test("Aniversário da marca: dia, semana e mês; datas personalizadas", () => {
  const sem = m.datesBetween("2026-03-01", "2026-03-31", { agency: base, client: { ...base, birthday: "2015-03-11", birthdaySpan: "semana" } });
  const b = sem.find((d) => d.kind === "aniversario");
  assert.equal(b.start, "2026-03-09"); assert.equal(b.end, "2026-03-15"); assert.match(b.title, /11 anos/);
  const custom = m.datesBetween("2026-05-01", "2026-05-31", { agency: base, custom: [{ id: "x", title: "Aniversário da Reach", kind: "marca", month: 5, day: 20, year: null, span: "dia", scope: "agencia" }] });
  assert.ok(custom.some((d) => d.title === "Aniversário da Reach" && d.start === "2026-05-20"));
});
