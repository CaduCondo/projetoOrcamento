/* Política de conteúdo (CSP) do site, montada pelo build.py num <meta http-equiv>:
   só roda script embutido com o hash exato, só carrega script do Firebase (gstatic) e só conversa com os endereços que o app usa.
   Se um dia escapar código injetado, o navegador se recusa a executá-lo. (issue #66)
   O ambiente de produção só recebe a política depois que o dono conferir o /dev/: a chave é CSP_PROD no build.py. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { JSDOM } = require('jsdom');
const { buildHtml } = require('./helpers/app');

const cspDe = html => { const m = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/); return m ? m[1] : null; };
const diretivas = csp => Object.fromEntries(csp.split(';').map(s => s.trim()).filter(Boolean).map(s => { const [nome, ...v] = s.split(/\s+/); return [nome, v]; }));
const CSP_PROD = /CSP_PROD = (True|False)/.exec(fs.readFileSync(path.join(__dirname, '..', 'build.py'), 'utf8'))[1] === 'True';

for (const env of ['local', 'dev', 'emu']) {
  test(`${env}: tem política de conteúdo, sem unsafe-inline/unsafe-eval em script, e com cada script embutido listado pelo hash`, () => {
    const html = buildHtml(env), csp = cspDe(html);
    assert.ok(csp, 'meta CSP presente');
    assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), 'a política vem ANTES de qualquer script');
    const d = diretivas(csp);
    assert.ok(!d['script-src'].includes("'unsafe-inline'") && !d['script-src'].includes("'unsafe-eval'"), 'script-src sem unsafe-*');
    assert.deepEqual(d['object-src'], ["'none'"]); assert.deepEqual(d['base-uri'], ["'self'"]); assert.deepEqual(d['form-action'], ["'self'"]);
    assert.ok(d['default-src'].includes("'self'") && !d['default-src'].includes('*'));
    const dom = new JSDOM(html);                                   // sem executar nada: só para ler os <script>
    const executaveis = [...dom.window.document.querySelectorAll('script')].filter(s => !s.src && !['text/plain', 'application/json'].includes(s.type));
    assert.ok(executaveis.length >= 2, 'Chart.js e o app');
    for (const s of executaveis) {
      const h = "'sha256-" + crypto.createHash('sha256').update(s.textContent, 'utf8').digest('base64') + "'";
      assert.ok(d['script-src'].includes(h), `hash do script embutido (${s.textContent.slice(0, 30).replace(/\s+/g, ' ')}...) está na política`);
    }
  });
}

test('dev: script só de si mesmo, do Firebase (gstatic) e de blob (leitor de PDF); conexões só para Firebase e porteiro; fontes e imagens locais', () => {
  const d = diretivas(cspDe(buildHtml('dev')));
  assert.deepEqual(d['script-src'].filter(x => !x.startsWith("'sha256-")).sort(), ["'self'", 'blob:', 'https://www.gstatic.com'].sort());
  assert.ok(d['connect-src'].includes("'self'") && d['connect-src'].includes('https://*.googleapis.com') && d['connect-src'].includes('https://*.workers.dev'));
  assert.ok(!d['connect-src'].includes('*') && !d['connect-src'].includes('https:'), 'nada de curinga solto');
  assert.deepEqual(d['font-src'], ["'self'"]);
  assert.ok(d['worker-src'].includes('blob:') && d['worker-src'].includes("'self'"));
  assert.deepEqual(d['manifest-src'], ["'self'"]);
});

test('local não conversa com ninguém de fora; emu só com os emuladores locais', () => {
  assert.deepEqual(diretivas(cspDe(buildHtml('local')))['connect-src'], ["'self'"]);
  const emu = diretivas(cspDe(buildHtml('emu')))['connect-src'];
  assert.ok(emu.includes('http://127.0.0.1:9099') && emu.includes('http://127.0.0.1:8080'));
  assert.ok(!emu.some(x => x.includes('googleapis')), 'o modo de teste da nuvem não abre a porta para o Google');
});

test('produção: só tem a política quando CSP_PROD estiver ligada (depois da conferência do dono no /dev/)', () => {
  assert.equal(Boolean(cspDe(buildHtml('prod'))), CSP_PROD);
});
