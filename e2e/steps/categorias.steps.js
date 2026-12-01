const { createBdd } = require('playwright-bdd');
const { expect } = require('@playwright/test');
const { test } = require('../support/fixtures');
const { Given, When, Then } = createBdd(test);
const { irPara } = require('../support/ui');
const { CategoriasPage } = require('../support/pages/CategoriasPage');

/* as ações de tela moram em e2e/support/pages (Page Objects); aqui ficam só os passos e as conferências */
async function criarCategoria(page, tipo, nome, dia, { icone, cor } = {}) {
  const cat = new CategoriasPage(page);
  await cat.comecarCriar(tipo);
  await cat.janela.preencherNome(nome);
  if (dia) await cat.janela.preencherDia(dia);
  if (icone || cor) await cat.janela.escolherIcone(icone);
  if (cor) await cat.janela.escolherCor(cor);
  await cat.janela.criar();
}
const linha = (page, nome) => new CategoriasPage(page).linha(nome);

Given('que criei a categoria de despesa {string} com o dia {int}', async ({ page }, nome, dia) => { await criarCategoria(page, 'pagar', nome, dia); });
Given('que criei a categoria de despesa {string}', async ({ page }, nome) => { await criarCategoria(page, 'pagar', nome); });
Given('que criei a categoria de receita {string}', async ({ page }, nome) => { await criarCategoria(page, 'receber', nome); });
When('crio a categoria de despesa {string} com o dia {int}', async ({ page }, nome, dia) => { await criarCategoria(page, 'pagar', nome, dia); });
When('crio a categoria de despesa {string} com o dia {int} e o ícone {string}', async ({ page }, nome, dia, ico) => { await criarCategoria(page, 'pagar', nome, dia, { icone: ico }); });
When('mudo o dia da categoria {string} para {int}', async ({ page }, nome, dia) => {
  const cat = new CategoriasPage(page); await cat.abrirCategoria(nome); await cat.janela.mudarDia(dia);
});
When('mudo o nome da categoria {string} para {string}', async ({ page }, nome, novo) => {
  const cat = new CategoriasPage(page); await cat.abrirCategoria(nome); await cat.janela.mudarNome(novo);
});
/* a exclusão de categoria pergunta na janela do NOSSO sistema (#dlg4), nunca na do navegador: aqui lemos a pergunta e respondemos */
async function excluir(page, mem, nome, aceitar) {
  const cat = new CategoriasPage(page); await cat.abrirCategoria(nome);
  mem.pergunta = await cat.janela.excluir(aceitar);
}
When('excluo a categoria {string} e confirmo', async ({ page, mem }, nome) => { await excluir(page, mem, nome, true); });
When('excluo a categoria {string} e desisto na confirmação', async ({ page, mem }, nome) => { await excluir(page, mem, nome, false); });
Then('o app perguntou se eu queria mesmo excluir {string}', async ({ mem }, nome) => { expect(mem.pergunta).toContain(`Excluir “${nome}”`); });
Then('a categoria {string} aparece na lista de categorias com o dia {int}', async ({ page }, nome, dia) => {
  await irPara(page, 'categorias'); await expect(linha(page, nome)).toHaveCount(1); await expect(linha(page, nome).locator('.cd')).toHaveText(String(dia));
});
Then('a categoria {string} continua na lista de categorias', async ({ page }, nome) => { await irPara(page, 'categorias'); await expect(linha(page, nome)).toHaveCount(1); });
Then('a categoria {string} aparece só uma vez na lista de categorias', async ({ page }, nome) => { await irPara(page, 'categorias'); await expect(linha(page, nome)).toHaveCount(1); });
Then('a categoria {string} aparece na lista com o ícone {string}', async ({ page }, nome, ico) => { await irPara(page, 'categorias'); await expect(linha(page, nome).locator('.cico')).toContainText(ico); });
Then('a categoria {string} não está mais na lista de categorias', async ({ page }, nome) => { await irPara(page, 'categorias'); await expect(page.locator('#cl')).toBeVisible(); await expect(linha(page, nome)).toHaveCount(0); });
Then('a categoria {string} tem o dia {int}', async ({ page }, nome, dia) => { await irPara(page, 'categorias'); await expect(linha(page, nome).locator('.cd')).toHaveText(String(dia)); });

