/* Base de todos os passos: um navegador novo por cenário (armazenamento vazio), sem o tour de primeira vez,
   e QUALQUER erro de JavaScript ou de console durante o cenário reprova o cenário (não deixa bug passar calado). */
const { expect: expectBase } = require('@playwright/test');
const { test: base } = require('playwright-bdd');

/* Quatro mensagens de console que NÃO são erro do app (e só estas, com o endereço e o status exatos):
   1) senha errada: o servidor de login responde 400 e o navegador registra; o app mostra a mensagem ao usuário;
   2) canal de transmissão do Firestore (Listen/Write channel) respondendo 400 quando a conexão é cortada no meio (recarregar a página, fechar o
      navegador, trocar de tela): é ruído de transporte do próprio SDK, que reabre o canal sozinho. Visto no CI da nuvem em 27/11/2026 (3 de 5
      execuções) com o endereço http://127.0.0.1:8080/google.firestore.v1.Firestore/Listen/channel. Falha de gravação ou de permissão NÃO passa
      por aqui: aparece como erro de JavaScript ou como dado que não chegou ao banco, e os cenários conferem o banco. */
const ruidoEsperado = m => (/status of 400/.test(m.text()) && (/accounts:signInWithPassword/.test(m.location().url || '') || /\/google\.firestore\.v1\.Firestore\/(Listen|Write)\/channel/.test(m.location().url || '')))
  /* 3) NO CELULAR o Firebase Auth tenta carregar, logo ao iniciar, o script https://apis.google.com/js/api.js (só serve para login por popup/redirecionamento,
        que o app não usa: é só e-mail e senha). A política de conteúdo (CSP) recusa de propósito: liberar apis.google.com abriria uma brecha conhecida
        (é um endereço com muitos pontos de execução de código de terceiros). O login e os dados funcionam sem ele (cenário "Num celular..."). */
  /* 4) só dentro do cenário que PROVOCA bloqueios de propósito (page.__esperaCsp ligado por ele) */
  || (m.page?.()?.__esperaCsp === true && /Content Security Policy|Refused to (execute|evaluate|load)/.test(m.text()))
  /* 4b) só dentro do cenário que DESLIGA a internet de propósito (page.__esperaSemInternet ligado por ele): o Chrome registra cada pedido que não saiu */
  || (m.page?.()?.__esperaSemInternet === true && /net::ERR_INTERNET_DISCONNECTED/.test(m.text()))
  /* 5) o Firestore (canal de transporte) testa a rede carregando a imagem https://www.google.com/images/cleardot.gif; a CSP recusa de propósito (não liberamos
        www.google.com). É só um teste de conexão do SDK: nada do app depende dele. Visto no CI em 29/11/2026, de forma intermitente. */
  || (/^Loading the image 'https:\/\/www\.google\.com\/images\/cleardot\.gif(\?[^']*)?' violates the following Content Security Policy directive/.test(m.text()))
  || (/^Loading the script 'https:\/\/apis\.google\.com\/js\/api\.js\?onload=__iframefcb\d+' violates the following Content Security Policy directive/.test(m.text()));

const test = base.extend({
  /* memória do cenário: o que um passo guarda para o passo seguinte conferir */
  mem: async ({}, use) => { await use({}); },
  page: async ({ page }, use) => {
    const erros = [];
    page.on('pageerror', e => erros.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error' && !ruidoEsperado(m)) erros.push('console.error: ' + m.text() + (m.location().url ? ' [' + m.location().url.replace(/\?.*$/, '') + ']' : '')); });
    /* janela NATIVA do navegador (confirm/alert/prompt) é proibida: tudo usa o layout do sistema. Se abrir, o cenário reprova. */
    page.on('dialog', async dlg => { erros.push(`janela nativa do navegador (${dlg.type()}): "${dlg.message().slice(0, 80)}"`); await dlg.dismiss().catch(() => {}); });
    await page.addInitScript(() => { window.__noTour = true; });
    await use(page);
    expectBase(erros, 'o app não pode gerar erro de JavaScript').toEqual([]);
  },
});
module.exports = { test, ruidoEsperado };
