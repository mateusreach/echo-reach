import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/lib/ical.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const ctx = { exports: {}, Intl, Date, Math, Number, String, Set, Object, Infinity, JSON };
vm.runInNewContext(js, ctx);
const { parseICS, routineDates, buildICS } = ctx.exports;

const ics = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'UID:a', 'SUMMARY:Dentista', 'DTSTART:20261015T130000Z', 'DTEND:20261015T140000Z', 'LOCATION:Centro\\, sala 2', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:b', 'SUMMARY:Feriado', 'DTSTART;VALUE=DATE:20261012', 'DTEND;VALUE=DATE:20261013', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:c', 'SUMMARY:Academia', 'DTSTART;TZID=America/Sao_Paulo:20261005T070000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE;TZID=America/Sao_Paulo:20261014T070000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:c', 'RECURRENCE-ID;TZID=America/Sao_Paulo:20261019T070000', 'SUMMARY:Academia (mudou)', 'DTSTART;TZID=America/Sao_Paulo:20261019T080000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:d', 'SUMMARY:Cancelado', 'STATUS:CANCELLED', 'DTSTART:20261016T120000Z', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:e', 'SUMMARY:Linha muito longa que', ' continua aqui', 'DTSTART:20261017T120000Z', 'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const ev = parseICS(ics, '2026-10-10', '2026-10-21');
const titles = ev.map((e) => `${e.date} ${e.time ?? 'dia todo'} ${e.title}`);
assert.ok(titles.includes('2026-10-15 10:00 Dentista'), 'UTC convertido para Brasília');
assert.equal(ev.find((e) => e.title === 'Dentista').location, 'Centro, sala 2');
assert.ok(titles.includes('2026-10-12 dia todo Feriado'));
assert.ok(titles.includes('2026-10-12 07:00 Academia'), 'repetição semanal (segunda)');
assert.ok(!titles.some((t) => t.startsWith('2026-10-14') && t.includes('Academia')), 'EXDATE remove a quarta 14');
assert.ok(titles.includes('2026-10-19 08:00 Academia (mudou)') && !titles.includes('2026-10-19 07:00 Academia'), 'ocorrência alterada substitui a original');
assert.ok(titles.includes('2026-10-21 07:00 Academia'));
assert.ok(!titles.some((t) => t.includes('Cancelado')));
assert.ok(titles.includes('2026-10-17 09:00 Linha muito longa quecontinua aqui'), 'linhas dobradas');

// Rotinas: semanal, quinzenal (a partir da semana de início) e mensal (último dia em mês curto).
assert.deepEqual(Array.from(routineDates({ frequency: 'semanal', weekday: 1, month_day: null, start_date: '2026-10-01' }, '2026-10-01', '2026-10-31')), ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26']);
assert.deepEqual(Array.from(routineDates({ frequency: 'quinzenal', weekday: 1, month_day: null, start_date: '2026-10-05' }, '2026-10-01', '2026-11-30')), ['2026-10-05', '2026-10-19', '2026-11-02', '2026-11-16', '2026-11-30']);
assert.deepEqual(Array.from(routineDates({ frequency: 'quinzenal', weekday: 1, month_day: null, start_date: '2026-10-05' }, '2026-10-12', '2026-10-25')), ['2026-10-19'], 'quinzena não depende do início da janela');
assert.deepEqual(Array.from(routineDates({ frequency: 'mensal', weekday: null, month_day: 31, start_date: '2026-01-01' }, '2026-10-01', '2026-12-31')), ['2026-10-31', '2026-11-30', '2026-12-31']);

// Geração: lida de volta pelo próprio leitor.
const out = buildICS('Echo · Gui', [{ uid: 't1', title: 'Artes, Feed; Fina', date: '2026-10-20' }, { uid: 'r1', title: 'Pauta', date: '2026-10-19', time: '09:00', durationMin: 30 }], new Date('2026-10-14T12:00:00Z'));
assert.ok(out.includes('X-WR-CALNAME:Echo · Gui'));
const back = parseICS(out, '2026-10-01', '2026-10-31');
assert.deepEqual(Array.from(back, (e) => `${e.date} ${e.time ?? "-"} ${e.endTime ?? "-"} ${e.title}`), ['2026-10-19 09:00 09:30 Pauta', '2026-10-20 - - Artes, Feed; Fina']);

// Rotinas sem a atualização do banco: a regra completa vem do marcador no fim da descrição.
{
  const { expandRoutineRow, occFromEvent, routineOccurrences } = ctx.exports;
  const raw = { id: 'x', title: 'Controle', frequency: 'semanal', weekday: 1, month_day: null, start_date: '2026-12-07', start_time: null, duration_min: null, people: [], active: true,
    description: 'Gaby Mota\nGamô\n\n[[echo-rotina:{"frequency":"dias_uteis","weekday":null,"weekdays":[],"end_date":null,"kind":"tarefa","completion":"equipe","owner_id":null,"brand_ids":[],"off_days":"pular","parent_id":null}]]' };
  const r = expandRoutineRow(raw);
  assert.equal(r.frequency, 'dias_uteis'); assert.equal(r.kind, 'tarefa'); assert.equal(r.description, 'Gaby Mota\nGamô');
  assert.equal(routineOccurrences(r, '2026-12-07', '2026-12-13').length, 5, 'dias úteis: seg a sex');
  assert.equal(expandRoutineRow({ description: 'sem marcador' }).description, 'sem marcador');
  const o = occFromEvent({ title: 'x', event_date: '2026-12-08', status: 'adiada', description: '{"moved_to":"2026-12-09","done_by":[]}' });
  assert.equal(o.routine_id, 'x'); assert.equal(o.moved_to, '2026-12-09'); assert.equal(o.status, 'adiada');
}
console.log('iCal: leitura do Google, repetições, exceções, rotinas e geração verificadas.');
