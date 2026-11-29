/* Fontes: vêm do próprio site (privacidade: o Google não vê o endereço de quem abre o app; segurança: sem CSS de fora que não aceita SRI).
   Cada @font-face aponta para um arquivo que existe em src/static/fonts e cada arquivo tem a licença ao lado. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildHtml } = require('./helpers/app');

const FONTES = path.join(__dirname, '..', 'src', 'static', 'fonts');

for (const env of ['local', 'dev', 'prod']) {
  test(`${env}: nenhuma fonte (nem CSS de fonte) vem de fora do site`, () => {
    const html = buildHtml(env);
    assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(html), 'sobrou referência ao Google Fonts');
    assert.ok(!/<link[^>]+rel="stylesheet"[^>]+href="https?:/i.test(html), 'nenhum CSS de fora');
  });
}

test('cada @font-face aponta para um arquivo woff2 que existe, e as licenças (OFL) estão junto', () => {
  const css = buildHtml('local');
  const urls = [...css.matchAll(/@font-face\{[^}]*src:url\(([^)]+\.woff2)\)/g)].map(m => m[1]);
  assert.ok(urls.length >= 7, 'Inter (4 pesos) e Space Grotesk (3 pesos): ' + urls.length);
  for (const u of urls) assert.ok(fs.existsSync(path.join(FONTES, path.basename(u))), `arquivo da fonte existe: ${u}`);
  for (const f of ['LICENSE-Inter.txt', 'LICENSE-SpaceGrotesk.txt']) assert.match(fs.readFileSync(path.join(FONTES, f), 'utf8'), /SIL Open Font License/, f);
});
