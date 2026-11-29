const { createBdd } = require('playwright-bdd');
const { expect } = require('@playwright/test');
const { test } = require('../support/fixtures');
const { When, Then } = createBdd(test);
const { irPara } = require('../support/ui');

/* a célula do nome da categoria na tabela da tela Ano */
const nomeNoAno = (page, nome) => page.locator('table.ano tr[data-cat] td:nth-child(2)').filter({ hasText: new RegExp(`^\\s*${nome}\\s*$`) });

Then('o nome da categoria {string} na tela Ano parece tocável', async ({ page }, nome) => {
  await irPara(page, 'ano');
  const cursor = await nomeNoAno(page, nome).evaluate(el => getComputedStyle(el).cursor);
  expect(cursor, 'o nome da categoria tem que mostrar a mãozinha (cursor de clique)').toBe('pointer');
});
When('toco no nome da categoria {string} na tela Ano', async ({ page }, nome) => {
  await irPara(page, 'ano');
  await nomeNoAno(page, nome).click();
  await expect(page.locator('#cf')).toBeVisible();
});
Then('a janela da categoria mostra nome, dia e os botões Mesclar, Virar lançamento e Excluir', async ({ page }) => {
  await expect(page.locator('#cfn')).toBeVisible();
  await expect(page.locator('#cfd')).toBeVisible();
  for (const b of ['[data-cmerge]', '[data-cturn]', '[data-cdel]']) await expect(page.locator('#cf ' + b), `botão ${b}`).toBeVisible();
});
/* a exclusão de categoria usa a pergunta do próprio navegador (confirm): aqui respondemos */
When('excluo a categoria aberta e confirmo', async ({ page, mem }) => {
  page.once('dialog', async d => { mem.pergunta = d.message(); await d.accept(); });
  await page.click('#cf [data-cdel]');
  await expect.poll(() => mem.pergunta, { message: 'o app deveria pedir confirmação antes de excluir' }).toBeTruthy();
  await expect(page.locator('#dlg3')).not.toBeVisible();
});
When('desisto de excluir a categoria aberta', async ({ page, mem }) => {
  page.once('dialog', async d => { mem.pergunta = d.message(); await d.dismiss(); });
  await page.click('#cf [data-cdel]');
  await expect.poll(() => mem.pergunta, { message: 'o app deveria pedir confirmação antes de excluir' }).toBeTruthy();
});
When('mudo o nome da categoria aberta para {string}', async ({ page }, novo) => {
  await page.fill('#cfn', novo);
  await page.locator('#cf').getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('#dlg3')).not.toBeVisible();
});
Then('a categoria {string} aparece na tela Ano', async ({ page }, nome) => { await irPara(page, 'ano'); await expect(nomeNoAno(page, nome)).toHaveCount(1); });
Then('a categoria {string} não aparece na tela Ano', async ({ page }, nome) => { await irPara(page, 'ano'); await expect(nomeNoAno(page, nome)).toHaveCount(0); });
Then('na tela Ano a categoria {string} aparece esmaecida e a categoria {string} não', async ({ page }, zerada, comValor) => {
  await irPara(page, 'ano');
  const cor = nome => nomeNoAno(page, nome).evaluate(el => getComputedStyle(el).color);
  const [a, b] = [await cor(zerada), await cor(comValor)];
  expect(a, `"${zerada}" (sem valor no ano) tem que ter cor diferente de "${comValor}" (com valor)`).not.toBe(b);
});
