import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
const src = readFileSync(new URL("../../src/lib/ops-data.ts", import.meta.url), "utf8");
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const sandbox = {
  exports: {},
  require: () => ({
    addDays: (d, n) => new Date(d.getTime() + n * 86400000),
    toISO: (d) => d.toISOString().slice(0, 10),
  }),
  console,
};
vm.runInNewContext(js, sandbox);
const { goalOccurrence, weeklyProgress, goalApplies } = sandbox.exports;
const goal = {
  id: "1",
  title: "Planejamento",
  metric: "checklist",
  weekStart: "2026-09-28",
  recurring: true,
  checklist: [
    { id: "a", title: "Roteiro" },
    { id: "b", title: "Peças" },
  ],
  occurrences: {
    "2026-09-28": {
      metric: "checklist",
      items: [
        { id: "a", title: "Roteiro" },
        { id: "b", title: "Peças" },
      ],
      completed: { a: { at: "2026-10-01", by: "1" } },
    },
  },
};
assert.equal(weeklyProgress(goal, "2026-09-28", []).percent, 50);
assert.equal(weeklyProgress(goal, "2026-10-05", []).done, 0, "Semana seguinte independente");
goal.checklist.push({ id: "c", title: "Publicação" });
assert.equal(
  weeklyProgress(goal, "2026-09-28", []).target,
  2,
  "Histórico preserva etapas originais",
);
assert.equal(weeklyProgress(goal, "2026-10-05", []).target, 3);
goal.occurrences["2026-09-28"].completed.b = {};
assert.equal(weeklyProgress(goal, "2026-09-28", []).reached, true);
delete goal.occurrences["2026-09-28"].completed.a;
assert.equal(weeklyProgress(goal, "2026-09-28", []).reached, false, "Desmarcar reabre");
assert.equal(
  weeklyProgress({ ...goal, occurrences: {}, checklist: [] }, "2026-09-28", []).reached,
  false,
);
assert.equal(
  goalOccurrence({ ...goal, metric: "manual", occurrences: {} }, "2026-09-28").items[0].id,
  "done",
);
assert.equal(goalApplies(goal, "2026-09-21"), false);
assert.equal(goalOccurrence({ ...goal, metric: "tarefas", occurrences: {} }, "2026-09-28"), null);
const auto = { ...goal, metric: "tarefas", occurrences: {}, scope: "geral", target: 2 };
const tasks = [
  { title: "Peça", brand: { id: "b" }, status: "Concluído", completedAt: "2026-10-01" },
  { title: "Roteiro", brand: { id: "b" }, status: "Iniciada", completedAt: null },
];
assert.equal(
  weeklyProgress(auto, "2026-09-28", tasks).done,
  1,
  "Automática conta apenas tarefas concluídas",
);
console.log("10 verificações de metas: progresso, recorrência, histórico, reabertura e vazio. OK");
