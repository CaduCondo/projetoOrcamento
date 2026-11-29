const { createBdd } = require('playwright-bdd');
const { expect } = require('@playwright/test');
const { test } = require('../support/fixtures');
const { Then } = createBdd(test);
const { irPara } = require('../support/ui');

/* O texto tem que estar ESCRITO na tela (como letras), na lista de categorias e na tela do mês. */
Then('o texto {string} aparece escrito na lista de categorias e na tela do mês', async ({ page }, texto) => {
  await irPara(page, 'categorias');
  await expect(page.locator('#cl')).toContainText(texto);
  await irPara(page, 'mês');
  await expect(page.locator('#app')).toContainText(texto);
});

/* No Chrome de verdade: se o texto virasse código, `window.__pwn` apareceria; se virasse elemento, existiria uma imagem "x", um <svg>, um <script> ou o #pwn4. */
Then('nenhum código escrito nos campos foi executado nem virou elemento da página', async ({ page }) => {
  for (const aba of ['mês', 'categorias', 'ano', 'patrimônio']) {
    await irPara(page, aba);
    const achados = await page.evaluate(() => ({
      executou: window.__pwn,
      elementos: [...document.querySelectorAll('#app img[src="x"], #app svg[onload], #app script, #pwn4, #app [onerror], #app [onload]')].map(e => e.outerHTML.slice(0, 60)),
    }));
    expect(achados.executou, `código rodou na tela ${aba}`).toBeUndefined();
    expect(achados.elementos, `elemento criado a partir do texto na tela ${aba}`).toEqual([]);
  }
});

/* ---- leitor de PDF (pdf.js 3.11.174 tem a falha CVE-2024-4367: PDF malicioso pode executar código; a defesa oficial para essa versão é isEvalSupported:false) ---- */
const { When } = createBdd(test);
async function lerPdf(page, conteudoDaPagina) {
  return page.evaluate(async conteudo => {
    /* monta um PDF mínimo válido, com as posições (xref) calculadas */
    const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 100] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
    let pdf = '%PDF-1.4\n'; const pos = [];
    objs.forEach((o, i) => { pos.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    await PdfReader.load();
    const lib = window.pdfjsLib; let opcoes = null;
    /* espia com que opções o app abre o PDF (a biblioteca não deixa trocar getDocument direto, então envolve o objeto inteiro num proxy) */
    window.pdfjsLib = new Proxy(lib, { get: (alvo, nome) => nome === 'getDocument' ? o => { opcoes = o; return alvo.getDocument(o); } : alvo[nome] });
    let linhas;
    try { linhas = await PdfReader.lines(new File([new TextEncoder().encode(pdf)], 'teste.pdf', { type: 'application/pdf' })); } finally { window.pdfjsLib = lib; }
    return { linhas, chamou: opcoes !== null, isEvalSupported: opcoes ? opcoes.isEvalSupported : undefined, versao: lib.version };
  }, conteudoDaPagina);
}
When('o leitor de PDF lê um PDF simples com o texto {string}', async ({ page, mem }, texto) => { mem.pdf = await lerPdf(page, `BT /F1 12 Tf 20 50 Td (${texto}) Tj ET`); });
/* três linhas; a segunda tem dois pedaços de texto na mesma altura (como nas faturas: descrição e valor), a ordem e a quebra de linha têm que ser preservadas */
When('o leitor de PDF lê um PDF de três linhas, uma delas com descrição e valor lado a lado', async ({ page, mem }) => {
  mem.pdf = await lerPdf(page, 'BT /F1 12 Tf 20 80 Td (Fatura de teste 123) Tj 0 -14 Td (PADARIA DO ZE) Tj 150 0 Td (12,00) Tj -150 -14 Td (Total 62,00) Tj ET');
});
Then('as linhas lidas do PDF são {string}, {string} e {string}', async ({ mem }, a, b, c) => { expect(mem.pdf.linhas).toEqual([a, b, c]); });
Then('o texto lido do PDF é {string}', async ({ mem }, texto) => { expect(mem.pdf.linhas.join(' ')).toBe(texto); });
Then('o leitor de PDF foi aberto com a execução de código dinâmico desligada', async ({ mem }) => { expect(mem.pdf.chamou, 'o espião viu a abertura do PDF').toBe(true); expect(mem.pdf.isEvalSupported).toBe(false); });
/* a falha CVE-2024-4367 foi corrigida no pdf.js 4.2.67: nunca voltar a uma versão anterior */
Then('o leitor de PDF é de uma versão sem a falha CVE-2024-4367, a partir da 4.2.67', async ({ mem }) => {
  const [a, b, c] = String(mem.pdf.versao).split('.').map(Number);
  expect(Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c), 'o leitor informa a versão: ' + mem.pdf.versao).toBe(true);
  expect(a > 4 || (a === 4 && (b > 2 || (b === 2 && c >= 67))), `versão do leitor: ${mem.pdf.versao}`).toBe(true);
});


