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

// ----- Tipos, divisões e dia-alvo das entregas ------------------------------------------------
{
  const { inferKind, splitMonth, deliveryTarget, deliveryName, matchOrder, workdayOnOrBefore } = ctx.exports;
  assert.equal(inferKind('Planejamento estratégico'), 'planejamento');
  assert.equal(inferKind('Qualquer', 'strategy'), 'planejamento');
  assert.equal(inferKind('Stories 24/11 - 01/12'), 'stories');
  assert.equal(inferKind('[28/11 - 31/12] Feed'), 'feed');
  assert.equal(inferKind('Reels da semana'), 'video');
  assert.equal(inferKind('Relatório mensal'), 'relatorio');
  assert.equal(inferKind('Cartão de fim de ano'), 'outro');

  // Feed em quinzenas e stories em semanas (dezembro tem 31 dias).
  assert.deepEqual(Array.from(splitMonth('2026-12-01', 2), (p) => `${p.start}..${p.end} ${p.label}`), ['2026-12-01..2026-12-15 1ª quinzena', '2026-12-16..2026-12-31 2ª quinzena']);
  assert.deepEqual(Array.from(splitMonth('2027-02-01', 4), (p) => p.end), ['2027-02-07', '2027-02-15', '2027-02-23', '2027-02-28']);
  assert.equal(splitMonth('2026-12-01', 1)[0].end, '2026-12-31');

  // Fim de semana e dia sem expediente puxam para o último dia útil antes.
  assert.equal(workdayOnOrBefore('2026-11-29'), '2026-11-27');               // domingo → sexta
  assert.equal(workdayOnOrBefore('2026-11-20', new Set(['2026-11-20'])), '2026-11-19');

  // Conteúdo é entregue ANTES do período (3 dias de aprovação): stories 24/11 → sexta 20/11, não o fim do período.
  assert.equal(deliveryTarget({ kind: 'stories', month: '2026-11-01', periodStart: '2026-11-24', leadDays: 3 }), '2026-11-20');
  assert.equal(deliveryTarget({ kind: 'feed', month: '2026-12-01', periodStart: '2026-12-01' }), '2026-11-27');
  // Planejamento de dezembro: até 25/11 (quarta) do mês anterior; dia 29 (domingo) → sexta 27.
  assert.equal(deliveryTarget({ kind: 'planejamento', month: '2026-12-01', planDay: 25 }), '2026-11-25');
  assert.equal(deliveryTarget({ kind: 'planejamento', month: '2026-12-01', planDay: 29 }), '2026-11-27');
  assert.equal(deliveryTarget({ kind: 'planejamento', month: '2027-03-01', planDay: 31 }), '2027-02-26', 'fevereiro não tem 31: último dia útil');
  assert.equal(deliveryTarget({ kind: 'relatorio', month: '2026-12-01' }), null);

  assert.equal(deliveryName('feed', '2026-12-01', '1ª quinzena'), 'Feed · 1ª quinzena');
  assert.equal(deliveryName('stories', '2026-12-01', 'Mês todo'), 'Stories');

  // Liga a parte montada pela liderança ao card do Workspace com mais dias em comum.
  const orders = [
    { id: 'feed-a', brandId: 'b', kind: 'feed', month: '2026-12-01', periodStart: '2026-12-01', periodEnd: '2026-12-15' },
    { id: 'feed-b', brandId: 'b', kind: 'feed', month: '2026-12-01', periodStart: '2026-12-14', periodEnd: '2026-12-31' },
    { id: 'stories', brandId: 'b', kind: 'stories', month: '2026-12-01', periodStart: '2026-12-01', periodEnd: '2026-12-31' },
    { id: 'outro-cliente', brandId: 'x', kind: 'feed', month: '2026-12-01', periodStart: '2026-12-01', periodEnd: '2026-12-31' },
  ];
  assert.equal(matchOrder({ brandId: 'b', kind: 'feed', month: '2026-12-01', periodStart: '2026-12-16', periodEnd: '2026-12-31' }, orders)?.id, 'feed-b');
  assert.equal(matchOrder({ brandId: 'b', kind: 'feed', month: '2026-12-01', periodStart: '2026-12-01', periodEnd: '2026-12-15' }, orders)?.id, 'feed-a');
  assert.equal(matchOrder({ brandId: 'b', kind: 'planejamento', month: '2026-12-01', periodStart: null, periodEnd: null }, orders), null);
}
console.log('leadership-plan: tipos e divisões ok');
