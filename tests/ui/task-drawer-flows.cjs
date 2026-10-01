// Run only against a demonstration instance; never edits production data.
const { chromium, expect: baseExpect } = require(process.env.PLAYWRIGHT_MODULE || 'playwright/test');
const expect = baseExpect.configure({ timeout: 60000 });
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_EXECUTABLE });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.ECHO_URL || 'http://127.0.0.1:5412', { waitUntil: 'domcontentloaded', timeout: 120000 });
    // The shared drawer starts empty, then receives data asynchronously.
    const tasks = page.locator('.now-panel').filter({ has: page.getByRole('heading', { name: 'Minhas para hoje', exact: true }) }).locator('button.now-row');
    await expect(tasks.first()).toBeVisible();
    for (let index = 0; index < 2; index++) {
      await tasks.nth(index).click();
      const drawer = page.getByRole('dialog');
      await expect(drawer.getByLabel('Nome da etapa', { exact: true })).toBeVisible();
      await drawer.getByLabel('Nome da etapa', { exact: true }).fill(`Verificação tarefa ${index}`);
      await drawer.getByRole('button', { name: 'Salvar', exact: true }).click();
      await expect(drawer).toHaveCount(0);
      await tasks.nth(index).click();
      await expect(page.getByRole('dialog').getByLabel('Nome da etapa', { exact: true })).toHaveValue(`Verificação tarefa ${index}`);
      await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).last().click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }
    await page.getByRole('link', { name: 'Abrir minha agenda', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Agenda de/ })).toBeVisible();
    await page.getByRole('tab', { name: 'Lista', exact: true }).click();
    await page.locator('.ops-row[role="button"]').first().click();
    await expect(page.getByRole('dialog').getByLabel('Nome da etapa', { exact: true })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto((process.env.ECHO_URL || 'http://127.0.0.1:5412') + '/workspace/demandas', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await expect(page.getByText('Esta página não carregou', { exact: true })).toHaveCount(0);
    await expect(page.locator('.echo-dock')).toBeVisible();
    await page.getByRole('tab', { name: 'Tarefas / etapas', exact: true }).click();
    await page.locator('.dm-row[data-row]').first().click();
    await expect(page.getByRole('dialog').getByLabel('Nome da etapa', { exact: true })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar', exact: true }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.goto((process.env.ECHO_URL || 'http://127.0.0.1:5412') + '/workspace/controle', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await expect(page.getByRole('heading', { name: 'Cobertura de conteúdo', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
    console.log('PASS: Home abrir/editar/salvar/reabrir/trocar tarefa; agenda e demandas abrir tarefa; controle; sem erros JavaScript.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