/* ---- fontes e endereços de fora: o app não pode pedir nada ao Google só para desenhar a tela ---- */
const { Given } = createBdd(test);
const { abrirLogada } = require('../support/ui');
Given('que abro o app anotando todos os endereços que ele pede', async ({ page, mem }) => {
  mem.pedidos = [];
  page.on('request', r => mem.pedidos.push(r.url()));
  await abrirLogada(page);
  await irPara(page, 'mês');
  await page.evaluate(() => document.fonts.ready);
});
Then('todos os endereços pedidos são do próprio site', async ({ page, mem }) => {
  const origem = new URL(page.url()).origin;
  const fora = mem.pedidos.filter(u => !u.startsWith(origem) && !u.startsWith('data:') && !u.startsWith('blob:') && !u.startsWith('about:'));
  expect(fora, 'o app pediu endereços de fora (as fontes têm que vir do próprio site)').toEqual([]);
});
Then('as fontes Inter e Space Grotesk foram carregadas do próprio site', async ({ page }) => {
  const carregadas = await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => `${f.family.replace(/"/g, '')} ${f.weight}`));
  expect(carregadas.some(f => f.startsWith('Inter')), 'Inter carregada: ' + carregadas.join(', ')).toBe(true);
  expect(carregadas.some(f => f.startsWith('Space Grotesk')), 'Space Grotesk carregada: ' + carregadas.join(', ')).toBe(true);
});

/* ---- a política de conteúdo (CSP) recusa código que não é do app (segunda camada: vale mesmo que um texto malicioso escape do escape) ---- */
When('tento executar na página código que não é do app: script embutido, texto como código, script de outro endereço e atributo de evento', async ({ page, mem }) => {
  page.__esperaCsp = true;                         // este cenário PROVOCA os bloqueios: eles aparecem no console de propósito
  mem.csp = await page.evaluate(async () => {
    const violacoes = [];
    document.addEventListener('securitypolicyviolation', e => violacoes.push(`${e.effectiveDirective}:${e.blockedURI || 'inline'}`));
    const s = document.createElement('script'); s.textContent = 'window.__csp1 = 1'; document.body.append(s);                       // script embutido sem hash
    setTimeout('window.__csp2 = 1', 0);                                        // texto como código (setTimeout com texto = eval; o `new Function` direto não vale aqui, porque o teste roda por um canal que dispensa o bloqueio de eval)
    const x = document.createElement('script'); x.src = 'https://exemplo.invalid/x.js'; document.body.append(x);                  // script de outro endereço
    const d = document.createElement('div'); d.innerHTML = '<img src="data:," onerror="window.__csp3 = 1">'; document.body.append(d);   // atributo de evento (o caso de um XSS que escapasse)
    await new Promise(r => setTimeout(r, 400));
    return { violacoes, rodou: [window.__csp1, window.__csp2, window.__csp3].filter(v => v !== undefined), evalBloqueado: violacoes.some(v => v.endsWith(':eval')) };
  });
});
Then('o navegador bloqueou os quatro e nenhum deles rodou', async ({ mem }) => {
  expect(mem.csp.rodou, 'algum código estranho rodou').toEqual([]);
  expect(mem.csp.evalBloqueado, 'texto como código (eval) bloqueado: ' + mem.csp.violacoes.join(', ')).toBe(true);
  expect(mem.csp.violacoes.length, 'violações registradas pelo navegador: ' + mem.csp.violacoes.join(', ')).toBeGreaterThanOrEqual(4);
});

