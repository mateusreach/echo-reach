import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../../src/lib/review-queue.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const ctx = { exports: {}, Date, Math, Map, Set, Number, String };
vm.runInNewContext(js, ctx);
const { slotTimes, slotCapacity, slotLoad, nextFreeTime, freeTimes, planDistribution, buildSlots } = ctx.exports;

const iso = (s) => new Date(s).toISOString();
const hhmm = (s) => new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const now = new Date('2026-10-16T08:00:00-03:00'); // sexta, 8h
const slots = [
  { id: 's1', user_id: 'mateus', starts_at: iso('2026-10-19T09:00:00-03:00'), ends_at: iso('2026-10-19T12:00:00-03:00'), minutes_per_review: 45 }, // seg manhã, 45 min
  { id: 's2', user_id: 'gui', starts_at: iso('2026-10-19T14:00:00-03:00'), ends_at: iso('2026-10-19T15:00:00-03:00'), minutes_per_review: 30 },    // seg 14–15, 30 min
  { id: 's3', user_id: 'mateus', starts_at: iso('2026-10-15T09:00:00-03:00'), ends_at: iso('2026-10-15T12:00:00-03:00') },                           // já passou
];

// Horários exatos: 9h–12h com 45 min → 4 avaliações; sem tempo definido usa 30 min.
assert.deepEqual(Array.from(slotTimes(slots[0]), hhmm), ['09:00', '09:45', '10:30', '11:15']);
assert.equal(slotCapacity(slots[0]), 4);
assert.equal(slotCapacity(slots[1]), 2);
assert.equal(slotCapacity(slots[2]), 6, 'padrão de 30 min');

// Próximo horário livre: ignora o que passou e o que já está ocupado.
assert.equal(hhmm(nextFreeTime('mateus', slots, [], now).at), '09:00');
const taken = [{ id: 'a', reviewOwnerId: 'mateus', reviewAt: slotTimes(slots[0])[0] }];
assert.equal(hhmm(nextFreeTime('mateus', slots, taken, now).at), '09:45');
assert.equal(slotLoad(slots, taken).get('s1'), 1);
assert.equal(freeTimes('mateus', slots, taken, now).length, 3);

// Distribuição: horário mais cedo primeiro; cada peça num horário diferente; respeita a capacidade.
const queue = [{ id: 't1' }, { id: 't2', reviewOwnerId: 'gui' }, { id: 't3' }, { id: 't4' }, { id: 't5' }, { id: 't6' }, { id: 't7' }, { id: 't8' }];
const plan = planDistribution(queue, ['mateus', 'gui', 'sem-horario'], slots, now);
assert.deepEqual(Array.from(plan, (p) => `${p.taskId}→${p.reviewerId} ${hhmm(p.at)}`), [
  't1→mateus 09:00', 't2→gui 14:00', 't3→mateus 09:45', 't4→mateus 10:30', 't5→mateus 11:15', 't6→gui 14:30',
], 'mateus lota em 4, gui em 2; t7 e t8 ficam sem horário');
assert.equal(new Set(Array.from(plan, (p) => p.at)).size, plan.length, 'nunca dois no mesmo horário');
assert.equal(planDistribution([{ id: 'y', reviewOwnerId: 'gui', reviewAt: slotTimes(slots[1])[0] }], ['gui'], slots, now).length, 0, 'já agendada fica como está');

// Criar períodos: Seg e Qua de manhã por 2 semanas, a partir de sexta 16/10.
const made = buildSlots({ weekdays: [1, 3], from: '09:00', to: '12:00', weeks: 2, existing: [], now });
assert.deepEqual(Array.from(made, (s) => s.day), ['2026-10-19', '2026-10-21', '2026-10-26', '2026-10-28']);
const again = buildSlots({ weekdays: [1, 5], from: '09:00', to: '12:00', weeks: 1, existing: [{ starts_at: made[0].starts_at, ends_at: made[0].ends_at }], now: new Date('2026-10-16T13:00:00-03:00') });
assert.equal(again.length, 0, 'sexta já passou e a segunda já existia');
console.log('Fila de avaliação: horários exatos por tempo de avaliação, ocupação, distribuição e criação verificados.');
