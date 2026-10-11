import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function load(file, deps) {
  const source = readFileSync(new URL(`../../src/lib/${file}`, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const context = { exports: {}, require: () => deps, console, structuredClone, Date };
  vm.runInNewContext(js, context);
  return context.exports;
}
const writes = [];
let rpcError = null;
const ops = load('ops-data.ts', {
  supabase: { rpc: async (name, args) => { writes.push({ name, args }); return { data: 'Concluído', error: rpcError }; } },
  isDemoMode: () => false,
  updateTask: async (id, patch) => writes.push({ id, patch }),
});
await ops.setTaskStatus('task-1', 'Concluído', { from: 'Avaliação externa' });
assert.equal(writes.length, 1);
assert.equal(writes[0].patch.status, 'Concluído', 'A equipe consegue concluir uma tarefa que estava presa em avaliação externa');
assert.ok(writes[0].patch.completed_at);
assert.equal(writes[0].name, undefined, 'Concluir produção não registra uma aprovação do cliente');
writes.length = 0;
const review = { decision: 'aprovado', phrases: [], comment: '', checklist: [] };
assert.equal(await ops.submitInternalReview({ id: 'task-1' }, review), 'Concluído');
assert.equal(writes.length, 1, 'A avaliação é gravada em uma única transação');
assert.equal(writes[0].name, 'echo_decide_internal_review');
assert.equal(writes[0].args.p_task, 'task-1');
rpcError = new Error('A tarefa já saiu da avaliação interna');
await assert.rejects(() => ops.submitInternalReview({ id: 'task-1' }, review), /já saiu/);
const client = load('client-ops-data.ts', {
  supabase: {}, isExternalReview: (title) => title === 'Avaliação Externa',
  localDate: (s) => new Date(`${s}T12:00:00Z`),
  addDays: (d, days) => new Date(d.getTime() + days * 86400000),
  toISO: (d) => d.toISOString().slice(0, 10),
});
const rows = client.previewTemplate({ tasks: [
  { title: 'Vídeos', days_before: 1 },
  { title: 'Avaliação Interna 1' },
  { title: 'Avaliação Interna Final' },
  { title: 'Avaliação Externa' },
  { title: 'Artes', days_before: 3 },
]}, [{ task_title: 'Vídeos', owner_name: 'João', days_before: 2 }], '2026-10-20', true);
assert.deepEqual(Array.from(rows, (r) => r.title), ['Vídeos', 'Artes']);
assert.equal(rows[0].owner, 'João');
assert.equal(rows[0].due, '2026-10-18');
assert.equal(rows[1].due, '2026-10-17');
console.log('Fluxo do cliente: conclusão manual, avaliação atômica, remoção de etapas redundantes e responsáveis verificados.');
