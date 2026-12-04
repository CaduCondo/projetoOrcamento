/* Janela de Feedback (#97): aberta pelo menu da foto/nome. Só ações e leituras; quem confere a regra é o passo (expect). */
const { expect } = require('@playwright/test');

class JanelaFeedback {
  constructor(page) {
    this.page = page; this.janela = page.locator('#dlgfb');
    this.campo = this.janela.locator('#fbtx'); this.mensagem = this.janela.locator('#fbmsg');
    this.enviar = this.janela.getByRole('button', { name: 'Enviar' });
  }
  async abrirPeloMenu() {
    await this.page.locator('[data-umenu]').click();
    await this.page.locator('.umenu-list').getByRole('menuitem', { name: /Feedback/ }).click();
    await expect(this.janela).toBeVisible();
    await expect(this.campo, 'o cursor já começa no campo').toBeFocused();   // espera o autofoco antes de digitar
  }
  async escrever(texto) { await this.campo.fill(texto); }
  async clicarEnviar() { await this.enviar.click(); }
  async fechar() { await this.janela.getByRole('button', { name: /Fechar|Cancelar/ }).click(); await expect(this.janela).toBeHidden(); }
}
module.exports = { JanelaFeedback };
