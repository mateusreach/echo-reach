import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import ts from "typescript";
const require = createRequire(import.meta.url);
function load(file, imports) {
  const source = readFileSync(new URL(`../../src/lib/${file}.ts`, import.meta.url), "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const sandbox = { exports: {}, require: imports, crypto: webcrypto, structuredClone, console };
  vm.runInNewContext(js, sandbox);
  return sandbox.exports;
}
const model = load("brand-map-model", (name) => (name === "zod" ? require("zod") : {}));
for (const t of model.MAP_TEMPLATES) {
  const doc = model.mapTemplate(t.value);
  const clean = model.cleanMap(doc);
  assert.equal(clean.nodes.length, doc.nodes.length);
  assert.equal(new Set(doc.nodes.map(n => `${n.position.x}:${n.position.y}`)).size, doc.nodes.length, "modelos não sobrepõem blocos");
  assert.equal(new Set(clean.nodes.map((n) => n.id)).size, clean.nodes.length);
  const organized = model.organizeMap(doc.nodes);
  assert.equal(
    new Set(organized.map((n) => `${n.position.x}:${n.position.y}`)).size,
    organized.length,
  );
}
const graph = model.mapTemplate("estrategia");
graph.nodes[0].selected = true;
graph.nodes[0].measured = { width: 242, height: 120 };
assert.equal(model.cleanMap(graph).nodes[0].selected, undefined, "não persiste seleção do editor");
assert.throws(() => model.cleanMap({ ...graph, nodes: [...graph.nodes, graph.nodes[0]] }));
assert.throws(() =>
  model.cleanMap({
    ...graph,
    edges: [{ id: "bad", source: graph.nodes[0].id, target: "missing" }],
  }),
);
assert.throws(() =>
  model.cleanMap({
    ...graph,
    nodes: [{ ...graph.nodes[0], data: { ...graph.nodes[0].data, title: "" } }],
  }),
);
assert.ok(model.mapChecks(graph.nodes, graph.edges).some((s) => s.includes("responsável")));
const api = load("brand-map-data", (name) =>
  name === "./brand-map-model"
    ? model
    : name === "./home-data"
      ? { isDemoMode: () => true }
      : { supabase: {} },
);
const a = await api.createBrandMap("marca-a", "Campanha", "campanha");
assert.equal((await api.listBrandMaps("marca-b")).length, 0, "marcas isoladas");
const changed = { ...a, title: "Campanha revisada" };
const saved = await api.saveBrandMap(changed);
assert.equal(saved.version, 2);
await assert.rejects(() => api.saveBrandMap(a), /outra pessoa/, "detecta edição concorrente");
assert.equal((await api.listBrandMaps("marca-a"))[0].title, "Campanha revisada");
const copy = await api.createBrandMap("marca-a", "Cópia", "livre", saved.document);
copy.document.nodes[0].data.title = "Alteração isolada";
assert.notEqual(
  (await api.listBrandMaps("marca-a"))[0].document.nodes[0].data.title,
  "Alteração isolada",
  "não modifica o armazenamento por referência",
);
console.log("MAPA: modelos, layout, validação, revisão, persistência, isolamento e conflito. OK");
