import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/lib/leadership-plan.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const ctx = { exports: {}, Date, Map, Number, String, Array };
vm.runInNewContext(js, ctx);
const { mondayOf, weekDays, planWeek, monthOfOrder } = ctx.exports;

// Semana do feriado de Finados: segunda 02/11 sem expediente; 3, 4, 5 e 6 para trabalhar.
assert.equal(mondayOf('2026-11-04'), '2026-11-02');
const days = weekDays('2026-11-02', new Map([['2026-11-02', 'Finados']]));
assert.deepEqual(Array.from(days, (d) => `${d.date}${d.off ? ' (' + d.label + ')' : ''}`), ['2026-11-02 (Finados)', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06']);

const tasks = [
  { id: 'feed-gamo', owner: 'Gui', due: '2026-11-05' },          // no prazo: quinta
  { id: 'atrasada', owner: 'Gui', due: '2026-10-30' },           // atrasada: primeiro dia útil (terça)
  { id: 'prazo-feriado', owner: 'João', due: '2026-11-02' },     // prazo no feriado: vai para o 1º dia útil
  { id: 'proxima', owner: 'João', due: '2026-11-12' },           // prazo depois da semana: último dia (sexta)
  { id: 'a1', owner: 'Ana', due: '2026-11-04' }, { id: 'a2', owner: 'Ana', due: '2026-11-04' }, { id: 'a3', owner: 'Ana', due: '2026-11-04' },
];
const by = (plan) => Object.fromEntries(Array.from(plan, (p) => [p.taskId, `${p.date} ${p.reason}`]));
const plan = by(planWeek(tasks, days, 2));
assert.equal(plan['feed-gamo'], '2026-11-05 no-prazo');
assert.equal(plan['atrasada'], '2026-11-03 atrasada');
assert.equal(plan['prazo-feriado'], '2026-11-03 atrasada', 'prazo caiu no feriado (antes do 1º dia útil)');
assert.equal(plan['proxima'], '2026-11-06 no-prazo');
// Ana: capacidade 2 por dia → a terceira do dia 04 antecipa para o dia 03.
assert.deepEqual([plan.a1, plan.a2, plan.a3], ['2026-11-04 no-prazo', '2026-11-04 no-prazo', '2026-11-03 antecipada']);
// Sem espaço antes do prazo: vai para depois, marcada.
const full = by(planWeek([{ id: 'x1', owner: 'Ana', due: '2026-11-03' }, { id: 'x2', owner: 'Ana', due: '2026-11-03' }], days, 1));
assert.equal(full.x2, '2026-11-04 depois-do-prazo');
// Semana toda sem expediente: nada a distribuir.
assert.equal(planWeek(tasks, weekDays('2026-11-02', new Map(Array.from(days, (d) => [d.date, 'Recesso']))), 4).length, 0);

// Mês da entrega pelo título usado no Workspace.
assert.equal(monthOfOrder('[01/11 - 15/11]', null, 2026), '2026-11-01');
assert.equal(monthOfOrder('Stories [01/12 - 31/12]', null, 2026), '2026-12-01');
assert.equal(monthOfOrder('Campanha', '2026-10-20', 2026), '2026-10-01');
assert.equal(monthOfOrder('Campanha', null, 2026), null);
console.log('Liderança: semana do feriado, distribuição por prazo e capacidade, mês da entrega verificados.');

// Cronograma de entregas: fim do período no título e dia sugerido na semana do feriado.
const { periodEndOf, suggestDeliveryDay } = ctx.exports;
assert.equal(periodEndOf('[01/11 - 15/11]', 2026), '2026-11-15');
assert.equal(periodEndOf('Fina · TikTok · 04/11 a 11/11', 2026), '2026-11-11');
assert.equal(periodEndOf('Relatório mensal', 2026), null);
assert.equal(suggestDeliveryDay('2026-11-05', days), '2026-11-05', 'no prazo');
assert.equal(suggestDeliveryDay('2026-11-08', days), '2026-11-06', 'fim de semana → sexta');
assert.equal(suggestDeliveryDay('2026-11-02', days), '2026-11-03', 'vence no feriado → 1º dia útil');
assert.equal(suggestDeliveryDay('2026-11-15', days), null, 'fica para a semana do prazo');
assert.equal(suggestDeliveryDay(null, days), null);
console.log('Cronograma: período do título e dia sugerido verificados.');
