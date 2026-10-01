// Execute somente contra um servidor local em modo demonstração.
const { chromium, expect: baseExpect } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright/test",
);
const expect = baseExpect.configure({ timeout: 60000 });
(async () => {
  const b = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_EXECUTABLE || undefined,
  });
  const p = await b.newPage({ viewport: { width: 1600, height: 1100 } });
  p.setDefaultTimeout(60000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const reports = [];
  const originalPush = reports.push.bind(reports); reports.push = (...items) => { console.log(...items); return originalPush(...items); };
  p.on("dialog", async d => { console.log("DIALOG:", d.message()); await d.dismiss(); });
  try {
    await p.goto((process.env.ECHO_URL || "http://127.0.0.1:5412") + "/b/fina-fragrancia/mapa", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    await expect(p.getByText("Modo demonstração.", { exact: true })).toBeVisible();
    await p.getByRole("button", { name: "Novo painel", exact: true }).click();
    await p.getByLabel("Nome do painel", { exact: true }).fill("Lançamento estratégico");
    await p.getByRole("button", { name: "Criar painel", exact: true }).click();
    await expect(p.locator(".react-flow__node")).toHaveCount(5);
    await expect(p.locator(".react-flow__edge")).toHaveCount(4);
    reports.push("Modelo estratégico: cinco blocos e quatro conexões");
    await p.getByRole("button", { name: "Adicionar bloco", exact: true }).click();
    await expect(p.locator(".react-flow__node")).toHaveCount(6);
    await p.getByLabel("Título do bloco", { exact: true }).fill("Publicar campanha");
    await p.getByLabel("Responsável", { exact: true }).fill("Mateus");
    await p.getByLabel("Prazo", { exact: true }).fill("2026-12-01");
    await p.getByLabel("Indicador e meta", { exact: true }).fill("300 vendas");
    await p.getByRole("button", { name: "Salvar painel", exact: true }).click();
    await expect(p.getByRole("button", { name: "Salvar painel", exact: true })).toBeDisabled();
    reports.push("Bloco salvo com responsável, prazo e indicador");
    await p.getByRole("button", { name: "Duplicar bloco", exact: true }).click();
    await expect(p.locator(".react-flow__node")).toHaveCount(7);
    await p.getByRole("button", { name: "Desfazer", exact: true }).click();
    await expect(p.locator(".react-flow__node")).toHaveCount(6);
    await p.getByRole("button", { name: "Refazer", exact: true }).click();
    await expect(p.locator(".react-flow__node")).toHaveCount(7);
    await p.getByRole("button", { name: "Desfazer", exact: true }).click();
    reports.push("Duplicar, desfazer e refazer");
    await p.getByText("Conectar blocos", { exact: true }).click();
    await p.getByRole("button", { name: "Bloco de origem", exact: true }).click();
    await p.getByRole("option", { name: "Qual resultado queremos alcançar?", exact: true }).click();
    await p.getByRole("button", { name: "Bloco de destino", exact: true }).click();
    await p.getByRole("option", { name: "Publicar campanha", exact: true }).click();
    await p.getByRole("button", { name: "Criar conexão", exact: true }).click();
    await expect(p.locator(".react-flow__edge")).toHaveCount(5);
    await p.getByRole("button", { name: "Organizar", exact: true }).click();
    reports.push("Conexão pelo formulário e organização do mapa");
    await p.getByText("Trazer do planejamento", { exact: true }).click();
    await p.getByRole("button", { name: "Registro existente", exact: true }).click();
    await p
      .getByRole("option", { name: "Campanha · Lançamento Coleção Outono", exact: true })
      .click();
    await p.getByRole("button", { name: "Adicionar ao mapa", exact: true }).click();
    await expect(p.getByRole("link", { name: "Abrir registro no planejamento ↗" })).toBeVisible();
    await expect(p.locator(".react-flow__node")).toHaveCount(7);
    await p.getByRole("button", { name: "Salvar painel", exact: true }).click();
    await expect(p.getByRole("button", { name: "Salvar painel", exact: true })).toBeDisabled();
    reports.push("Registro existente vinculado ao mapa");
    await p.getByRole("button", { name: "← Todos os painéis", exact: true }).click();
    await expect(p.getByRole("heading", { name: "Da intenção à próxima ação." })).toBeVisible();
    await p.locator(".map-card-open").filter({ hasText: "Lançamento estratégico" }).click();
    await expect(p.locator(".react-flow__node")).toHaveCount(7);
    await expect(p.locator(".map-node").filter({ hasText: "Publicar campanha" })).toContainText(
      "Mateus",
    );
    reports.push("Reabrir preserva o conteúdo salvo");
    await p.getByRole("button", { name: "Visibilidade", exact: true }).click();
    await p.getByRole("option", { name: "Cliente pode visualizar", exact: true }).click();
    await p.getByRole("button", { name: "Salvar painel", exact: true }).click();
    await expect(p.getByRole("button", { name: "Salvar painel", exact: true })).toBeDisabled();
    await p.getByRole("button", { name: "Ampliar área", exact: true }).click();
    await expect(p.locator(".echo-context-nav")).not.toBeVisible();
    await p.getByRole("button", { name: "Enquadrar painel", exact: true }).click();
    await p.screenshot({ path: "/tmp/echo-mapa-desktop.png", fullPage: true });
    await p.getByRole("button", { name: "Recolher área", exact: true }).click();
    await p.setViewportSize({ width: 390, height: 844 });
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await p.screenshot({ path: "/tmp/echo-mapa-mobile.png", fullPage: true });
    reports.push("Compartilhamento e viewport mobile sem overflow");
    await p.setViewportSize({ width: 1600, height: 1100 });
    await p.getByRole("button", { name: "← Todos os painéis", exact: true }).click();
    await p.getByRole("button", { name: "Arquivar", exact: true }).click();
    await expect(p.locator(".map-card-open")).toHaveCount(0);
    await p.getByRole("button", { name: "Arquivados", exact: true }).click();
    await expect(p.locator(".map-card-open")).toHaveCount(1);
    await p.getByRole("button", { name: "Restaurar", exact: true }).click();
    await p.getByRole("button", { name: "Ver painéis ativos", exact: true }).click();
    await expect(p.locator(".map-card-open")).toHaveCount(1);
    reports.push("Arquivar e restaurar sem perda");
    await p.getByRole("link", { name: "Marcas", exact: true }).click();
    await p.getByRole("link").filter({ hasText: "Zelus" }).first().click();
    await p
      .getByRole("navigation", { name: "Áreas do Brand" })
      .getByRole("link", { name: "MAPA", exact: true })
      .click();
    await expect(p.locator(".map-card-open")).toHaveCount(0);
    reports.push("Painéis isolados por marca");
    expect(errors).toEqual([]);
    console.log(JSON.stringify({ reports, errors }, null, 2));
  } catch (e) {
    console.error("FAILURE:", e);
    await p.screenshot({ path: "/tmp/echo-map-failure.png", fullPage: true, timeout: 15000 }).catch(() => undefined);
    console.error("COMPLETED", reports);
    console.error(e);
    process.exitCode = 1;
  } finally {
    await b.close();
  }
})();
