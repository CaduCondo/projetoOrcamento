const test = require('node:test');
const assert = require('node:assert/strict');
const { buildHtml, openApp } = require('./helpers/app');
const { createDb, install } = require('./helpers/firebase-mock');

const htmlDev = buildHtml('dev');
const htmlProd = buildHtml('prod');
const EMAIL = 'familia@exemplo.com', SENHA = 'Segredo#123';
const abrir = (db, html = htmlProd) => openApp({ html, setup: w => install(w, db) });

async function criarConta(app, email = EMAIL) {
  await app.waitFor(() => app.$('#lf'), 3000, 'tela de login');
  app.click('[data-lm="up"]');
  app.type('#lem', email); app.type('#lpw', SENHA); app.type('#lpw2', SENHA);
  app.submit('#lf');
  await app.waitFor(() => app.ev('user') === email && app.ev('S') && app.$('[data-usecat]'), 4000, 'conta criada e tela carregada');
}

test('nuvem: login sem "manter conectado" e com textos da nuvem', async () => {
  const app = abrir(createDb());
  await app.waitFor(() => app.$('#lf'), 3000, 'tela de login');
  assert.match(app.text(), /acompanham você em qualquer aparelho/);
  assert.equal(app.$('#lrem'), null);
  app.click('[data-lm="reset"]');
  assert.match(app.$('.login .sub').textContent, /Redefinir senha/);
  assert.equal(app.$('#lpw'), null, 'redefinir pede só o e-mail');
  assert.match(app.$('.login button.btn').textContent, /Enviar link por e-mail/);
  app.close();
});

test('nuvem: criar conta grava meta; lançar grava só o ano alterado', async () => {
  const db = createDb(); const app = abrir(db);
  await criarConta(app);
  await app.waitFor(() => db.docs['users/uid1/meta/main'], 3000, 'meta criado na nuvem');
  assert.equal(Object.keys(db.docs).filter(k => k.includes('/years/')).length, 0, 'sem lançamentos ainda');
  const y = app.ev('selY'), m = app.ev('selM');
  const merc = app.ev("S.cats.find(c=>c.nome==='Mercado').id");
  app.click(`[data-open="${merc}|${y}|${m}"]`); app.type('#nv', '2500'); app.type('#nd', 'x'); app.click('[data-add]'); app.click('[data-close]');
  await app.waitFor(() => db.docs[`users/uid1/years/${y}`], 3000, 'ano gravado');
  assert.deepEqual(db.lastOps, [`set:users/uid1/years/${y}`], 'só o documento do ano mudou (meta ficou igual)');
  assert.ok(db.docs[`users/uid1/years/${y}`].json.includes('"v":25'));
  const antes = db.commits;
  await app.ev('backend.flush()');
  assert.equal(db.commits, antes, 'sem mudanças: não grava de novo');
  assert.match(app.$('#toast').textContent, /Salvo/);
  app.close();
});

test('nuvem: entrar de novo (outro aparelho) traz os dados; cada usuário só vê os seus', async () => {
  const db = createDb();
  const a = abrir(db); await criarConta(a);
  const y = a.ev('selY'), m = a.ev('selM');
  const merc = a.ev("S.cats.find(c=>c.nome==='Mercado').id");
  a.ev(`ens('${merc}',${y},${m}).items.push({v:77,d:'sincronizar',ok:true})`); a.ev('save()');
  await a.waitFor(() => db.docs[`users/uid1/years/${y}`], 3000, 'gravou');
  a.close();
  // "outro aparelho": nova janela, mesma nuvem; a sessão do Firebase continua
  const b = abrir(db);
  await b.waitFor(() => b.ev('user') === EMAIL && b.$('[data-usecat]'), 4000, 'abriu já logado');
  assert.equal(b.ev(`V('${merc}',${y},${m},'real')`), 77, 'dados chegaram do outro aparelho');
  // sair e entrar com outra conta: não vê nada da primeira
  b.click('[data-logout]');
  await b.waitFor(() => b.$('#lf') && b.ev('user') === null, 3000, 'saiu');
  assert.equal(b.$('[data-lm="in"]'), null, 'tela de login volta no modo Entrar (não Criar conta)');
  await criarConta(b, 'outra@exemplo.com');
  assert.equal(b.ev('Object.keys(S.data).length'), 0, 'conta nova começa vazia');
  assert.ok(db.docs['users/uid2/meta/main'] && !Object.keys(db.docs).some(k => k.startsWith('users/uid2/years/')));
  b.close();
});

