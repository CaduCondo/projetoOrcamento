/* A janelinha de pergunta/aviso do NOSSO sistema (#dlg4: askChoice, confirmAsync, avisar, askText).
   Só ações e leituras: quem confere a regra de negócio é o passo (expect). As esperas aqui só garantem que a janela já abriu/fechou. */
const { expect } = require('@playwright/test');

class JanelaDoSistema {
  constructor(page) { this.page = page; this.janela = page.locator('#dlg4'); }
  /* espera abrir e devolve o texto da pergunta (para o passo conferir) */
  async texto() { await expect(this.janela, 'o app deveria abrir uma pergunta ou aviso').toBeVisible(); return this.janela.innerText(); }
  async escolher(id) { await this.janela.locator(`[data-ch="${id}"]`).click(); await expect(this.janela).not.toBeVisible(); }
  async confirmar() { await this.escolher('sim'); }
  async recusar() { await this.escolher(''); }        // "Cancelar"
  async ok() { await this.escolher('ok'); }
}
module.exports = { JanelaDoSistema };