Then('a lista de categorias não tem uma linha só chamada {string}', async ({ page }, nome) => {
  await irPara(page, 'categorias'); await expect(page.locator('#cl .cn').first()).toBeVisible();
  await expect(page.locator('#cl .cn').filter({ hasText: new RegExp('^' + nome + '$') })).toHaveCount(0);
});
Then('no mês de {string} a categoria {string} também mostra o dia {int} na tela do mês', async ({ page }, mes, nome, dia) => {
  await irPara(page, 'mês');
  await page.locator('.chips .chip', { hasText: new RegExp('^' + mes + '$') }).click();
  const linhaDoMes = page.locator('tr[data-cat]').filter({ has: page.locator('td:nth-child(2)', { hasText: nome }) });
  await expect(linhaDoMes).toHaveCount(1);
  await expect(linhaDoMes.locator('td.dia .dd')).toHaveText(String(dia));     // mudou no lugar: vale também para o mês antigo
});

When('crio a categoria de despesa {string} com o ícone {string} e a cor {string}', async ({ page }, nome, ico, cor) => {
  await criarCategoria(page, 'pagar', nome, null, { icone: ico, cor });
});
Then('a categoria {string} aparece na lista com a cor {string}', async ({ page }, nome, cor) => {
  await irPara(page, 'categorias');
  const fundo = await linha(page, nome).locator('.cico').evaluate(e => getComputedStyle(e).backgroundColor);
  const [r, g, b] = [1, 3, 5].map(i => parseInt(cor.slice(i, i + 2), 16));
  expect(fundo).toBe(`rgb(${r}, ${g}, ${b})`);
});
Then('os títulos da lista de categorias estão alinhados com os dados das linhas', async ({ page }) => {
  await irPara(page, 'categorias');
  const x = async (loc) => { const b = await loc.boundingBox(); return { esq: b.x, dir: b.x + b.width }; };
  const hd = page.locator('#cl .cr.hd');
  // "Academia" tem texto em "Onde aparece"; "Mercado" (categoria básica) NÃO tem: nas duas as colunas têm que ficar sob o mesmo título
  for (const nome of ['Academia', 'Mercado']) {
    const lin = linha(page, nome); await expect(lin).toHaveCount(1);
    const dados = lin.locator(':scope > span');
    expect(Math.abs((await x(hd.locator('.c1'))).esq - (await x(lin.locator('.cn'))).esq), `título Nome × nome (${nome})`).toBeLessThanOrEqual(2);
    const [hdDia, dia] = [await x(hd.locator('.c2')), await x(lin.locator('.cd'))];
    expect(Math.abs((hdDia.esq + hdDia.dir) / 2 - (dia.esq + dia.dir) / 2), `título Dia × dia (${nome})`).toBeLessThanOrEqual(2);
    for (const i of [3, 4, 5]) {
      expect(Math.abs((await x(hd.locator('.c' + i))).esq - (await x(dados.nth(i))).esq), `título da coluna ${i} × dado (${nome})`).toBeLessThanOrEqual(2);
    }
  }
});

When('viro a categoria {string} em lançamento da categoria {string}', async ({ page }, origem, destino) => {
  const cat = new CategoriasPage(page); await cat.abrirCategoria(origem); await cat.janela.virarLancamentoDe(destino);
});

When('abro a janela da categoria {string}', async ({ page }, nome) => { await new CategoriasPage(page).abrirCategoria(nome); });
Then('os botões Mesclar, Virar lançamento e Excluir estão à vista sem precisar rolar a janela', async ({ page }) => {
  const area = await page.locator('#cf .db').boundingBox();
  for (const seletor of ['[data-cmerge]', '[data-cturn]', '[data-cdel]']) {
    const b = await page.locator('#cf ' + seletor).boundingBox();
    expect(b, `botão ${seletor} precisa existir`).not.toBeNull();
    expect(b.y, `${seletor} começa dentro da área visível`).toBeGreaterThanOrEqual(area.y - 1);
    expect(b.y + b.height, `${seletor} termina dentro da área visível (sem rolar)`).toBeLessThanOrEqual(area.y + area.height + 1);
  }
});
