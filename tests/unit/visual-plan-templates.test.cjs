const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");
function load(file, resolve = require) {
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", source)(resolve, module, module.exports);
  return module.exports;
}
const model = load("src/lib/visual-plan-model.ts");
const templates = load("src/lib/visual-plan-templates.ts", () => model);
const document = model.finaExample();
document.sections[0].notes = "nota privada";
document.sections[0].description = "contexto privado";
document.sections[0].legacyId = "seção do cliente";
document.sections[0].blocks[0].link = { kind: "objetivo", id: "objetivo privado" };
const copy = templates.instantiateTemplate(document, true);
assert.equal(model.documentProgress(copy).filled, 0);
assert.ok(copy.sections.every((section) => !section.notes && !section.legacyId));
assert.equal(copy.sections[0].description, "");
assert.ok(copy.sections.flatMap((section) => section.blocks).every((block) => !block.link && !block.files.length));
assert.notEqual(copy.sections[0].id, document.sections[0].id);
assert.equal(document.sections[0].notes, "nota privada");
const legacy = templates.visualFromTemplate({ name: "Modelo anterior", stages: [{ key: "alicerce", sections: [{ title: "Posicionamento", fields: [{ label: "Descrição", value: "" }] }] }] });
assert.equal(legacy.sections[0].blocks[0].title, "Descrição");
assert.equal(legacy.sections[0].stage, "alicerce");
for (const type of ["360", "impulse", "comunicacao", "publicitario"]) {
  const starter = templates.starterTemplate(type);
  assert.doesNotThrow(() => model.cleanDocument(starter));
  assert.equal(model.documentProgress(starter).filled, 0);
}
assert.equal(templates.templateStages(copy).length, copy.sections.length);
console.log("Modelos: legado, quatro bases, IDs independentes e estrutura sem dados de cliente. OK");
