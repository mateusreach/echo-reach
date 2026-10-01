const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const store = new Map();
let failKey = null;
global.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => {
    if (key === failKey) throw new Error("Quota excedida");
    store.set(key, value);
  },
  removeItem: (key) => store.delete(key),
};
function load(file, resolve = require) {
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(resolve, module, module.exports);
  return module.exports;
}
const model = load("src/lib/visual-plan-model.ts");
const data = load("src/lib/visual-plan-data.ts", (id) => {
  if (id === "./visual-plan-model") return model;
  if (id === "./home-data") return { isDemoMode: () => true };
  return {};
});
(async () => {
  const key = "echo.visual-plan.v1.brand";
  const row = { brand_id: "brand", kind: "plano", document: model.finaExample(), version: 1, published_at: null };
  store.set(key, JSON.stringify(row));
  failKey = "echo.plan-events.brand";
  await assert.rejects(data.saveVisualPlan(row, "Equipe"), /Quota/);
  assert.equal(JSON.parse(store.get(key)).version, 1, "falha do histórico não deixa versão parcial");
  failKey = null;
  const saved = await data.saveVisualPlan(row, "Equipe");
  assert.equal(saved.version, 2);
  failKey = "echo.visual-plan.v1.published.brand";
  await assert.rejects(data.publishVisualPlan(saved), /Quota/);
  assert.equal(JSON.parse(store.get(key)).published_at, null);
  failKey = null;
  const published = await data.publishVisualPlan(saved);
  assert.equal(JSON.parse(store.get(key)).published_at, published.published_at);
  assert.equal(JSON.parse(store.get(key)).version, 2);
  await assert.rejects(data.publishVisualPlan(row), /outra aba/);
  console.log("Persistência local: recuperação de quota, versão e publicação. OK");
})().catch((error) => { console.error(error); process.exitCode = 1; });
