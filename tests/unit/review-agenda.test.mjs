// Regras puras da agenda de avaliações (src/lib/review-agenda.ts).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../../src/lib/review-agenda.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const ctx = { exports: {}, Date, Math, Map, Set, Number, String, Intl };
vm.runInNewContext(js, ctx);
const L = ctx.exports;

const settings = { organizationId: "o", timezone: "America/Sao_Paulo", weekdays: [1, 2, 3, 4, 5], defaultReviewerId: null };
const windows = L.orderedWindows([
  { key: "manha_inicio", label: "Início da manhã", start: "08:30", end: "10:00", capacity: 2, active: true },
  { key: "manha_fim", label: "Final da manhã", start: "10:30", end: "12:00", capacity: 2, active: true },
  { key: "tarde_inicio", label: "Início da tarde", start: "14:00", end: "15:30", capacity: 1, active: true },
  { key: "tarde_fim", label: "Final da tarde", start: null, end: null, capacity: null, active: true },
]);
const bk = (id, taskId, date, window, position = 0, extra = {}) => ({ id, taskId, brandId: "b", stage: "arte", round: 1, date, window, position, reviewerId: null, note: null, state: "ativo", outcome: null, readyAt: null, createdAt: `2026-12-0${position + 1}T10:00:00Z`, createdBy: null, closedAt: null, cancelReason: null, ...extra });

// Fuso: 09/12/2026 13:30 UTC = 10:30 em São Paulo (quarta).
const now = L.zonedNow("America/Sao_Paulo", new Date("2026-12-09T13:30:00Z"));
assert.deepEqual({ ...now }, { date: "2026-12-09", time: "10:30" });
assert.equal(L.zonedNow("Fuso/Inexistente", new Date("2026-12-09T13:30:00Z")).time, "10:30", "fuso inválido cai no padrão");

// Etapas pelo nome da tarefa (mesma regra do banco).
assert.equal(L.stageOf("Artes"), "arte"); assert.equal(L.stageOf("Vídeos"), "video"); assert.equal(L.stageOf("Roteiros"), "roteiro");
assert.equal(L.stageOf("Briefing"), "briefing"); assert.equal(L.stageOf("Documento de Conteúdo"), "pauta"); assert.equal(L.stageOf("Apresentação", "carrossel"), "arte");
assert.equal(L.stageOf("Controle de Métricas"), "outro");

// Janela encerrada: hoje 10:30 → "Início da manhã" (até 10:00) terminou; "Final da tarde" sem horário só termina no fim do dia.
assert.equal(L.windowEnded("2026-12-09", windows[0], now), true);
assert.equal(L.windowEnded("2026-12-09", windows[1], now), false);
assert.equal(L.windowEnded("2026-12-09", windows[3], now), false);
assert.equal(L.windowEnded("2026-12-08", windows[3], now), true);

// Previsto x pronto (status real) e pendências depois da janela.
const tasks = [{ id: "t1", title: "Artes", status: "Iniciada" }, { id: "t2", title: "Vídeos", status: "Avaliação interna" }, { id: "t3", title: "Roteiros", status: "Avaliação interna" }];
assert.equal(L.bookingCondition(bk("a", "t1", "2026-12-10", "tarde_inicio"), tasks[0], windows, now), "previsto");
assert.equal(L.bookingCondition(bk("b", "t2", "2026-12-10", "tarde_inicio"), tasks[1], windows, now), "pronto");
assert.equal(L.bookingCondition(bk("c", "t1", "2026-12-09", "manha_inicio"), tasks[0], windows, now), "previsao_nao_cumprida");
assert.equal(L.bookingCondition(bk("d", "t2", "2026-12-09", "manha_inicio"), tasks[1], windows, now), "avaliacao_pendente");

// Pronto depois da janela original.
assert.equal(L.readyAfterWindow({ date: "2026-12-09", readyAt: "2026-12-09T13:30:00Z" }, windows[0], "America/Sao_Paulo"), true);
assert.equal(L.readyAfterWindow({ date: "2026-12-09", readyAt: "2026-12-09T12:00:00Z" }, windows[0], "America/Sao_Paulo"), false);

// Ocupação: previstos e prontos contam; cancelados e realizados não.
const list = [bk("a", "t1", "2026-12-10", "tarde_inicio", 0), bk("b", "t2", "2026-12-10", "tarde_inicio", 1), bk("x", "t3", "2026-12-10", "tarde_inicio", 2, { state: "cancelado" })];
const load = L.loadOf(list, "2026-12-10", windows[2]);
assert.equal(load.used, 2); assert.equal(load.full, true); assert.equal(load.over, true, "sobrecarga fica visível");
assert.equal(L.loadOf(list, "2026-12-10", windows[3]).capacity, null, "sem capacidade configurada = sem limite");

