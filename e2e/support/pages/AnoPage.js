/* Tela Ano (aba "Ano"): a tabela do ano inteiro. */
const { irPara } = require('../ui');
const { JanelaCategoria } = require('./JanelaCategoria');

class AnoPage {
  constructor(page) { this.page = page; this.janela = new JanelaCategoria(page); }
  async abrir() { await irPara(this.page, 'ano'); }
  /* a célula do nome da categoria */
  nome(texto) { return this.page.locator('table.ano tr[data-cat] td:nth-child(2)').filter({ hasText: new RegExp(`^\\s*${texto}\\s*$`) }); }
  async abrirCategoria(texto) { await this.abrir(); await this.nome(texto).click(); await this.janela.esperarAberta(); }
  async passarMouseNoNome(texto) { await this.abrir(); await this.nome(texto).hover(); await this.page.waitForTimeout(300); }   // dá tempo de um balão aparecer, se existisse
  /* rolagem: página inteira e tabela (que tem rolagem própria no computador) */
  async rolarAteOFim() { await this.page.evaluate(() => { window.scrollTo(0, document.body.scrollHeight); const g = document.querySelector('#app .grid'); g.scrollTop = g.scrollHeight; }); }
  rolagem() { return this.page.evaluate(() => ({ pagina: Math.round(window.scrollY), grade: Math.round(document.querySelector('#app .grid').scrollTop) })); }
}
module.exports = { AnoPage };
