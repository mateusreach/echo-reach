// Execute contra uma instância em modo demonstração. Ver docs/verificacao-2026-10-01/ajustes-pdf.md.
const { chromium, expect: baseExpect } = require(
  process.env.PLAYWRIGHT_MODULE || "playwright/test",
);
const fs = require("fs");
const expect = baseExpect.configure({ timeout: 60000 });
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_EXECUTABLE || undefined,
  });
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(60000);
  try {
    await p.goto((process.env.ECHO_URL || "http://127.0.0.1:5412") + "/brand", {
      waitUntil: "domcontentloaded",
      timeout: 120000,
    });
    await p.getByRole("link").filter({ hasText: "Fina Fragrância" }).first().click();
    await expect(p.getByRole("heading", { name: "Dê vida à marca." })).toBeVisible();
    const campaign = p.locator('a[href*="/campanha/"]').first();
    await expect(campaign).toBeVisible();
    await campaign.click();
    await expect(p).toHaveURL(/\/b\/.*\/campanha\//);
    await expect(p.getByRole("navigation", { name: "Áreas do Brand" })).toBeVisible();
    await expect(p.getByRole("tab", { name: /Materiais no Like/ })).toBeDisabled();
    const brandPath = new URL(p.url()).pathname;
    await p.goto(
      (process.env.ECHO_URL || "http://127.0.0.1:5412") + brandPath.replace("/b/", "/e360/"),
      { waitUntil: "domcontentloaded", timeout: 120000 },
    );
    const nav = p.getByRole("navigation", { name: "Áreas do cliente" });
    await expect(nav).toBeVisible();
    await nav.getByRole("link", { name: "Visão geral", exact: true }).click();
    await expect(p.getByRole("heading", { name: "Visão geral", exact: true })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Visão geral", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    for (const label of [
      "Campanhas",
      "Solicitações",
      "Entregas",
      "Estratégias",
      "Tarefas",
      "Reuniões",
      "Notas",
      "Revisões mensais",
      "Canais",
    ]) {
      await nav.getByRole("link", { name: label, exact: true }).click();
      await expect(p.getByRole("heading", { name: label, exact: true }).first()).toBeVisible();
    }
    await p.screenshot({ path: "/tmp/echo-360-desktop.png", fullPage: true });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.getByRole("button", { name: "Seções de Áreas do cliente" }).click();
    await nav.getByRole("link", { name: "Visão geral", exact: true }).click();
    await expect(nav).not.toBeVisible();
    expect(await p.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
    await p.screenshot({ path: "/tmp/echo-360-mobile.png", fullPage: true });
    expect(errors).toEqual([]);
    console.log(
      "OK: campanhas preservam Brand/360, Like bloqueado, dez seções acessíveis, menu mobile sem overflow.",
    );
  } catch (e) {
    await p.screenshot({ path: "/tmp/echo-final-ui-failure.png", fullPage: true });
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
