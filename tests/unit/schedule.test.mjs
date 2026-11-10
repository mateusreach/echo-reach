import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/lib/schedule-data.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const stubs = { '@/integrations/supabase/client': { supabase: {} }, './home-data': { isDemoMode: () => true } };
const ctx = { exports: {}, require: (m) => stubs[m] ?? {}, Date, Map, Set, Number, String, Array, Object, Math, RegExp, crypto: globalThis.crypto, structuredClone };
vm.runInNewContext(js, ctx);
const { monthDays, effectiveStatus, repeatPattern, toCSV, shiftMonth } = ctx.exports;

// Novembro/2026: 30 dias, começa num domingo.
const nov = monthDays('2026-11-01');
assert.equal(nov.length, 30);
assert.equal(nov[0].weekday, 0);
assert.equal(nov[2].date, '2026-11-03');
assert.equal(shiftMonth('2026-11-01', 1), '2026-12-01');
assert.equal(shiftMonth('2026-01-01', -1), '2025-12-01');

// A demanda em avaliação manda na cor; "agendado" é final.
assert.equal(effectiveStatus({ status: 'em_branco' }, 'Avaliação interna'), 'pendente_interna');
assert.equal(effectiveStatus({ status: 'em_branco' }, 'Avaliação externa'), 'pendente_externa');
assert.equal(effectiveStatus({ status: 'agendado' }, 'Avaliação externa'), 'agendado');
assert.equal(effectiveStatus({ status: 'a_definir' }, 'Iniciada'), 'a_definir');

// Repetir padrão: 2ª terça de nov (10/11) → 2ª terça de dez (08/12); 5ª segunda de nov (30/11) não existe em dez (descartada).
const rep = repeatPattern([
  { brandId: 'b', line: '', day: '2026-11-10', kind: 'reels', collab: [], time: null },
  { brandId: 'b', line: '', day: '2026-11-30', kind: 'estatico', collab: [], time: null },
], '2026-12-01');
assert.deepEqual(Array.from(rep, (r) => `${r.day} ${r.kind}`), ['2026-12-08 reels']);

// Planilha: uma coluna por dia, vários conteúdos no mesmo dia somados, situação entre parênteses.
const csv = toCSV('2026-11-01', [{ label: 'FF', brandId: 'b', line: '' }], [
  { id: '1', brandId: 'b', line: '', day: '2026-11-03', kind: 'estatico', status: 'agendado', collab: [], taskId: null, note: null, time: null, position: 0 },
  { id: '2', brandId: 'b', line: '', day: '2026-11-03', kind: 'reels', status: 'em_branco', collab: [], taskId: null, note: null, time: null, position: 1 },
]);
const [head, row] = csv.split('\n');
assert.equal(head.split(';').length, 31);
assert.ok(head.includes('03/11 ter'));
assert.equal(row.split(';')[3], 'ESTÁTICO (Agendado) + REELS');
console.log('Agendamentos: dias do mês, cor pela demanda, repetição do padrão e planilha verificados.');

const { orderBrands, moveBefore } = ctx.exports;
const brands = [{ id: 'a', name: 'Zelus' }, { id: 'b', name: 'Brito' }, { id: 'c', name: 'Emporium' }];
assert.deepEqual(Array.from(orderBrands(brands, {}), (x) => x.name), ['Brito', 'Emporium', 'Zelus'], 'sem ordem salva: alfabética');
assert.deepEqual(Array.from(orderBrands(brands, { a: 0 }), (x) => x.name), ['Zelus', 'Brito', 'Emporium'], 'ordem salva primeiro, o resto alfabético');
assert.deepEqual(Array.from(moveBefore(['a', 'b', 'c'], 'c', 'a')), ['c', 'a', 'b']);
assert.deepEqual(Array.from(moveBefore(['a', 'b', 'c'], 'a', null)), ['b', 'c', 'a']);
console.log('Agendamentos: ordem dos clientes verificada.');