// Alternativas quando a janela está cheia (sem remanejar ninguém).
const alts = L.alternativesFor("2026-12-10", "tarde_inicio", settings, windows, list, now);
assert.ok(alts.length > 0 && alts.every((s) => !(s.date === "2026-12-10" && s.window === "tarde_inicio") && !s.load.full));

// Sugestões: a partir da previsão de conclusão, só janelas com vaga, dias úteis, avisando o prazo de entrega.
const sug = L.suggestSlots({ id: "t9", title: "Artes", status: "Iniciada", due: "2026-12-10", orderDue: "2026-12-10" }, settings, windows, list, now, 3);
assert.equal(sug[0].date, "2026-12-10"); assert.equal(sug[0].window, "manha_inicio");
assert.ok(sug.every((s) => !(s.window === "tarde_inicio" && s.date === "2026-12-10")), "pula a janela cheia");
const weekend = L.suggestSlots({ id: "t9", title: "Artes", status: "Iniciada", due: "2026-12-12", orderDue: "2026-12-11" }, settings, windows, [], now, 2);
assert.equal(weekend[0].date, "2026-12-14", "sábado sem avaliação → segunda"); assert.equal(weekend[0].late, true, "passa do prazo de entrega");
const ready = L.suggestSlots({ id: "t2", title: "Vídeos", status: "Avaliação interna", due: "2026-12-20" }, settings, windows, [], now, 1);
assert.equal(ready[0].date, "2026-12-09", "pronto: hoje mesmo"); assert.equal(ready[0].window, "manha_fim", "janelas encerradas ficam de fora");

// Fila: ordem por posição; o próximo pronto pula previstos.
const q = [bk("p1", "t1", "2026-12-09", "manha_fim", 0), bk("p2", "t2", "2026-12-09", "manha_fim", 1), bk("p3", "t3", "2026-12-09", "tarde_inicio", 0)];
assert.deepEqual(L.queueOf(q, "2026-12-09", "manha_fim").map((b) => b.id), ["p1", "p2"]);
assert.equal(L.nextReady(q, tasks, windows, now).id, "p2", "previsto não bloqueia a fila");
assert.equal(L.nextReady(q, tasks, windows, now, "t2").id, "p3");
assert.deepEqual(L.reorder(["a", "b", "c"], "c", "a"), ["c", "a", "b"]);
assert.deepEqual(L.reorder(["a", "b", "c"], "a", null), ["b", "c", "a"]);

// Quem precisa de avaliação.
assert.equal(L.needsReview({ id: "1", title: "Artes", status: "Iniciada" }), true);
assert.equal(L.needsReview({ id: "1", title: "Controle de Métricas", status: "Iniciada" }), false);
assert.equal(L.needsReview({ id: "1", title: "Artes", status: "Avaliação externa" }), false);
assert.equal(L.needsReview({ id: "1", title: "Agendamento", status: "Parada", requiresReview: true }), true);
assert.equal(L.suggestBooking({ id: "1", title: "Artes", status: "Parada", due: "2026-12-30" }, "2026-12-09"), false, "sem aviso para material parado e distante");
assert.equal(L.suggestBooking({ id: "1", title: "Artes", status: "Parada", due: "2026-12-11" }, "2026-12-09"), false, "parado não gera aviso");
assert.equal(L.suggestBooking({ id: "1", title: "Artes", status: "Iniciada" }, "2026-12-09"), true);


// Sequência: briefing → arte → vídeo, cada um numa janela depois da anterior.
{
  const now = { date: "2026-12-09", time: "09:00" };
  const seq = L.planSequence([
    { id: "v", title: "Vídeos · Feed", status: "Iniciada" },
    { id: "b", title: "Briefing · Feed", status: "Iniciada" },
    { id: "a", title: "Artes · Feed", status: "Parada", due: "2026-12-10" },
  ], L.DEFAULT_SETTINGS, L.defaultWindows(), [], now);
  assert.equal(JSON.stringify(seq.map((p) => p.taskId)), JSON.stringify(["b", "a", "v"]));
  assert.equal(JSON.stringify([seq[0].date, seq[0].window]), JSON.stringify(["2026-12-09", "manha_inicio"]));
  assert.equal(JSON.stringify([seq[1].date, seq[1].window]), JSON.stringify(["2026-12-10", "manha_inicio"]), "arte respeita a própria previsão");
  assert.equal(JSON.stringify([seq[2].date, seq[2].window]), JSON.stringify(["2026-12-10", "manha_fim"]), "vídeo vem depois da arte");
}
// Modo compatível: dia + janela guardados num horário de referência e lidos de volta.
for (const k of L.WINDOW_KEYS) {
  const at = L.encodeSlot("2026-12-10", k);
  assert.equal(JSON.stringify(L.decodeSlot(at)), JSON.stringify({ date: "2026-12-10", window: k }));
}
assert.equal(JSON.stringify(L.decodeSlot("2026-12-10T17:40:00-03:00")), JSON.stringify({ date: "2026-12-10", window: "tarde_fim" }), "horário exato antigo vira janela");
console.log("review-agenda: ok");