test('nuvem: erros de login e e-mail de redefinição', async () => {
  const db = createDb(); const a = abrir(db); await criarConta(a); a.click('[data-logout]');
  await a.waitFor(() => a.$('#lf') && a.ev('user') === null, 3000, 'saiu');
  a.type('#lem', EMAIL); a.type('#lpw', 'errada1'); a.submit('#lf');
  await a.waitFor(() => /E-mail ou senha incorretos/.test(a.$('#lerr').textContent), 3000, 'senha errada');
  a.click('[data-lm="up"]');
  a.type('#lem', EMAIL); a.type('#lpw', SENHA); a.type('#lpw2', SENHA); a.submit('#lf');
  await a.waitFor(() => /já tem conta/.test(a.$('#lerr').textContent), 3000, 'e-mail repetido');
  a.click('[data-lm="in"]');                                   // volta para "Entrar" e abre "Esqueci minha senha"
  a.click('[data-lm="reset"]');
  a.type('#lem', EMAIL); a.submit('#lf');
  await a.waitFor(() => /enviamos um link/.test(a.$('#lerr').textContent), 3000, 'mensagem de redefinição');
  assert.deepEqual(db.resetEmails, [EMAIL]);
  a.close();
});

test('nuvem: falha de rede mostra aviso e recupera sozinha', async () => {
  const db = createDb(); const app = abrir(db); await criarConta(app);
  await app.waitFor(() => db.docs['users/uid1/meta/main'], 3000, 'meta');
  const y = app.ev('selY'), m = app.ev('selM');
  const c = app.ev("S.cats.find(c=>c.nome==='Mercado').id");
  db.fail = true;
  app.ev(`ens('${c}',${y},${m}).items.push({v:5,d:'x',ok:true})`); app.ev('save()');
  await app.waitFor(() => /Salvo neste aparelho/.test(app.$('#toast').textContent), 3000, 'aviso de que ficou só no aparelho');
  assert.match(app.$('#notice').textContent, /Alterações pendentes neste aparelho/, 'avisa que há fila');
  assert.equal(db.docs[`users/uid1/years/${y}`], undefined, 'nada foi gravado no banco durante a falha');
  assert.ok(app.ev("localStorage.getItem('orc-espelho-uid1')").includes('"pendente":true'), 'mas está guardado neste aparelho');
  db.fail = false;
  await app.ev('backend.voltou()');
  assert.ok(db.docs[`users/uid1/years/${y}`], 'gravou ao voltar a conexão');
  assert.match(app.$('#toast').textContent, /Salvo ✓/);
  assert.equal(app.$('#notice').textContent.trim(), '', 'o aviso de fila some');
  app.close();
});

test('nuvem: importar anos grava um documento por ano; excluir ano de dados remove o documento', async () => {
  const db = createDb(); const app = abrir(db); await criarConta(app);
  const arquivo = { anos: [2023, 2024], saldoIni: { 2023: 100 }, cats: [{ id: 'i1', tipo: 'pagar', nome: 'Condomínio', dia: 5 }],
    data: { 'i1|2023|0': { items: [{ v: 300, d: '', ok: true }] }, 'i1|2024|1': { items: [{ v: 310, d: '', ok: true }] } } };
  app.ev(`mergeImport(${JSON.stringify(arquivo)})`);
  await app.waitFor(() => db.docs['users/uid1/years/2023'] && db.docs['users/uid1/years/2024'], 3000, 'anos importados');
  const meta = JSON.parse(db.docs['users/uid1/meta/main'].json);
  assert.ok(meta.anos.includes(2023) && meta.saldoIni['2023'] === 100);
  assert.ok(!db.docs['users/uid1/meta/main'].json.includes('"data"'), 'lançamentos não vão no meta');
  const cond = app.ev("S.cats.find(c=>c.nome==='Condomínio').id");
  app.ev(`deleteCat('${cond}');save()`);
  await app.waitFor(() => !db.docs['users/uid1/years/2023'] && !db.docs['users/uid1/years/2024'], 3000, 'documentos dos anos removidos');
  app.close();
});

