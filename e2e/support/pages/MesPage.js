/* Tela Mês (aba "Mês"): categorias do mês. */
const { irPara } = require('../ui');
const { JanelaCategoria } = require('./JanelaCategoria');

class MesPage {
  constructor(page) { this.page = page; this.janela = new JanelaCategoria(page); }
  async abrir() { await irPara(this.page, 'mês'); }
  async abrirCategoria(nome) { await this.abrir(); await this.page.locator('table.mes td.catlink').filter({ hasText: nome }).first().click(); await this.janela.esperarAberta(); }
}
module.exports = { MesPage };
