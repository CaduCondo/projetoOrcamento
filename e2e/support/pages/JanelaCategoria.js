/* A janela da categoria (#cf dentro de #dlg3): criar, renomear, mudar o dia, mesclar, virar lançamento e excluir.
   É a MESMA janela para quem chega pela página Categorias, pela tela Ano ou pela tela Mês. */
const { expect } = require('@playwright/test');
const { JanelaDoSistema } = require('./JanelaDoSistema');

class JanelaCategoria {
  constructor(page) { this.page = page; this.raiz = page.locator('#cf'); this.nome = page.locator('#cfn'); this.dia = page.locator('#cfd'); this.pergunta = new JanelaDoSistema(page); }
  async esperarAberta() { await expect(this.raiz).toBeVisible(); }
  async esperarFechada() { await expect(this.page.locator('#dlg3')).not.toBeVisible(); }
  async preencherNome(texto) { await expect(this.nome).toBeFocused(); await this.nome.fill(texto); }   // espera o autofoco antes de digitar
  async preencherDia(dia) { await this.dia.fill(String(dia)); }
  async escolherIcone(icone) { await this.raiz.locator('.cfvd > summary').click(); await this.page.click(`[data-pico="${icone}"]`); }
  async escolherCor(cor) { await this.page.click(`[data-pcor="${cor}"]`); }
  async botao(rotulo) { await this.raiz.getByRole('button', { name: rotulo }).click(); await this.esperarFechada(); }
  async salvar() { await this.botao('Salvar'); }
  async criar() { await this.botao('Criar'); }
  async mudarNome(novo) { await this.nome.fill(novo); await this.salvar(); }
  async mudarDia(dia) { await this.preencherDia(dia); await this.salvar(); }
  /* excluir pergunta na janela do sistema; devolve o texto perguntado, depois de responder */
  async excluir(aceitar) { await this.page.click('#cf [data-cdel]'); const texto = await this.pergunta.texto(); await (aceitar ? this.pergunta.confirmar() : this.pergunta.recusar()); return texto; }
  async virarLancamentoDe(destino) {
    await this.page.locator('#cf [data-cturn]').click();
    await expect(this.page.locator('#dlg2')).toBeVisible();
    await expect(this.page.locator('#mgin')).toBeFocused();
    await this.page.fill('#mgin', destino);
    await this.page.locator('#dlg2 [data-pick]', { hasText: destino }).first().click();
    await expect(this.page.locator('#mgsum')).toContainText(destino);          // a janela mostra o que vai acontecer antes de confirmar
    await this.page.click('#mgok');
    await expect(this.page.locator('#dlg2')).not.toBeVisible();
  }
}
module.exports = { JanelaCategoria };