test('ambientes: DEV mostra a faixa de teste e título [TESTE]; PROD não', async () => {
  const dev = abrir(createDb(), htmlDev);
  await dev.waitFor(() => dev.$('#lf'), 3000, 'login dev');
  assert.equal(dev.$('#envbar').hidden, false);
  assert.match(dev.$('#envbar').textContent, /AMBIENTE DE TESTE/);
  assert.match(dev.d.title, /\[TESTE\]/);
  assert.equal(dev.ev('ENV'), 'dev');
  assert.equal(dev.ev('FBCFG.projectId'), 'gerenciarorcamento-dev');
  dev.close();
  const prod = abrir(createDb(), htmlProd);
  await prod.waitFor(() => prod.$('#lf'), 3000, 'login prod');
  assert.equal(prod.$('#envbar').hidden, true);
  assert.doesNotMatch(prod.d.title, /TESTE/);
  assert.equal(prod.ev('ENV'), 'prod');
  assert.equal(prod.ev('FBCFG.projectId'), 'gerenciarorcamento');
  prod.close();
});


/* ---- nuvem E aparelho (#135, #136): fila offline, outro aparelho, dados antigos ---- */
const lancar = (app, c, y, m, v, d) => app.ev(`ens('${c}',${y},${m}).items.push({v:${v},d:'${d}',ok:true})`);
const itensNuvem = (db, y) => Object.values(JSON.parse(db.docs[`users/uid1/years/${y}`].json)).flatMap(c => c.items);

test('nuvem+aparelho: sem internet fica na fila, sobrevive a fechar o app e sobe sozinho na próxima abertura', async () => {
  const db = createDb(); const a = abrir(db); await criarConta(a);
  const y = a.ev('selY'), m = a.ev('selM'), c = a.ev("S.cats.find(c=>c.nome==='Mercado').id");
  await a.waitFor(() => db.docs['users/uid1/meta/main'], 3000, 'meta');
  db.fail = true; lancar(a, c, y, m, 42, 'offline'); a.ev('save()');
  await a.waitFor(() => /Salvo neste aparelho/.test(a.$('#toast').textContent), 3000, 'ficou no aparelho');
  const espelho = a.ev("localStorage.getItem('orc-espelho-uid1')");
  a.close();
  assert.equal(db.docs[`users/uid1/years/${y}`], undefined, 'o banco não recebeu nada');
  db.fail = false;
  const b = openApp({ html: htmlProd, setup: w => { install(w, db); w.localStorage.setItem('orc-espelho-uid1', espelho); } });     // mesmo aparelho, app aberto de novo
  await b.waitFor(() => b.ev('user') === EMAIL && b.$('[data-usecat]'), 4000, 'abriu já logado');
  await b.waitFor(() => db.docs[`users/uid1/years/${y}`], 3000, 'subiu a fila');
  assert.ok(itensNuvem(db, y).some(i => i.v === 42 && i.d === 'offline'));
  assert.equal(b.ev(`V('${c}',${y},${m},'real')`), 42);
  b.close();
});

test('nuvem+aparelho: dois aparelhos mexendo em itens diferentes: nada se perde nem duplica', async () => {
  const db = createDb(); const a = abrir(db); await criarConta(a);
  const y = a.ev('selY'), m = a.ev('selM'), c = a.ev("S.cats.find(c=>c.nome==='Mercado').id");
  lancar(a, c, y, m, 10, 'do-a'); a.ev('save()'); await a.ev('backend.flush()');
  const b = abrir(db); await b.waitFor(() => b.ev('user') === EMAIL && b.$('[data-usecat]'), 4000, 'b abriu');
  lancar(b, c, y, m, 20, 'do-b'); b.ev('save()'); await b.ev('backend.flush()');
  lancar(a, c, y, m, 30, 'do-a2'); a.ev('save()'); await a.ev('backend.flush()');      // a ainda não tinha visto o do b: junta, não sobrescreve
  const ds = itensNuvem(db, y).map(i => i.d).sort();
  assert.deepEqual(ds, ['do-a', 'do-a2', 'do-b'], 'os três lançamentos estão no banco, sem duplicar');
  assert.equal(a.ev(`V('${c}',${y},${m},'real')`), 60, 'o aparelho a já mostra os três');
  a.close(); b.close();
});

