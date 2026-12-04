/* Feedback (#97): passos da janela e do painel "Feedback recebido" em Ajustes. */
const { createBdd } = require('playwright-bdd');
const { expect } = require('@playwright/test');
const { test } = require('../support/fixtures');
const { JanelaFeedback } = require('../support/pages/JanelaFeedback');
const { Given, When, Then } = createBdd(test);
const LARGURA_CELULAR = 375;                                   // a mesma largura de celular dos outros cenários

When('abro o Feedback pelo menu do usuário', async ({ page }) => { await new JanelaFeedback(page).abrirPeloMenu(); });
When('escrevo {string} no feedback', async ({ page }, texto) => { await new JanelaFeedback(page).escrever(texto); });
When('clico em Enviar no feedback', async ({ page }) => { await new JanelaFeedback(page).clicarEnviar(); });
When('abro o app num celular com {int} pixels de altura', async ({ page }, altura) => { await page.setViewportSize({ width: LARGURA_CELULAR, height: altura }); });
When('fecho a janela de feedback', async ({ page }) => { await new JanelaFeedback(page).fechar(); });
Given('que o envio de feedback está fora do ar', async ({ page }) => {
  // simula a falha onde o modo local guarda o feedback (no modo nuvem é o banco; o teste da nuvem simulada cobre lá)
  await page.evaluate(() => { const orig = Storage.prototype.setItem; window.__setItemOriginal = orig; Storage.prototype.setItem = function (k, v) { if (k === 'orc-feedback') throw new Error('fora do ar'); return orig.call(this, k, v); }; });
});
Given('que o envio de feedback voltou', async ({ page }) => {
  await page.evaluate(() => { Storage.prototype.setItem = window.__setItemOriginal; });   // volta ao setItem original do navegador
  expect(await page.evaluate(() => { localStorage.setItem('__t', '1'); return localStorage.getItem('__t'); })).toBe('1');
});

Then('a janela de feedback mostra {string}', async ({ page }, texto) => {
  await expect(page.locator('#dlgfb')).toBeVisible();
  await expect(page.locator('#dlgfb')).toContainText(texto);
});
Then('o campo do feedback continua com {string}', async ({ page }, texto) => { await expect(page.locator('#fbtx')).toHaveValue(texto); });
Then('o campo do feedback está com o cursor e pede o texto', async ({ page }) => {
  await expect(page.locator('#fbmsg')).toHaveText('Escreva sua mensagem antes de enviar.');
  await expect(page.locator('#fbtx')).toBeFocused();
});
Then('em {string} aparece {int} feedback(s) recebido(s)', async ({ page }, _painel, n) => {
  await expect(page.locator('#fbp')).toBeVisible();
  if (n === 0) await expect(page.locator('#fbl')).toContainText('Nenhum feedback novo');
  await expect(page.locator('#fbl .fbrow')).toHaveCount(n);
});
Then('o feedback recebido diz {string} e mostra de quem veio', async ({ page }, texto) => {
  const linha = page.locator('#fbl .fbrow').first();
  await expect(linha.locator('.fbtexto')).toHaveText(texto);
  await expect(linha).toContainText('@');                  // o e-mail de quem mandou
});
When('marco o feedback como lido', async ({ page }) => { await page.locator('#fbl [data-fbdel]').first().click(); });
Then('a janela de feedback cabe na tela e o botão Enviar aparece inteiro', async ({ page }) => {
  const { width, height } = page.viewportSize();
  // no celular a janela sobe de baixo (animação "sheet", 0,26 s): medir no meio da subida dá posição errada, então espera terminar
  await page.locator('#dlgfb').evaluate(d => Promise.all(d.getAnimations().map(a => a.finished)));
  const j = await page.locator('#dlgfb').boundingBox(), b = await page.locator('#dlgfb').getByRole('button', { name: 'Enviar' }).boundingBox();
  expect(j.x).toBeGreaterThanOrEqual(0); expect(j.x + j.width).toBeLessThanOrEqual(width);
  expect(b.y + b.height, 'Enviar fica dentro da tela').toBeLessThanOrEqual(height);
  expect(b.height, 'Enviar fácil de tocar').toBeGreaterThanOrEqual(36);
});
