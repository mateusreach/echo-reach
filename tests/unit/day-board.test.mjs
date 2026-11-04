import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Carrega um módulo TS com as dependências trocadas por versões mínimas.
const load = (file, stubs) => {
  const source = readFileSync(new URL(`../../src/lib/${file}`, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const ctx = { exports: {}, require: (m) => stubs[m] ?? {}, Date, Map, Set, Number, String, Array, Object, crypto: globalThis.crypto, structuredClone };
  vm.runInNewContext(js, ctx);
  return ctx.exports;
};
const base = { '@/integrations/supabase/client': { supabase: {} }, './home-data': { isDemoMode: () => true }, './agency-data': { myOrganizationId: async () => null } };
const { dayTasks, rangeTasks, dueLabel, reorderIds, isAdjust } = load('day-board-data.ts', { ...base, './ops-data': { DONE: 'Concluído' } });
const { deliveryDay } = load('leadership-data.ts', { ...base, './commercial-dates': { datesBetween: () => [], DEFAULT_SETTINGS: {} }, './ops-data': { DONE: 'Concluído', demoOps: () => ({ tasks: [] }) }, './leadership-plan': {} });

// Caso do PDF: TikTok da FF sem dia acordado, card do Workspace com prazo 04/11 → entra no dia 04.
assert.equal(deliveryDay({ due: null, cardDue: '2026-11-04' }), '2026-11-04');
assert.equal(deliveryDay({ due: '2026-11-05', cardDue: '2026-11-04' }), '2026-11-05', 'o dia acordado vale mais que o prazo do card');
assert.equal(deliveryDay({ due: null, cardDue: null }), null);

const t = (id, due, extra = {}) => ({ id, title: id, due, status: 'Iniciada', time: null, dayPosition: null, ...extra });
const tasks = [
  t('hoje-16h', '2026-11-04', { time: '16:00' }), t('hoje-9h', '2026-11-04', { time: '09:00' }), t('atrasada', '2026-11-02'),
  t('amanha', '2026-11-05'), t('feita', '2026-11-04', { status: 'Concluído' }), t('ajuste-sem-prazo', null, { status: 'Ajuste' }),
  t('arrumada', '2026-11-04', { dayPosition: 0 }), t('feita-hoje', '2026-11-03', { status: 'Concluído', completedAt: '2026-11-04T14:00:00Z' }),
];
assert.deepEqual(Array.from(dayTasks(tasks, '2026-11-04', true), (x) => x.id), ['arrumada', 'atrasada', 'feita-hoje', 'hoje-9h', 'hoje-16h', 'ajuste-sem-prazo'],
  'hoje: a ordem arrumada vem primeiro, depois prazo (atrasadas antes) e horário; inclui atrasadas, ajustes e o que foi concluído no dia');
assert.deepEqual(Array.from(dayTasks(tasks, '2026-11-05', false), (x) => x.id), ['amanha'], 'outro dia: só o prazo daquele dia');
assert.deepEqual(Array.from(rangeTasks(tasks, '2026-11-02', '2026-11-08', '2026-11-04'), (x) => x.id).sort(), ['ajuste-sem-prazo', 'amanha', 'arrumada', 'atrasada', 'feita-hoje', 'hoje-16h', 'hoje-9h'], 'semana: tudo que vence na semana, sem perder atrasadas e ajustes');
assert.deepEqual(Array.from(rangeTasks(tasks, '2026-11-09', '2026-11-15', '2026-11-04'), (x) => x.id), [], 'semana futura: nada vence nela');
assert.equal(dueLabel('2026-11-04', '2026-11-04'), 'vence hoje');
assert.equal(dueLabel('2026-10-22', '2026-11-04'), 'atrasada · venceu 22/10');
assert.match(dueLabel('2026-11-06', '2026-11-04'), /^vence sex 06\/11$/);
assert.ok(isAdjust({ status: 'Ajuste' }) && !isAdjust({ status: 'Iniciada' }));

assert.deepEqual(Array.from(reorderIds(['a', 'b', 'c'], 'c', 'a'), (x) => `${x.id}${x.position}`), ['c0', 'a1', 'b2'], 'arrastar para cima');
assert.deepEqual(Array.from(reorderIds(['a', 'b', 'c'], 'a', null), (x) => `${x.id}${x.position}`), ['b0', 'c1', 'a2'], 'arrastar para o fim');
assert.deepEqual(Array.from(reorderIds(['a', 'b'], 'x', 'b'), (x) => x.id), ['a', 'x', 'b'], 'item vindo de outra coluna');
console.log('Quadro do dia: dia da entrega pelo prazo do card, tarefas do dia e ordem por arrastar verificados.');
