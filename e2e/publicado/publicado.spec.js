/* Conferência do site PUBLICADO (feita depois do deploy, em dev e em produção).
   1) É mesmo a versão que foi testada? (carimbo do commit na página)  2) A página abre, sem erro de console, falando com o Firebase certo.
   3) (COM_DADOS=1) Ciclo real com uma conta de teste: criar conta, lançar, recarregar, conferir, e LIMPAR tudo.
   LIMPEZA SEGURA: só a conta criada AGORA, pela própria sessão dela (ela só consegue mexer nos próprios dados, pelas regras do banco).
   Nunca procuramos "contas de teste" para apagar em lote. Se a limpeza falhar, o teste reprova e escreve o e-mail da conta para o dono remover à mão. */
const { test, expect } = require('@playwright/test');

const URL_SITE = (process.env.SITE_URL || '').replace(/\/?$/, '/');
const AMBIENTE = process.env.AMBIENTE || '';
const VERSAO = process.env.VERSAO_ESPERADA || '';
const COM_DADOS = process.env.COM_DADOS === '1';
const PROJETO = process.env.PROJETO_ESPERADO || { dev: 'gerenciarorcamento-dev', prod: 'gerenciarorcamento' }[AMBIENTE];   // PROJETO_ESPERADO: só para ensaiar a suíte nos emuladores
const SENHA = 'Teste#Auto12';
/* e-mail de teste inconfundível: só este formato pode ser apagado pela limpeza */
const EMAIL_TESTE = /^teste-auto\+[a-z0-9-]+@example\.com$/;

/* ensaio local (emuladores): serve o SDK do Firebase de uma pasta, como os testes da nuvem fazem */
test.beforeEach(async ({ context }) => {
  if (!process.env.SDK_LOCAL) return;
  const fs = require('node:fs'), path = require('node:path');
  const v = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'config', 'firebase-sdk.json'), 'utf8')).version;
  await context.route('https://www.gstatic.com/firebasejs/**', route => {
    const arq = path.join(__dirname, '..', '.sdk', v, route.request().url().split('/').pop());
    if (!fs.existsSync(arq)) return route.abort();
    route.fulfill({ status: 200, contentType: 'application/javascript', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(arq) });
  });
});

test.beforeAll(() => { if (!URL_SITE || !PROJETO) throw new Error('Defina SITE_URL e AMBIENTE (dev ou prod).'); });

/* o carimbo do commit tem que ser o que foi testado; o GitHub Pages pode demorar alguns minutos para trocar a versão */
test('o site no ar é exatamente a versão que passou nos testes', async ({ request }) => {
  test.skip(!VERSAO, 'sem VERSAO_ESPERADA (execução manual)');
  let achada = '';
  for (let i = 0; i < 30; i++) {
    const r = await request.get(URL_SITE + `?conferir=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
    achada = ((await r.text()).match(/<meta name="versao" content="([^"]*)"/) || [])[1] || '';
    if (achada === VERSAO) break;
    await new Promise(r => setTimeout(r, 10_000));
  }
  expect(achada, `o site ${AMBIENTE} deveria estar na versão ${VERSAO.slice(0, 7)}`).toBe(VERSAO);
});

test('a página abre, mostra o login, usa o Firebase certo e não gera erro', async ({ page }) => {
  const erros = [];
  page.on('pageerror', e => erros.push('pageerror: ' + e.message));
  page.on('dialog', async d => { erros.push('janela nativa: ' + d.message()); await d.dismiss(); });
  page.on('console', m => { if (m.type() === 'error' && !/cleardot\.gif/.test(m.text())) erros.push('console.error: ' + m.text()); });   // cleardot: teste de rede do SDK do Firebase, bloqueado de propósito pela CSP
  await page.addInitScript(() => { window.__noTour = true; });
  await page.goto(URL_SITE);
  await expect(page.locator('#lf')).toBeVisible();
  const projeto = await page.evaluate(() => (typeof FBCFG !== 'undefined' && FBCFG.projectId) || null);
  expect(projeto, 'o site tem que falar com o banco do próprio ambiente (teste e produção são separados)').toBe(PROJETO);
  expect(await page.evaluate(() => ENV)).toBe(process.env.ENV_ESPERADO || AMBIENTE);
  expect(erros).toEqual([]);
});

test('ciclo real: conta de teste cria, lança, recarrega e é totalmente apagada', async ({ page }) => {
  test.skip(!COM_DADOS, 'ciclo com dados desligado (COM_DADOS=1 liga)');
  const email = `teste-auto+${(VERSAO || 'manual').slice(0, 8)}-${Date.now().toString(36)}@example.com`;
  expect(email).toMatch(EMAIL_TESTE);
  const erros = [];
  page.on('pageerror', e => erros.push('pageerror: ' + e.message));
  page.on('dialog', async d => { erros.push('janela nativa: ' + d.message()); await d.dismiss(); });
  await page.addInitScript(() => { window.__noTour = true; });
  let uid = null, criada = false;
  try {
    await page.goto(URL_SITE);
    await page.click('[data-lm="up"]');
    await page.fill('#lem', email); await page.fill('#lpw', SENHA); await page.fill('#lpw2', SENHA);
    await page.click('#lf button');
    await expect(page.locator('#nav')).toBeVisible();
    criada = true;
    uid = await page.evaluate(() => backend.uid);
    expect(uid).toBeTruthy();
    const agoraNao = page.getByRole('button', { name: 'Agora não' });
    if (await agoraNao.isVisible()) await agoraNao.click();
    // lança pelo app e espera chegar ao banco
    await page.click('[data-tab="mes"]');
    await page.locator('table.mes tr', { hasText: 'Mercado' }).first().locator('.val').click();
    await expect(page.locator('#nv')).toBeFocused();
    await page.fill('#nd', 'Compra do teste automático'); await page.locator('#nv').pressSequentially('1234');
    await page.click('[data-add]'); await page.click('#dlg [data-close]');
    await page.evaluate(() => backend.flush());
    await page.reload();
    await expect(page.locator('#nav')).toBeVisible();
    await page.click('[data-tab="mes"]');
    const total = await page.evaluate(() => JSON.stringify(S.data));
    expect(total, 'o lançamento tem que voltar do banco depois de recarregar').toContain('Compra do teste automático');
  } finally {
    if (criada) await limparConta(page, email, uid);
  }
  expect(erros).toEqual([]);
});

/* apaga SÓ a conta desta sessão: dados do banco (lançamentos e cadastro) e depois o login; confere que sumiu */
async function limparConta(page, email, uid) {
  if (!EMAIL_TESTE.test(email)) throw new Error(`Limpeza recusada: "${email}" não é e-mail de teste automático.`);
  const r = await page.evaluate(async ([em, id]) => {
    const u = backend.auth.currentUser;
    if (!u || u.email !== em || u.uid !== id) return { erro: 'a sessão aberta não é a conta de teste criada agora' };
    const db = backend.db, base = db.collection('users').doc(id);
    for (const sub of ['years', 'config']) { const s = await base.collection(sub).get(); for (const d of s.docs) await d.ref.delete(); }
    await base.delete(); await db.collection('profiles').doc(id).delete();
    await u.delete();
    return { ok: true };
  }, [email, uid]).catch(e => ({ erro: String(e.message || e) }));
  if (!r.ok) throw new Error(`LIMPEZA FALHOU (${r.erro}). Remova à mão a conta de teste ${email} (uid ${uid}) no ${AMBIENTE}.`);
}
