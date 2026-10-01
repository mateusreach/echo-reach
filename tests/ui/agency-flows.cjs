// Execute contra uma instância em modo demonstração. Ver docs/verificacao-2026-10-01/ajustes-pdf.md.
const { chromium, expect: baseExpect } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright/test",
);
const fs = require("fs");
const expect = baseExpect.configure({ timeout: 60000 });
(async () => {
  const b = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_EXECUTABLE || undefined,
  });
  const report = [];
  const errors = [];
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
    p.setDefaultTimeout(30000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(process.env.ECHO_URL || "http://127.0.0.1:5412", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    await expect(p.locator(".home-person")).toBeVisible();
    await expect(p.locator(".echo-dock")).toBeVisible();
    expect(await p.locator(".home-person").evaluate((el) => getComputedStyle(el).fontStyle)).toBe(
      "normal",
    );
    report.push("Home: dock visível e nome sem itálico");
    let goal = p.locator(".goal-progress-card").filter({ hasText: "Concluir Stories da Isabela" });
    await goal.getByLabel("Finalizar roteiro", { exact: true }).check();
    await expect(goal).toContainText("1/2");
    await goal.getByLabel("Finalizar peças", { exact: true }).check();
    await expect(goal).toContainText("Concluída nesta semana");
    await goal.getByLabel("Finalizar roteiro", { exact: true }).uncheck();
    await expect(goal).toContainText("1/2");
    report.push("Checklist Home: 0/2 → 1/2 → 2/2 → 1/2");
    await p.locator(".echo-dock").getByRole("link", { name: "Workspace", exact: true }).click();
    await p
      .getByRole("navigation", { name: "Workspace", exact: true })
      .getByRole("link", { name: "Metas", exact: true })
      .click();
    await expect(p.getByRole("button", { name: "Nova meta", exact: true })).toBeVisible();
    goal = p.locator(".goal-progress-card").filter({ hasText: "Revisar planejamento da semana" });
    await goal.getByRole("button", { name: "Marcar como concluída", exact: true }).click();
    await expect(goal).toContainText("Concluída nesta semana");
    await goal.getByRole("button", { name: "Reabrir meta" }).click();
    await expect(goal).toContainText("0/1");
    report.push("Metas: concluir/reabrir e navegação lateral");
    await p.screenshot({ path: "/tmp/echo-goals-desktop.png", fullPage: true });
    await p.getByRole("button", { name: "Nova meta", exact: true }).click();
    await p.getByLabel("Meta", { exact: true }).fill("Meta de teste UI");
    await p.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect(
      p.locator(".goal-progress-card").filter({ hasText: "Meta de teste UI" }),
    ).toBeVisible();
    report.push("Criar meta pelo formulário");
    await p.locator(".echo-dock").getByRole("link", { name: "Brand", exact: true }).click();
    await p.getByRole("link").filter({ hasText: "Fina Fragrância" }).first().click();
    await expect(p.getByRole("heading", { name: "Dê vida à marca." })).toBeVisible();
    await p
      .getByRole("link", { name: /Pilares e categorias/ })
      .last()
      .click();
    await expect(
      p.getByRole("heading", { name: "Pilares e categorias", exact: true }),
    ).toBeVisible();
    const cat = p.locator(".cat-open").first();
    const catTitle = await cat.locator("b").innerText();
    await cat.click();
    await expect(p).toHaveURL(/categoria=/);
    await expect(p.getByRole("heading", { name: "Banco de ideias", exact: true })).toBeVisible();
    report.push("Brand direto, pilares e categoria filtrada: " + catTitle);
    await p.screenshot({ path: "/tmp/echo-brand-desktop.png", fullPage: true });
    await p.locator(".echo-dock").getByRole("link", { name: "Configurações", exact: true }).click();
    await p
      .getByRole("navigation", { name: "Configurações", exact: true })
      .getByRole("link", { name: "Equipe e acessos" })
      .click();
    await expect(p.getByRole("button", { name: /Convidar por e-mail/ }).first()).toBeVisible();
    report.push("Central única: equipe e convite acessíveis");
    await p.setViewportSize({ width: 390, height: 844 });
    await expect(p.locator(".echo-dock")).toBeVisible();
    await p.getByRole("button", { name: /Seções de Configurações/ }).click();
    await expect(p.getByRole("navigation", { name: "Configurações", exact: true })).toBeVisible();
    await p
      .getByRole("navigation", { name: "Configurações", exact: true })
      .getByRole("link", { name: "Clientes e marcas" })
      .click();
    await expect(p.locator(".echo-context-links")).not.toBeVisible();
    const overflow = await p.evaluate(() => ({
      width: innerWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.width + 1);
    await p.screenshot({ path: "/tmp/echo-settings-mobile.png", fullPage: true });
    report.push("Mobile: dock, expansão da lateral e sem overflow horizontal");
    expect(errors).toEqual([]);
    console.log(JSON.stringify({ report, errors }, null, 2));
    fs.writeFileSync("/tmp/echo-flows-result.json", JSON.stringify({ report, errors }, null, 2));
  } catch (e) {
    console.log("FAILED", e.message);
    console.log("COMPLETED", JSON.stringify(report));
    fs.writeFileSync(
      "/tmp/echo-flows-result.json",
      JSON.stringify({ report, errors, failure: e.message }, null, 2),
    );
    throw e;
  } finally {
    await b.close();
  }
})().catch(() => process.exit(1));
