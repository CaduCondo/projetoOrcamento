/* Testes das REGRAS DE SEGURANÇA do Firestore, rodando no emulador oficial (npm run test:rules).
   Provam as promessas de privacidade: cada pessoa só mexe no que é seu; o administrador só LÊ; ninguém vira administrador pelo site. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');

let env;
const rules = fs.readFileSync(path.join(__dirname, '..', '..', 'firestore.rules'), 'utf8');
const ANA = { uid: 'ana', email: 'ana@exemplo.com' }, BIA = { uid: 'bia', email: 'bia@exemplo.com' }, ADM = { uid: 'adm', email: 'adm@exemplo.com' };
const dbOf = u => (u ? env.authenticatedContext(u.uid, { email: u.email }) : env.unauthenticatedContext()).firestore();
const perfil = (u, extra = {}) => ({ email: u.email, nome: 'Fulano', nascimento: '1990-01-01', profissao: 'Dev', foto: '', storage: 'cloud', lembretes: 0, criadoEm: '2026-01-01T00:00:00Z', ...extra });

test.before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-orcamento', firestore: { rules } });
});
test.after(async () => { await env.cleanup(); });
test.beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    await db.doc('admins/adm').set({ ativo: true });
    for (const u of [ANA, BIA, ADM]) await db.doc(`profiles/${u.uid}`).set(perfil(u));
    await db.doc('users/ana/meta/main').set({ json: '{"ana":1}' });
    await db.doc('users/ana/years/2026').set({ json: '{}' });
    await db.doc('users/bia/meta/main').set({ json: '{"bia":1}' });
  });
});

test('sem login: nada é lido nem gravado', async () => {
  const db = dbOf(null);
  await assertFails(db.doc('users/ana/meta/main').get());
  await assertFails(db.doc('profiles/ana').get());
  await assertFails(db.doc('users/ana/meta/main').set({ json: 'x' }));
  await assertFails(db.collection('profiles').get());
  await assertFails(db.doc('admins/adm').get());
});

test('cada pessoa lê e grava só os próprios lançamentos', async () => {
  const db = dbOf(ANA);
  await assertSucceeds(db.doc('users/ana/meta/main').get());
  await assertSucceeds(db.collection('users/ana/years').get());
  await assertSucceeds(db.doc('users/ana/years/2027').set({ json: '{"novo":1}' }));
  await assertSucceeds(db.doc('users/ana/years/2027').delete());
  await assertFails(db.doc('users/bia/meta/main').get(), 'não lê os dados de outra pessoa');
  await assertFails(db.collection('users/bia/years').get());
  await assertFails(db.doc('users/bia/meta/main').set({ json: 'invadido' }), 'não grava nos dados de outra pessoa');
  await assertFails(db.doc('users/bia/meta/main').delete(), 'não apaga os dados de outra pessoa');
  await assertFails(db.collection('users').get(), 'não lista todos os usuários');
});

test('documentos de lançamentos só aceitam o campo "json" (nada de lixo ou de dados soltos)', async () => {
  const db = dbOf(ANA);
  await assertFails(db.doc('users/ana/meta/main').set({ json: 'x', extra: 1 }));
  await assertFails(db.doc('users/ana/meta/outro').set({ qualquer: 'coisa' }));
  await assertSucceeds(db.doc('users/ana/meta/main').set({ json: 'ok' }));
});

test('cadastro: a foto só pode ser imagem em base64 (texto com aspas, javascript:, endereço de fora ou svg é recusado: um cadastro malicioso não pode virar código no navegador do administrador)', async () => {
  const db = dbOf(ANA);
  for (const ruim of ['x" onerror="alert(1)', 'javascript:alert(1)', 'https://exemplo.com/foto.png', 'data:text/html;base64,PHNjcmlwdD4=', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,AAAA" onerror="1', 'data:image/jpeg;base64,AAAA onerror=1', 'x'.repeat(100)])
    await assertFails(db.doc('profiles/ana').set(perfil(ANA, { foto: ruim })), 'recusar foto: ' + ruim.slice(0, 40));
  await assertSucceeds(db.doc('profiles/ana').set(perfil(ANA, { foto: '' })), 'sem foto continua valendo');
});

test('cadastro: dono lê e grava; e-mail precisa ser o da conta; só campos conhecidos; foto limitada', async () => {
  const db = dbOf(ANA);
  await assertSucceeds(db.doc('profiles/ana').get());
  await assertSucceeds(db.doc('profiles/ana').set(perfil(ANA, { nome: 'Ana Maria', storage: 'local' })));
  await assertFails(db.doc('profiles/ana').set(perfil(ANA, { email: 'outro@exemplo.com' })), 'não finge ser outro e-mail');
  await assertFails(db.doc('profiles/ana').set({ ...perfil(ANA), poder: 'admin' }), 'campo desconhecido');
  const fotoOk = n => 'data:image/jpeg;base64,' + 'A'.repeat(n - 23);                           // imagem em base64 com n caracteres no total
  await assertFails(db.doc('profiles/ana').set(perfil(ANA, { foto: fotoOk(130001) })), 'foto grande demais');
  await assertSucceeds(db.doc('profiles/ana').set(perfil(ANA, { foto: fotoOk(130000) })));
  await assertSucceeds(db.doc('profiles/ana').set(perfil(ANA, { foto: 'data:image/png;base64,iVBORw0KGgo=' })), 'png em base64');
  await assertFails(db.doc('profiles/bia').get(), 'não lê o cadastro de outra pessoa');
  await assertFails(db.doc('profiles/bia').set(perfil(BIA, { nome: 'Invadida' })), 'não grava o cadastro de outra pessoa');
  await assertFails(db.collection('profiles').get(), 'não lista todos os cadastros');
});

test('ninguém vira administrador pelo site', async () => {
  const db = dbOf(ANA);
  await assertFails(db.doc('admins/ana').set({ ativo: true }), 'não se promove');
  await assertFails(db.doc('admins/adm').get(), 'não vê o documento de outro');
  await assertSucceeds(db.doc('admins/ana').get());                 // pode perguntar "sou admin?" sobre si mesma (não existe)
  const dbAdm = dbOf(ADM);
  await assertSucceeds(dbAdm.doc('admins/adm').get());
  await assertFails(dbAdm.doc('admins/adm').delete(), 'nem o administrador altera a lista pelo site');
  await assertFails(dbAdm.doc('admins/ana').set({ ativo: true }), 'nem o administrador promove outras pessoas pelo site');
});

test('o administrador só LÊ: vê cadastros e lançamentos de todos, mas não altera nada de ninguém', async () => {
  const db = dbOf(ADM);
  await assertSucceeds(db.collection('profiles').get(), 'lista os cadastros');
  await assertSucceeds(db.doc('profiles/ana').get());
  await assertSucceeds(db.doc('users/ana/meta/main').get(), 'lê os lançamentos');
  await assertSucceeds(db.collection('users/ana/years').get());
  await assertFails(db.doc('users/ana/meta/main').set({ json: 'alterado' }), 'não altera lançamentos');
  await assertFails(db.doc('users/ana/years/2026').delete(), 'não apaga lançamentos');
  await assertFails(db.doc('users/ana/years/2030').set({ json: '{}' }), 'não cria lançamentos para outra pessoa');
  await assertFails(db.doc('profiles/ana').set(perfil(ANA, { nome: 'Alterado pelo admin' })), 'não altera cadastro');
  await assertFails(db.doc('profiles/ana').delete(), 'não apaga cadastro');
  // e continua dono dos PRÓPRIOS dados
  await assertSucceeds(db.doc('users/adm/meta/main').set({ json: 'meu' }));
  await assertSucceeds(db.doc('profiles/adm').set(perfil(ADM, { nome: 'Dono' })));
});

test('quem escolheu "só no aparelho" não tem lançamentos no banco: nada a ler, e o administrador vê apenas o cadastro', async () => {
  await env.withSecurityRulesDisabled(async ctx => { await ctx.firestore().doc('profiles/bia').set(perfil(BIA, { storage: 'local' })); await ctx.firestore().doc('users/bia/meta/main').delete(); });
  const db = dbOf(ADM);
  const p = await assertSucceeds(db.doc('profiles/bia').get());
  assert.equal(p.data().storage, 'local');
  const docs = await assertSucceeds(db.collection('users/bia/years').get());
  assert.equal(docs.size, 0);
  const meta = await assertSucceeds(db.doc('users/bia/meta/main').get());
  assert.equal(meta.exists, false);
});

test('todo o resto é bloqueado, até para o administrador', async () => {
  for (const u of [ANA, ADM]) {
    const db = dbOf(u);
    await assertFails(db.doc('qualquer/coisa').get());
    await assertFails(db.doc('qualquer/coisa').set({ a: 1 }));
    await assertFails(db.doc('config/segredo').set({ a: 1 }));
  }
});

test('registro de erros: cada um cria só em nome próprio e sem campos extras; só o administrador lê e apaga; ninguém altera', async () => {
  const erro = (u, extra = {}) => ({ quando: '2026-10-16T10:00:00Z', tipo: 'importacao', msg: 'Não leu PDF', info: '{"banco":"X"}', env: 'prod', tela: 'mes', agente: 'teste', uid: u.uid, email: u.email, ...extra });
  const db = dbOf(ANA);
  await assertSucceeds(db.doc('errors/e1').set(erro(ANA)));
  await assertFails(db.doc('errors/e2').set(erro(ANA, { uid: 'bia' })), 'não registra em nome de outra pessoa');
  await assertFails(db.doc('errors/e3').set(erro(ANA, { email: 'outro@exemplo.com' })), 'e-mail precisa ser o da conta');
  await assertFails(db.doc('errors/e4').set(erro(ANA, { lancamentos: '{"muito":"secreto"}' })), 'campo desconhecido');
  await assertFails(db.doc('errors/e5').set(erro(ANA, { msg: 'x'.repeat(501) })), 'mensagem limitada');
  await assertFails(db.doc('errors/e1').get(), 'quem registrou não lê de volta');
  await assertFails(db.collection('errors').get(), 'usuário comum não lista');
  await assertFails(db.doc('errors/e1').set(erro(ANA, { msg: 'alterado' })), 'não altera depois');
  await assertFails(dbOf(null).doc('errors/e9').set(erro(ANA)), 'sem login não registra');
  const adm = dbOf(ADM);
  await assertSucceeds(adm.collection('errors').get(), 'administrador lista');
  await assertFails(adm.doc('errors/e1').set(erro(ANA, { msg: 'mexido' })), 'nem o administrador altera');
  await assertSucceeds(adm.doc('errors/e1').delete(), 'administrador marca como resolvido (apaga)');
});

test('feedback: qualquer pessoa logada envia em nome próprio, texto limitado e sem campos extras; só o administrador lê e apaga; ninguém altera', async () => {
  const fb = (u, extra = {}) => ({ quando: '2026-10-16T10:00:00Z', texto: 'Gostei do app', nome: 'Ana', tela: 'mes', env: 'prod', agente: 'teste', uid: u.uid, email: u.email, ...extra });
  const db = dbOf(ANA);
  await assertSucceeds(db.doc('feedback/f1').set(fb(ANA)));
  await assertSucceeds(dbOf(BIA).doc('feedback/f2').set(fb(BIA, { nome: '' })), 'quem não é administrador também envia');
  await assertFails(db.doc('feedback/f3').set(fb(ANA, { uid: 'bia' })), 'não envia em nome de outra pessoa');
  await assertFails(db.doc('feedback/f4').set(fb(ANA, { email: 'outro@exemplo.com' })), 'e-mail precisa ser o da conta');
  await assertFails(db.doc('feedback/f5').set(fb(ANA, { lancamentos: '{"muito":"secreto"}' })), 'campo desconhecido');
  await assertFails(db.doc('feedback/f6').set(fb(ANA, { texto: 'x'.repeat(2001) })), 'texto limitado a 2000');
  await assertFails(db.doc('feedback/f7').set(fb(ANA, { texto: '' })), 'texto vazio');
  await assertFails(db.doc('feedback/f8').set(fb(ANA, { texto: 123 })), 'texto precisa ser texto');
  const { texto, ...semTexto } = fb(ANA);
  await assertFails(db.doc('feedback/f9').set(semTexto), 'sem o texto');
  await assertFails(db.doc('feedback/f10').set(fb(ANA, { nome: 'n'.repeat(101) })), 'nome limitado');
  await assertFails(db.doc('feedback/f1').get(), 'quem enviou não lê de volta');
  await assertFails(db.collection('feedback').get(), 'usuário comum não lista');
  await assertFails(db.doc('feedback/f1').set(fb(ANA, { texto: 'alterado' })), 'não altera depois');
  await assertFails(db.doc('feedback/f1').delete(), 'quem enviou não apaga');
  await assertFails(dbOf(null).doc('feedback/f11').set(fb(ANA)), 'sem login não envia');
  const adm = dbOf(ADM);
  await assertSucceeds(adm.collection('feedback').get(), 'administrador lista');
  await assertFails(adm.doc('feedback/f1').set(fb(ANA, { texto: 'mexido' })), 'nem o administrador altera');
  await assertSucceeds(adm.doc('feedback/f1').delete(), 'administrador marca como lido (apaga)');
});
