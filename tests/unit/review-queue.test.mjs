import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/lib/review-queue.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const ctx = { exports: {}, Date, Math, Map, Number, String };
vm.runInNewContext(js, ctx);
const { slotCapacity, nextFreeSlot, planDistribution, buildSlots } = ctx.exports;

const iso = (s) => new Date(s).toISOString();
const now = new Date('2026-10-16T08:00:00-03:00'); // sexta, 8h
const slots = [
  { id: 's1', user_id: 'mateus', starts_at: iso('2026-10-19T09:00:00-03:00'), ends_at: iso('2026-10-19T10:00:00-03:00') }, // seg, 1h → 2 peças
  { id: 's2', user_id: 'gui', starts_at: iso('2026-10-19T14:00:00-03:00'), ends_at: iso('2026-10-19T18:00:00-03:00') },    // seg tarde → 8
  { id: 's3', user_id: 'mateus', starts_at: iso('2026-10-15T09:00:00-03:00'), ends_at: iso('2026-10-15T12:00:00-03:00') }, // já passou
];
assert.equal(slotCapacity(slots[0]), 2);
assert.equal(slotCapacity(slots[1]), 8);

// Próximo horário com espaço: ignora o que passou; lota após 2 peças.
assert.equal(nextFreeSlot('mateus', slots, [], now).id, 's1');
assert.equal(nextFreeSlot('mateus', slots, [{ id: 'a', reviewOwnerId: 'mateus', reviewAt: slots[0].starts_at }, { id: 'b', reviewOwnerId: 'mateus', reviewAt: slots[0].starts_at }], now), null);

// Distribuição: na ordem da fila, horário mais cedo primeiro; ao lotar, passa para o outro.
const queue = [{ id: 't1' }, { id: 't2', reviewOwnerId: 'gui' }, { id: 't3' }, { id: 't4' }, { id: 't5' }];
const plan = planDistribution(queue, ['mateus', 'gui', 'sem-horario'], slots, now);
assert.deepEqual(Array.from(plan, (p) => `${p.taskId}→${p.reviewerId}`), ['t1→mateus', 't2→gui', 't3→mateus', 't4→gui', 't5→gui'], 'agenda quem já tinha avaliador, respeita a capacidade');
assert.equal(planDistribution([{ id: 'y', reviewOwnerId: 'gui', reviewAt: slots[1].starts_at }], ['gui'], slots, now).length, 0, 'já agendada fica como está');
assert.equal(planDistribution([{ id: 'x' }], ['ninguem'], slots, now).length, 0, 'sem horário livre não atribui');

// Criar horários: Seg e Qua de manhã por 2 semanas, a partir de sexta 16/10.
const made = buildSlots({ weekdays: [1, 3], from: '09:00', to: '12:00', weeks: 2, existing: [], now });
assert.deepEqual(Array.from(made, (s) => s.day), ['2026-10-19', '2026-10-21', '2026-10-26', '2026-10-28']);
assert.equal(new Date(made[0].starts_at).getTime(), new Date('2026-10-19T09:00:00-03:00').getTime());
// Não duplica o que já existe e ignora o que já passou.
const again = buildSlots({ weekdays: [1, 5], from: '09:00', to: '12:00', weeks: 1, existing: [{ starts_at: made[0].starts_at, ends_at: made[0].ends_at }], now: new Date('2026-10-16T13:00:00-03:00') });
assert.deepEqual(Array.from(again, (s) => s.day), [], 'sexta já passou e a segunda já existia');
assert.equal(buildSlots({ weekdays: [1], from: '12:00', to: '09:00', weeks: 1, existing: [], now }).length, 0, 'fim antes do início');
console.log('Fila de avaliação: capacidade, próximo horário livre, distribuição e criação de horários verificados.');