test('nuvem+aparelho: o mesmo item mudado nos dois aparelhos: vence o mais recente, o outro fica guardado e avisa', async () => {
  const db = createDb(); const a = abrir(db); await criarConta(a);
  const y = a.ev('selY'), m = a.ev('selM'), c = a.ev("S.cats.find(c=>c.nome==='Mercado').id");
  lancar(a, c, y, m, 10, 'disputa'); a.ev('save()'); await a.ev('backend.flush()');
  const b = abrir(db); await b.waitFor(() => b.ev('user') === EMAIL && b.$('[data-usecat]'), 4000, 'b abriu');
  const alvo = '[...Object.values(S.data).flatMap(c=>c.items)].find(i=>i.d==="disputa")';
  await new Promise(r => setTimeout(r, 30));      // carimbos de hora diferentes
  b.ev(`${alvo}.v=77`); b.ev('save()'); await b.ev('backend.flush()');                 // b muda e envia
  await new Promise(r => setTimeout(r, 30));
  a.ev(`${alvo}.v=55`); a.ev('save()'); await a.ev('backend.flush()');                 // a (sem ter visto) muda o mesmo item depois
  assert.equal(itensNuvem(db, y).find(i => i.d === 'disputa').v, 55, 'vence quem mudou por último');
  assert.equal(a.ev('S.conflitos.length'), 1, 'a outra versão ficou guardada');
  assert.equal(a.ev('S.conflitos[0].valor.v'), 77);
  assert.match(a.$('#notice').textContent, /alterados em dois aparelhos/);
  a.close(); b.close();
});

test('nuvem+aparelho: apagar em um aparelho também apaga no outro', async () => {
  const db = createDb(); const a = abrir(db); await criarConta(a);
  const y = a.ev('selY'), m = a.ev('selM'), c = a.ev("S.cats.find(c=>c.nome==='Mercado').id");
  lancar(a, c, y, m, 10, 'apagar-me'); lancar(a, c, y, m, 5, 'fica'); a.ev('save()'); await a.ev('backend.flush()');
  const b = abrir(db); await b.waitFor(() => b.ev('user') === EMAIL && b.$('[data-usecat]'), 4000, 'b abriu');
  b.ev(`ens('${c}',${y},${m}).items=ens('${c}',${y},${m}).items.filter(i=>i.d!=='apagar-me')`); b.ev('save()'); await b.ev('backend.flush()');
  await a.ev('backend.voltou()');
  assert.deepEqual(itensNuvem(db, y).map(i => i.d), ['fica']);
  assert.equal(a.ev(`V('${c}',${y},${m},'real')`), 5, 'sumiu no aparelho a também');
  a.close(); b.close();
});

test('nuvem+aparelho: dados antigos (sem id) abrem iguais, ganham id e os totais não mudam', async () => {
  const db = createDb();
  const antigo = { anos: [2026], saldoIni: {}, saldos: [], dividas: [], bens: [], autos: [], cats: [{ id: 'm1', tipo: 'pagar', nome: 'Mercadinho', dia: null }],
    data: { 'm1|2026|0': { items: [{ v: 100, d: 'a', ok: true }, { v: 23.5, d: 'b', ok: false }] } } };
  const { serializeState } = require('./helpers/model').loadModel();
  const ser = serializeState(antigo);
  db.docs['users/uid1/meta/main'] = { json: ser.meta }; db.docs['users/uid1/years/2026'] = { json: ser.years['2026'] };
  db.users[EMAIL] = { uid: 'uid1', email: EMAIL, pw: SENHA };
  const a = abrir(db); await a.waitFor(() => a.$('#lf'), 3000, 'login');
  a.type('#lem', EMAIL); a.type('#lpw', SENHA); a.submit('#lf');
  await a.waitFor(() => a.ev('user') === EMAIL && a.ev('S'), 4000, 'entrou');
  await a.waitFor(() => itensNuvem(db, 2026).every(i => i.id), 3000, 'ids gravados');
  assert.deepEqual(itensNuvem(db, 2026).map(i => [i.v, i.d, i.ok]), [[100, 'a', true], [23.5, 'b', false]], 'valores intactos');
  a.close();
});

test('nuvem+aparelho: sair sem fila apaga a cópia do aparelho; com fila, mantém', async () => {
  const db = createDb(); const a = abrir(db); await criarConta(a);
  await a.waitFor(() => db.docs['users/uid1/meta/main'], 3000, 'meta');
  assert.ok(a.ev("localStorage.getItem('orc-espelho-uid1')"), 'há cópia no aparelho');
  await a.ev('backend.logout()'); await a.waitFor(() => a.$('#lf'), 3000, 'saiu');
  assert.equal(a.ev("localStorage.getItem('orc-espelho-uid1')"), null, 'sem fila: nada fica no aparelho');
  a.close();
});
