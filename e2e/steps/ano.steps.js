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
/* a exclusão pergunta na janela do nosso sistema (#dlg4), não na do navegador */
async function responder(page, mem, aceitar) {
  const dlg = page.locator('#dlg4');
  await expect(dlg, 'o app deveria pedir confirmação antes de excluir').toBeVisible();
  mem.pergunta = await dlg.innerText();
  await dlg.locator(aceitar ? '[data-ch="sim"]' : '[data-ch=""]').click();
  await expect(dlg).not.toBeVisible();
}
When('excluo a categoria aberta e confirmo', async ({ page, mem }) => {
  await page.click('#cf [data-cdel]');
  await responder(page, mem, true);
  await expect(page.locator('#dlg3')).not.toBeVisible();
});
When('desisto de excluir a categoria aberta', async ({ page, mem }) => {
  await page.click('#cf [data-cdel]');
  await responder(page, mem, false);
});
When('mudo o nome da categoria aberta para {string}', async ({ page }, novo) => {
  await page.fill('#cfn', novo);
  await page.locator('#cf').getByRole('button', { name: 'Salvar' }).click();
  await expect(page.locator('#dlg3')).not.toBeVisible();
});
Then('a categoria {string} aparece na tela Ano', async ({ page }, nome) => { await irPara(page, 'ano'); await expect(nomeNoAno(page, nome)).toHaveCount(1); });
Then('a categoria {string} não aparece na tela Ano', async ({ page }, nome) => { await irPara(page, 'ano'); await expect(nomeNoAno(page, nome)).toHaveCount(0); });
/* rolagem da tela Ano: guardamos onde a pessoa estava (página inteira) e conferimos depois de a tela ser refeita */
const rolagem = page => page.evaluate(() => ({ pagina: Math.round(window.scrollY), grade: Math.round(document.querySelector('#app .grid').scrollTop) }));
When('rolo a tela Ano até o fim', async ({ page, mem }) => {
  await page.setViewportSize({ width: 1280, height: 420 });   // janela baixa: a tabela do Ano passa a ter rolagem própria, como no computador do dono
  await irPara(page, 'ano');
  await page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); const g = document.querySelector('#app .grid'); g.scrollTop = g.scrollHeight; });
  mem.rolagem = await rolagem(page);
  expect(mem.rolagem.pagina + mem.rolagem.grade, 'a tela precisa ter rolagem para o teste valer').toBeGreaterThan(50);
});
Then('a tela Ano continua rolada onde eu estava', async ({ page, mem }) => {
  const depois = await rolagem(page);
  expect(depois.pagina, 'a página não pode voltar ao topo').toBeGreaterThan(mem.rolagem.pagina - 120);
  expect(depois.grade, 'a tabela não pode voltar ao topo').toBeGreaterThan(mem.rolagem.grade - 120);
});
Then('na tela Ano a categoria {string} aparece esmaecida e a categoria {string} não', async ({ page }, zerada, comValor) => {
  await irPara(page, 'ano');
  const cor = nome => nomeNoAno(page, nome).evaluate(el => getComputedStyle(el).color);
  const [a, b] = [await cor(zerada), await cor(comValor)];
  expect(a, `"${zerada}" (sem valor no ano) tem que ter cor diferente de "${comValor}" (com valor)`).not.toBe(b);
});
When('passo o mouse no nome da categoria {string} na tela Ano', async ({ page }, nome) => {
  await irPara(page, 'ano');
  await nomeNoAno(page, nome).hover();
  await page.waitForTimeout(300);          // dá tempo de um balão aparecer, se existisse
});
Then('não aparece nenhum balão de histórico', async ({ page }) => {
  await expect(page.locator('#tip')).toBeHidden();
});
When('toco no nome da categoria {string} na tela Mês', async ({ page }, nome) => {
  await irPara(page, 'mês');
  await page.locator('table.mes td.catlink').filter({ hasText: nome }).first().click();
  await expect(page.locator('#cf')).toBeVisible();
});
