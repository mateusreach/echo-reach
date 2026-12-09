// Rotinas recorrentes, períodos da grade de Agendamentos e digitação de datas (relatório do Guilherme).
import strict from 'node:assert/strict';
// Objetos do vm vêm de outro realm: compara pelo conteúdo.
const plain = (v) => JSON.parse(JSON.stringify(v));
const assert = Object.assign((...a) => strict(...a), strict, { deepEqual: (a, b, m) => strict.deepEqual(plain(a), plain(b), m) });
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const load = (file, stubs = {}, jsx = false) => {
  const src = readFileSync(new URL(`../../src/${file}`, import.meta.url), 'utf8');
  const js = ts.transpileModule(src, { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: jsx ? ts.JsxEmit.ReactJSX : undefined } }).outputText;
  const any = new Proxy(function () {}, { get: (_t, k) => (k === '__esModule' ? false : any), apply: () => any });
  const ctx = { exports: {}, module: {}, require: (m) => stubs[m] ?? any, Date, Map, Set, Number, String, Array, Object, Math, RegExp, JSON, Intl, Infinity, Promise, crypto: globalThis.crypto, structuredClone, globalThis: {} };
  ctx.module.exports = ctx.exports;
  vm.runInNewContext(js, ctx);
  return ctx.exports;
};

// ----- Recorrência ------------------------------------------------------------------------
const ical = load('lib/ical.ts');
const { routineOccurrences, routineDates } = ical;
const base = { weekday: null, month_day: null, start_date: '2026-12-01', weekdays: [], end_date: null, off_days: 'manter' };

