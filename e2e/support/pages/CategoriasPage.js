/* Página Categorias (aba "Categorias"): lista, busca e criação. */
const { irPara } = require('../ui');
const { JanelaCategoria } = require('./JanelaCategoria');

class CategoriasPage {
  constructor(page) { this.page = page; this.janela = new JanelaCategoria(page); }
  async abrir() { await irPara(this.page, 'categorias'); }
  linha(nome) { return this.page.locator('#cl [data-cedit]', { hasText: nome }); }
  async abrirCategoria(nome) { await this.abrir(); await this.linha(nome).click(); await this.janela.esperarAberta(); }
  async comecarCriar(tipo) { await this.abrir(); await this.page.click(`[data-newcat="${tipo}"]`); }
}
module.exports = { CategoriasPage };
