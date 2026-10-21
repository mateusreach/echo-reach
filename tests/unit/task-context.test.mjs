import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

// Só a função de contexto (sem dependências de banco).
const src = readFileSync(new URL('../../src/lib/ops-data.ts', import.meta.url), 'utf8');
const fn = src.slice(src.indexOf('const ddmm'), src.indexOf('}\n', src.indexOf('export function taskContext')) + 2);
const js = ts.transpileModule(fn, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText.replace('export ', '');
const taskContext = new Function(`${js}; return taskContext;`)();

assert.equal(taskContext({ frontName: 'Feed', orderTitle: '[01/11 - 15/11]' }), 'Feed · 01/11 - 15/11');
assert.equal(taskContext({ frontName: 'Stories', orderTitle: 'Stories [01/11 - 30/11]' }), 'Stories 01/11 - 30/11', 'não repete a frente');
assert.equal(taskContext({ frontName: 'Feed', orderTitle: null }), 'Feed');
assert.equal(taskContext({ frontName: null, orderTitle: 'Campanha Natal', orderPeriod: { start: '2026-11-01', end: '2026-11-10' } }), 'Campanha Natal · 01/11 - 10/11');
assert.equal(taskContext({ frontName: null, orderTitle: null }), null);
console.log('Contexto da tarefa (frente · entrega · período) verificado.');