// Todo dia: inclui sábado e domingo.
assert.deepEqual(routineDates({ ...base, frequency: 'diaria' }, '2026-12-04', '2026-12-07'), ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
// Dias úteis: pula fim de semana e feriado (25/12 é sexta).
const off = new Set(['2026-12-25']);
assert.deepEqual(routineDates({ ...base, frequency: 'dias_uteis' }, '2026-12-24', '2026-12-29', off), ['2026-12-24', '2026-12-28', '2026-12-29']);
// Dias da semana escolhidos (seg, qua, sex).
assert.deepEqual(routineDates({ ...base, frequency: 'dias_semana', weekdays: [1, 3, 5] }, '2026-12-07', '2026-12-13'), ['2026-12-07', '2026-12-09', '2026-12-11']);
// Fim da série.
assert.deepEqual(routineDates({ ...base, frequency: 'diaria', end_date: '2026-12-02' }, '2026-11-28', '2026-12-10'), ['2026-12-01', '2026-12-02']);
// Feriado: pular x adiar x manter.
const fri = { ...base, frequency: 'semanal', weekday: 5 };
assert.deepEqual(routineDates({ ...fri, off_days: 'pular' }, '2026-12-21', '2026-12-31', off), []);
assert.deepEqual(routineOccurrences({ ...fri, off_days: 'adiar' }, '2026-12-21', '2026-12-31', off).map((o) => [o.date, o.ruleDate]), [['2026-12-28', '2026-12-25']]);
assert.deepEqual(routineDates({ ...fri, off_days: 'manter' }, '2026-12-21', '2026-12-31', off), ['2026-12-25']);
// Mensal dia 31 em fevereiro vira o último dia; virada de ano.
assert.deepEqual(routineDates({ ...base, frequency: 'mensal', month_day: 31 }, '2026-12-01', '2027-02-28'), ['2026-12-31', '2027-01-31', '2027-02-28']);
// Antigas continuam iguais (quinzenal conta a partir do início).
assert.deepEqual(routineDates({ frequency: 'quinzenal', weekday: 5, month_day: null, start_date: '2026-10-02' }, '2026-10-01', '2026-10-31'), ['2026-10-02', '2026-10-16', '2026-10-30']);
// Uma rotina diária de um ano inteiro não cria linhas: são só datas calculadas.
assert.equal(routineDates({ ...base, frequency: 'diaria', start_date: '2026-01-01' }, '2026-01-01', '2026-12-31').length, 365);

// ----- Série x ocorrências -----------------------------------------------------------------
const wd = { toISO: (d) => d.toISOString().slice(0, 10), today: () => new Date('2026-12-08T12:00:00Z'), addDays: (d, n) => new Date(d.getTime() + n * 864e5) };
const agenda = load('lib/agenda-data.ts', { './ical': ical, './workspace-data': wd, './home-data': { isDemoMode: () => true } });
const { buildOccurrences, normalizeRoutine } = agenda;
const R = (o) => ({ id: 'r', title: 'Checar posts', description: null, frequency: 'diaria', weekday: null, month_day: null, start_date: '2026-12-01', start_time: '10:00', duration_min: 30, people: [], active: true, weekdays: [], end_date: null, kind: 'tarefa', completion: 'equipe', owner_id: null, brand_ids: [], off_days: 'manter', parent_id: null, created_at: '2026-12-01T08:00:00Z', ...o });
const row = (o) => ({ routine_id: 'r', status: 'pendente', moved_to: null, moved_time: null, note: null, reason: null, done_by: [], done_at: null, started_at: null, updated_at: null, ...o });
const T = '2026-12-08';
// Concluir hoje não conclui amanhã.
let occ = buildOccurrences([R()], [row({ occurrence_date: T, status: 'concluida' })], T, '2026-12-09', { today: T });
assert.deepEqual(occ.map((o) => [o.date, o.status]), [[T, 'concluida'], ['2026-12-09', 'pendente']]);
assert.equal(occ[0].endTime, '10:30');
// Dias anteriores sem conclusão ficam atrasados; antes da criação não cobram.
occ = buildOccurrences([R({ created_at: '2026-12-06T10:00:00Z' })], [row({ occurrence_date: '2026-12-07', status: 'concluida' })], '2026-12-01', T, { today: T });
assert.deepEqual(occ.map((o) => [o.date, o.late]), [['2026-12-06', true], ['2026-12-07', false], [T, false]]);
// Compromisso nunca atrasa.
assert.ok(buildOccurrences([R({ kind: 'compromisso' })], [], '2026-12-05', T, { today: T }).every((o) => !o.late));
// Pausada não gera nada.
assert.equal(buildOccurrences([R({ active: false })], [], T, T, { today: T }).length, 0);
// Adiar: sai do dia previsto, aparece no novo dia, pendente, com a identidade antiga.
occ = buildOccurrences([R()], [row({ occurrence_date: T, status: 'adiada', moved_to: '2026-12-10', reason: 'cliente pediu' })], T, '2026-12-10', { today: T });
assert.deepEqual(occ.map((o) => [o.date, o.ruleDate, o.status, o.moved]), [['2026-12-09', '2026-12-09', 'pendente', false], ['2026-12-10', '2026-12-10', 'pendente', false], ['2026-12-10', T, 'pendente', true]]);
// Cancelada fica no histórico como cancelada (não atrasa).
occ = buildOccurrences([R()], [row({ occurrence_date: '2026-12-07', status: 'cancelada', reason: 'feriado interno' })], '2026-12-07', '2026-12-07', { today: T });
assert.equal(occ[0].status, 'cancelada'); assert.equal(occ[0].late, false);
// Por pessoa: concluí a minha; para outra pessoa segue pendente.
const ind = [R({ completion: 'individual' })];
const rr = [row({ occurrence_date: T, done_by: ['u1'] })];
assert.equal(buildOccurrences(ind, rr, T, T, { today: T, userId: 'u1' })[0].status, 'concluida');
assert.equal(buildOccurrences(ind, rr, T, T, { today: T, userId: 'u2' })[0].status, 'pendente');
// Normalização: um dia só vira "semanal" (funciona sem a atualização do banco); vazio é recusado.
const n = normalizeRoutine({ ...R({ frequency: 'dias_semana', weekdays: [3] }), title: ' Pauta ' });
assert.equal(n.frequency, 'semanal'); assert.equal(n.weekday, 3); assert.equal(n.title, 'Pauta');
assert.throws(() => normalizeRoutine({ ...R({ frequency: 'dias_semana', weekdays: [] }) }), /dia da semana/);
assert.throws(() => normalizeRoutine({ ...R({ end_date: '2026-11-01' }) }), /fim/);

// ----- Períodos da grade -------------------------------------------------------------------
const sched = load('lib/schedule-data.ts', { './home-data': { isDemoMode: () => true } });
const { periodRange, shiftPeriod, rangeDays, MAX_RANGE_DAYS } = sched;
const pr = (m, a, c) => { const r = periodRange(m, a, c); return `${r.from}..${r.to}`; };
assert.equal(pr('dia', '2026-12-31'), '2026-12-31..2026-12-31');
assert.equal(shiftPeriod('dia', '2026-12-31', 1).anchor, '2027-01-01');
assert.equal(pr('semana', '2026-12-31'), '2026-12-28..2027-01-03', 'semana começa na segunda e atravessa o ano');
assert.equal(pr('mes', '2026-12-15'), '2026-12-01..2026-12-31');
assert.equal(pr('mes', shiftPeriod('mes', '2026-12-15', 1).anchor), '2027-01-01..2027-01-31');
assert.equal(pr('mes', shiftPeriod('mes', '2027-01-31', 1).anchor), '2027-02-01..2027-02-28', 'fevereiro não pula para março');
assert.equal(pr('periodo', '2026-12-20', { from: '2026-12-20', to: '2027-01-10' }), '2026-12-20..2027-01-10');
const nx = shiftPeriod('periodo', '2026-12-20', 1, { from: '2026-12-20', to: '2027-01-10' });
assert.equal(`${nx.from}..${nx.to}`, '2027-01-11..2027-02-01', 'personalizado anda o mesmo tamanho');
assert.equal(rangeDays('2026-12-30', '2027-01-02').map((d) => d.date).join(','), '2026-12-30,2026-12-31,2027-01-01,2027-01-02');
const huge = periodRange('periodo', '2026-01-01', { from: '2026-01-01', to: '2026-12-31' });
assert.equal(rangeDays(huge.from, huge.to).length, MAX_RANGE_DAYS, 'intervalo grande é limitado');
const inv = periodRange('periodo', '2026-12-10', { from: '2026-12-10', to: '2026-12-01' });
assert.ok(inv.from <= inv.to, 'fim antes do início é corrigido');

// ----- Digitação de datas ------------------------------------------------------------------
const controls = load('components/echo/controls.tsx', {}, true);
const { maskDate, parseDate, typeInSegment, maskTime, parseTime } = controls;
// Digitando devagar, caractere a caractere: "1" não vira data; "13" fica 13.
let t = '';
for (const ch of '13122026') t = maskDate(t + ch, false);
assert.equal(t, '13/12/2026');
assert.equal(parseDate(t).iso, '2026-12-13');
assert.equal(parseDate('1').kind, 'incomplete');
assert.equal(parseDate('13/1').kind, 'incomplete');
// Dia 3 aparece como 03.
assert.equal(maskDate('3/', false), '03/');
assert.equal(maskDate('03/1/', false), '03/01/');
assert.equal(parseDate('3/12/2026').iso, '2026-12-03');
// Colar: ISO, com pontos, 8 dígitos e ano com 2 dígitos.
assert.equal(maskDate('2026-11-13', false), '13/11/2026');
assert.equal(parseDate('13.11.2026').iso, '2026-11-13');
assert.equal(parseDate('13112026').iso, '2026-11-13');
assert.equal(parseDate('13/11/26').iso, '2026-11-13');
// Inválida é avisada, não "corrigida" para outro dia.
assert.equal(parseDate('31/02/2026').kind, 'invalid');
assert.equal(parseDate('').kind, 'empty');
// Sem fuso: o dia digitado é o dia salvo.
assert.equal(parseDate('01/01/2027').iso, '2027-01-01');
// Trocar só o dia de uma data completa: 09/12/2026 → digita 1 e 0 → 10/12/2026, e o cursor vai para o mês.
{
  let r = typeInSegment('09/12/2026', 0, '', '1');
  assert.equal(r.text, '01/12/2026'); assert.equal(r.next, 0, '1 ainda espera o próximo número');
  r = typeInSegment(r.text, 0, r.buf, '0');
  assert.equal(r.text, '10/12/2026'); assert.equal(r.next, 1, 'completa e passa para o mês');
  assert.equal(typeInSegment('09/12/2026', 0, '', '5').text, '05/12/2026', '5 já completa o dia');
  assert.equal(typeInSegment('09/12/2026', 0, '3', '9').text, '09/12/2026', '39 não existe: fica 09');
  const m = typeInSegment('09/12/2026', 1, '', '3'); assert.equal(m.text, '09/03/2026'); assert.equal(m.next, 2);
  assert.equal(typeInSegment('09/12/2026', 2, '', '2').text, '09/12/2', 'ano novo começa a ser digitado');
}
// Sem precisar digitar o ano: usa o ano (e o mês) da data atual do campo.
assert.equal(parseDate('10/12', '2026-12-09').iso, '2026-12-10');
assert.equal(parseDate('10', '2026-12-09').iso, '2026-12-10');
assert.equal(parseDate('10/', '2026-12-09').iso, '2026-12-10');
assert.equal(parseDate('13/1').kind, 'incomplete', 'sem base continua pedindo a data completa');
// Horário digitado (campo do Echo, sem o seletor nativo): 9, 930, 0930 e 09:30.
assert.equal(parseTime('9'), '09:00'); assert.equal(parseTime('930'), '09:30'); assert.equal(parseTime('0930'), '09:30');
assert.equal(parseTime('09:30'), '09:30'); assert.equal(parseTime(''), ''); assert.equal(parseTime('25:00'), null); assert.equal(parseTime('10:75'), null);
assert.equal(maskTime('09'), '09:'); assert.equal(maskTime('9'), '09:'); assert.equal(maskTime('930'), '09:30'); assert.equal(maskTime('1'), '1'); assert.equal(maskTime('0930'), '09:30'); assert.equal(maskTime('09:3'), '09:3');
console.log('operação (rotinas, períodos, datas): ok');
