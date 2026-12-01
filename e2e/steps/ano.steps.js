const { createBdd } = require('playwright-bdd');
const { expect } = require('@playwright/test');
const { test } = require('../support/fixtures');
const { When, Then } = createBdd(test);
const { AnoPage } = require('../support/pages/AnoPage');
const { MesPage } = require('../support/pages/MesPage');
const { JanelaCategoria } = require('../support/pages/JanelaCategoria');

/* as ações de tela moram em e2e/support/pages (Page Objects); aqui ficam só os passos e as conferências */

Then('o nome da categoria {string} na tela Ano parece tocável', async ({ page }, nome) => {
  const ano = new AnoPage(page); await ano.abrir();
  const cursor = await ano.nome(nome).evaluate(el => getComputedStyle(el).cursor);
  expect(cursor, 'o nome da categoria tem que mostrar a mãozinha (cursor de clique)').toBe('pointer');
});
When('toco no nome da categoria {string} na tela Ano', async ({ page }, nome) => { await new AnoPage(page).abrirCategoria(nome); });
When('toco no nome da categoria {string} na tela Mês', async ({ page }, nome) => { await new MesPage(page).abrirCategoria(nome); });
Then('a janela da categoria mostra nome, dia e os botões Mesclar, Virar lançamento e Excluir', async ({ page }) => {
  const j = new JanelaCategoria(page);
  await expect(j.nome).toBeVisible();
  await expect(j.dia).toBeVisible();
  for (const b of ['[data-cmerge]', '[data-cturn]', '[data-cdel]']) await expect(page.locator('#cf ' + b), `botão ${b}`).toBeVisible();
});
When('excluo a categoria aberta e confirmo', async ({ page, mem }) => { mem.pergunta = await new JanelaCategoria(page).excluir(true); });
When('desisto de excluir a categoria aberta', async ({ page, mem }) => { mem.pergunta = await new JanelaCategoria(page).excluir(false); });
When('mudo o nome da categoria aberta para {string}', async ({ page }, novo) => { await new JanelaCategoria(page).mudarNome(novo); });
Then('a categoria {string} aparece na tela Ano', async ({ page }, nome) => { const ano = new AnoPage(page); await ano.abrir(); await expect(ano.nome(nome)).toHaveCount(1); });
Then('a categoria {string} não aparece na tela Ano', async ({ page }, nome) => { const ano = new AnoPage(page); await ano.abrir(); await expect(ano.nome(nome)).toHaveCount(0); });

/* rolagem da tela Ano: guardamos onde a pessoa estava (página inteira e tabela) e conferimos depois de a tela ser refeita */
When('rolo a tela Ano até o fim', async ({ page, mem }) => {
  await page.setViewportSize({ width: 1280, height: 420 });   // janela baixa: a tabela do Ano passa a ter rolagem própria, como no computador do dono
  const ano = new AnoPage(page); await ano.abrir(); await ano.rolarAteOFim();
  mem.rolagem = await ano.rolagem();
  expect(mem.rolagem.pagina + mem.rolagem.grade, 'a tela precisa ter rolagem para o teste valer').toBeGreaterThan(50);
});
Then('a tela Ano continua rolada onde eu estava', async ({ page, mem }) => {
  const depois = await new AnoPage(page).rolagem();
  expect(depois.pagina, 'a página não pode voltar ao topo').toBeGreaterThan(mem.rolagem.pagina - 120);
  expect(depois.grade, 'a tabela não pode voltar ao topo').toBeGreaterThan(mem.rolagem.grade - 120);
});
Then('na tela Ano a categoria {string} aparece esmaecida e a categoria {string} não', async ({ page }, zerada, comValor) => {
  const ano = new AnoPage(page); await ano.abrir();
  const cor = nome => ano.nome(nome).evaluate(el => getComputedStyle(el).color);
  const [a, b] = [await cor(zerada), await cor(comValor)];
  expect(a, `"${zerada}" (sem valor no ano) tem que ter cor diferente de "${comValor}" (com valor)`).not.toBe(b);
});
When('passo o mouse no nome da categoria {string} na tela Ano', async ({ page }, nome) => { await new AnoPage(page).passarMouseNoNome(nome); });
Then('não aparece nenhum balão de histórico', async ({ page }) => { await expect(page.locator('#tip')).toBeHidden(); });
