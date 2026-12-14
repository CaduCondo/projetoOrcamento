/* E-mail do relatório do CI (layout igual ao do CI do D'Uvo) e histórico das últimas 5 execuções (tools/ci/email.js).
   Sem rede, com dados inventados. O envio pelo Resend (tools/ci/enviar-email.js) também é conferido aqui, sem enviar nada. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const e = require('../tools/ci/email');

const OK = { smoke: 'success', testes: 'success', e2e: 'success', nuvem: 'success', publicar: 'success', conferir: 'success' };
const BARRADO = { smoke: 'failure', testes: 'skipped', e2e: 'skipped', nuvem: 'skipped', publicar: 'skipped', conferir: 'skipped' };

test('assunto diz o projeto, o ambiente e o resultado, como o dono pediu', () => {
  assert.equal(e.assunto('dev', true), '✅ Projeto Gerenciamento Orçamento - DEV - PASSOU');
  assert.equal(e.assunto('dev', false), '❌ Projeto Gerenciamento Orçamento - DEV - FALHOU');
  assert.equal(e.assunto('main', true), '✅ Projeto Gerenciamento Orçamento - PROD - PASSOU');
  assert.equal(e.assunto('main', false), '❌ Projeto Gerenciamento Orçamento - PROD - FALHOU');
});

test('PASSOU só quando todas as etapas passaram; qualquer falha ou etapa que não terminou é FALHOU', () => {
  assert.equal(e.situacao(OK).passou, true);
  assert.match(e.situacao(OK).motivo, /Pacote aprovado/);
  const smoke = e.situacao(BARRADO);
  assert.equal(smoke.passou, false);
  assert.match(smoke.motivo, /barrado na rodada rápida.*completa não rodou/i);
  for (const k of ['testes', 'e2e', 'nuvem', 'publicar', 'conferir']) assert.equal(e.situacao({ ...OK, [k]: 'failure' }).passou, false, k);
  assert.equal(e.situacao({ ...OK, conferir: 'skipped' }).passou, false, 'conferência no ar que não rodou não pode virar PASSOU');
  assert.match(e.situacao({ ...OK, publicar: 'failure', conferir: 'skipped' }).motivo, /publicação/);
});

test('histórico guarda só as últimas 5: ao guardar a 6ª, a mais antiga sai', () => {
  let h = [];
  for (let i = 1; i <= 6; i++) h = e.guardarNoHistorico(h, { run: String(i) });
  assert.deepEqual(h.map(x => x.run), ['2', '3', '4', '5', '6']);
  assert.equal(e.guardarNoHistorico(h, { run: '6', novo: true }).length, 5, 'a mesma execução rodada de novo não duplica');
  assert.equal(e.guardarNoHistorico(null, { run: '1' }).length, 1, 'histórico vazio ou estragado começa do zero');
});

test('tempo de cada etapa e do CI vêm dos jobs do GitHub; etapa pulada e o próprio aviso não contam', () => {
  const jobs = [
    { name: 'Rodada rápida (smoke + sanity)', started_at: '2026-12-07T01:00:00Z', completed_at: '2026-12-07T01:01:00Z', conclusion: 'success' },
    { name: 'Testes de ponta a ponta (Chrome)', started_at: '2026-12-07T01:01:05Z', completed_at: '2026-12-07T01:03:05Z', conclusion: 'success' },
    { name: 'Publicar site', started_at: '2026-12-07T01:03:10Z', completed_at: '2026-12-07T01:03:10Z', conclusion: 'skipped' },
    { name: 'Avisar o resultado (issues e e-mail)', started_at: '2026-12-07T01:04:00Z', completed_at: null, conclusion: null },
  ];
  const d = e.duracoes(jobs, '2026-12-07T01:09:00Z');
  assert.deepEqual(d.etapas, { smoke: 60, e2e: 120 });
  assert.equal(d.total, 185);
});

test('compara com a RODADA ANTERIOR: tempo do CI, 10 mais lentos, os que mais ficaram lentos e rápidos', () => {
  const tempos = (n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`e2e|C${i}`, f(i)]));
  const h = [
    { run: '1', total: 100, tempos: tempos(12, () => 99_999) },                   // mais velha: não é a "anterior"
    { run: '2', total: 200, tempos: { ...tempos(12, i => 1000 + i * 1000), 'e2e|Novo': undefined } },
  ];
  const atual = { run: '3', total: 230, tempos: { ...tempos(12, i => 1000 + i * 1000), 'e2e|C0': 3000, 'e2e|C11': 9000, 'e2e|C5': 6200, 'e2e|Novo': 4000 } };
  const c = e.comparar([...h, atual], atual);
  assert.equal(c.anterior.run, '2');
  assert.equal(c.total.seg, 30);
  assert.equal(Math.round(c.total.pct), 15);
  assert.equal(c.lentos.length, 10, 'no máximo 10');
  assert.equal(c.lentos[0].chave, 'e2e|C10', 'do mais lento para o mais rápido');
  assert.deepEqual(c.ficaramLentos.map(x => x.chave), ['e2e|C0'], 'C5 mudou só 200 ms (igual); cenário novo não tem com o que comparar');
  assert.deepEqual(c.ficaramRapidos.map(x => x.chave), ['e2e|C11']);
});

test('diferença escrita como no e-mail do D\'Uvo: ▲ vermelho mais lento, ▼ verde mais rápido, = igual', () => {
  assert.match(e.difTexto({ seg: 151, pct: 6.2 }), /▲ \+2min 31s \(\+6%\)/);
  assert.match(e.difTexto({ seg: -4700, pct: -25 }, false), /▼ -4\.7s \(-25%\)/);
  assert.match(e.difTexto({ seg: 200, pct: 3 }, false), /= igual/);
  assert.match(e.difTexto(null), /sem rodada anterior/);
});

test('rodadas na ordem: 1ª Smoke, 2ª Sanity, Sistema completo e pós-deploy; barrado no smoke, as outras dizem por que não rodaram', () => {
  const brutos = [{ fonte: 'smoke', ok: true }, { fonte: 'smoke', ok: false }, { fonte: 'sanity', ok: true }];
  const r = e.montarRodadas({ brutos, segundos: { smoke: 64, sanity: 20 }, jobs: BARRADO, tempos: { etapas: {} }, branch: 'dev' });
  assert.deepEqual(r.map(x => x.rotulo), ['1ª rodada - Smoke', '2ª rodada - Sanity (telas mexidas)', '2ª rodada - Sistema completo', 'Site do DEV no ar (pós-deploy)']);
  assert.deepEqual(r.map(x => [x.passaram, x.total, x.resultado]), [[1, 2, 'failure'], [1, 1, 'success'], [0, 0, 'skipped'], [0, 0, 'skipped']]);
  assert.match(r[2].vazio, /barrado na rodada rápida/);
  assert.equal(e.montarRodadas({ brutos: [], jobs: OK, tempos: { etapas: {} }, branch: 'main' })[3].rotulo, 'Produção (pós-deploy)');
});

function dados(extra = {}) {
  const cenarios = [{ fonte: 'e2e', nome: 'Lançar <script>', ok: true, ms: 3000 }, { fonte: 'smoke', nome: 'Criar conta', ok: false, ms: 2000, funcionalidade: 'Conta' }];
  const atual = e.entradaHistorico({ run: '9', numero: 45, sha: 'abcdef1234', data: '2026-12-07T01:00:00Z', passou: false, tempos: { total: 200, etapas: { smoke: 60 } }, cenarios });
  return {
    branch: 'dev', sha: 'abcdef1234', repo: 'Dono/proj', runUrl: 'https://github.com/Dono/proj/actions/runs/9', runNumero: 45, data: '2026-12-07T01:00:00Z',
    jobs: BARRADO, cenarios, rodadas: e.montarRodadas({ brutos: cenarios, segundos: { smoke: 60 }, jobs: BARRADO, tempos: { etapas: {} }, branch: 'dev' }),
    historico: [{ run: '8', numero: 44, sha: 'x', data: '2026-12-06T01:00:00Z', passou: true, total: 300, etapas: { smoke: 50 }, aprovados: 2, cenarios: 2, tempos: { 'e2e|Lançar <script>': 1500 } }, atual], atual,
    falhas: [{ chave: 'Criar conta', fonte: 'smoke', funcionalidade: 'Conta' }], issues: { 'Criar conta': { numero: 42, url: 'https://github.com/Dono/proj/issues/42', nova: true } },
    commits: [{ sha: '1234567abc', titulo: 'Botão novo <b>', url: 'https://github.com/Dono/proj/commit/1234567abc' }],
    links: { zips: [{ nome: 'rodada rápida', url: 'https://x/smoke.zip' }] }, ...extra,
  };
}

test('o e-mail tem as mesmas partes do e-mail do D\'Uvo, falhas com link da issue e do Kanban, commits e evidências', () => {
  const m = e.montarEmail(dados());
  assert.equal(m.assunto, '❌ Projeto Gerenciamento Orçamento - DEV - FALHOU');
  for (const t of ['Rodada #45', 'branch <b>dev</b>', 'abcdef1', 'cenários', 'passaram', 'falharam', 'instáveis', 'sucesso', 'tempo do CI', 'Tempo do CI vs. rodada anterior',
    '🧪 Rodadas de teste', '1ª rodada - Smoke', '0/1 passaram', '2ª rodada - Sistema completo', 'barrado na rodada rápida',
    '📈 Últimas 2 rodadas (DEV)', '#44 · 05/12/2026, 22:00', 'Taxa de sucesso', '🐢 Os 2 cenários mais lentos', '⏫ Os que mais ficaram lentos', '▲ +1.5s (+100%)',
    '🐞 O que falhou (1)', 'https://github.com/Dono/proj/issues/42', 'issue #42 (nova)', 'Abrir o Kanban de bugs', 'label%3Abug',
    '📦 O que está neste pacote (1 commit)', '1234567', '📎 Evidências', 'https://x/smoke.zip', 'Ver a rodada no GitHub Actions',
    'Só a última rodada de uma sequência de pushes manda e-mail']) assert.ok(m.html.includes(t), t);
  assert.ok(!m.html.includes('<script>') && !m.html.includes('Botão novo <b>'), 'texto de cenário e de commit é escapado (nada vira código no e-mail)');
  assert.ok(m.html.includes('Lançar &lt;script&gt;'));
  assert.doesNotMatch(m.html, /<script|<style|javascript:/i, 'e-mail só com HTML simples e estilos na própria tag');
  assert.match(m.texto, /Criar conta → #42/);
});

test('e-mail de sucesso: cartão verde, sem seção de falhas, aponta o relatório com todos os cenários', () => {
  const d = dados();
  const m = e.montarEmail({ ...d, jobs: OK, cenarios: d.cenarios.map(c => ({ ...c, ok: true })), falhas: [], issues: {}, links: { relatorio: 'https://site/relatorio/dev/' } });
  assert.equal(m.passou, true);
  assert.match(m.html, /#dcfce7/);
  assert.doesNotMatch(m.html, /O que falhou/);
  assert.ok(m.html.includes('https://site/relatorio/dev/'));
  assert.ok(m.html.includes('Abrir o relatório com TODOS os cenários e suas evidências'));
});

test('formatos de tempo iguais aos do e-mail do D\'Uvo', () => {
  assert.equal(e.fmtDur(45), '45s');
  assert.equal(e.fmtDur(124), '2min 04s');
  assert.equal(e.fmtDur(2658), '44min 18s');
  assert.equal(e.fmtDur(null), '—');
  assert.equal(e.fmtMs(5700), '5.7s');
  assert.equal(e.fmtMs(31000), '31s');
});

test('envio pelo Resend: remetente do domínio verificado, assunto, HTML e texto; sem segredos não envia nem quebra', async () => {
  const { enviar, DE } = require('../tools/ci/enviar-email');
  assert.match(DE, /^Orçamento CI <noreply@duvoenterprise\.com\.br>$/, 'mesmo domínio já verificado no Resend do outro projeto');
  const email = { assunto: '✅ Projeto Gerenciamento Orçamento - DEV - PASSOU', html: '<p>oi</p>', texto: 'oi' };
  const pedidos = [];
  const buscar = async (url, op) => { pedidos.push({ url, op }); return { ok: true }; };
  assert.equal(await enviar(email, { chave: 're_x', paraTexto: 'a@exemplo.com, b@exemplo.com', buscar }), 'enviado');
  assert.equal(pedidos[0].url, 'https://api.resend.com/emails');
  assert.equal(pedidos[0].op.headers.Authorization, 'Bearer re_x');
  assert.deepEqual(JSON.parse(pedidos[0].op.body), { from: DE, to: ['a@exemplo.com', 'b@exemplo.com'], subject: email.assunto, html: '<p>oi</p>', text: 'oi' });
  assert.equal(await enviar(email, { chave: '', paraTexto: 'a@exemplo.com', buscar }), 'sem-configuracao');
  assert.equal(await enviar(email, { chave: 're_x', paraTexto: '', buscar }), 'sem-configuracao');
  assert.equal(pedidos.length, 1, 'sem chave ou sem destino, nada vai para a rede');
  assert.equal(await enviar(email, { chave: 're_x', paraTexto: 'a@exemplo.com', buscar: async () => ({ ok: false, status: 403, text: async () => 'não' }) }), 'recusado', 'recusa do Resend não derruba o CI');
  assert.equal(await enviar(email, { chave: 're_x', paraTexto: 'a@exemplo.com', buscar: async () => { throw new Error('rede'); } }), 'erro');
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'tools', 'ci', 'enviar-email.js'), 'utf8');
  assert.doesNotMatch(fonte, /@gmail\.com/, 'o e-mail do dono não fica no repositório (público)');
  const relatar = fs.readFileSync(path.join(__dirname, '..', 'tools', 'ci', 'relatar.js'), 'utf8');
  assert.match(relatar, /if \(ultima && env\.EMAIL_CONFIGURADO === '1'\) await enviar\(m\)/, 'só a última rodada do ciclo manda e-mail');
});

test('o e-mail mostra só as 3 últimas rodadas (o histórico guarda 5), e diferença menor que meio segundo é "igual"', () => {
  const d = dados();
  const velhas = [1, 2, 3].map(i => ({ ...d.historico[0], run: String(i), numero: 40 + i }));
  const m = e.montarEmail({ ...d, historico: [...velhas, ...d.historico] });
  assert.ok(m.html.includes('Últimas 3 rodadas'));
  assert.ok(!m.html.includes('#41 ·') && !m.html.includes('#42 ·') && m.html.includes('#43 ·') && m.html.includes('#44 ·') && m.html.includes('#45 ·'));
  const atual = { run: '3', total: 10, tempos: { 'e2e|R': 600 } };
  const c = e.comparar([{ run: '2', total: 10, tempos: { 'e2e|R': 300 } }, atual], atual);
  assert.deepEqual([c.ficaramLentos.length, c.ficaramRapidos.length], [0, 0], '+300 ms (+100%) num cenário rápido é barulho, não "ficou lento"');
});

test('rodada rápida cancelada (tempo esgotado antes dos testes) diz que é problema da máquina, não do app, e continua FALHOU', () => {
  const s = e.situacao({ smoke: 'cancelled', testes: 'skipped', e2e: 'skipped', nuvem: 'skipped', publicar: 'skipped', conferir: 'skipped' });
  assert.equal(s.passou, false, 'nunca vira PASSOU sem teste rodado');
  assert.match(s.motivo, /^Os testes não chegaram a rodar/);
  assert.match(s.motivo, /não é defeito do app/);
  assert.match(s.motivo, /nada foi publicado/);
});

test('qualquer etapa cancelada (máquina travou) diz qual foi e que não é defeito do app, e continua FALHOU', () => {
  const s = e.situacao({ smoke: 'success', testes: 'success', e2e: 'success', nuvem: 'success', publicar: 'success', conferir: 'cancelled' });
  assert.equal(s.passou, false);
  assert.match(s.motivo, /^A máquina do GitHub passou do tempo em: Conferência no ar/);
  assert.match(s.motivo, /não é defeito do app/);
  assert.match(s.motivo, /site já foi publicado/, 'publicação deu certo: dizer isso');
  const r = e.situacao({ smoke: 'success', testes: 'success', e2e: 'cancelled', nuvem: 'success', publicar: 'skipped', conferir: 'skipped' });
  assert.match(r.motivo, /Ponta a ponta completo/);
  assert.match(r.motivo, /nada foi publicado/);
});

/* ---- pedido do dono em 14/12/2026: "não tem rodada anterior, mas teve" (o histórico da PROD estava vazio) ---- */
test('histórico com menos de 5 é completado das execuções anteriores do GitHub (só o tempo)', () => {
  const run = { id: 190, run_number: 190, head_sha: 'aaa111', updated_at: '2026-12-06T05:10:00Z', conclusion: 'success' };
  const jobs = [
    { name: 'Rodada rápida (smoke + sanity)', started_at: '2026-12-06T05:00:00Z', completed_at: '2026-12-06T05:01:00Z', conclusion: 'success' },
    { name: 'Publicar site', started_at: '2026-12-06T05:04:00Z', completed_at: '2026-12-06T05:05:00Z', conclusion: 'success' },
  ];
  const r = e.entradaRecuperada(run, jobs);
  assert.deepEqual([r.run, r.numero, r.sha, r.passou, r.total, r.cenarios, r.recuperada], ['190', 190, 'aaa111', true, 300, null, true]);
  assert.equal(e.entradaRecuperada({ ...run, conclusion: 'failure' }, jobs).passou, false);

  assert.equal(e.faltamNoHistorico([], '208'), 4, 'histórico vazio: faltam 4 (com a atual dá 5)');
  assert.equal(e.faltamNoHistorico([{ run: '208' }], '208'), 4, 'só a própria execução (reexecução)');
  assert.equal(e.faltamNoHistorico([{ run: '1' }, { run: '2' }, { run: '3' }, { run: '4' }, { run: '5' }], '208'), 0, 'DEV com as 5 gravadas: nada a recuperar');

  const execucoes = [209, 208, 207, 190, 183, 180, 177, 173].map(n => ({ id: n, run_number: n, conclusion: n === 207 ? 'cancelled' : 'success' }));
  assert.deepEqual(e.execucoesParaRecuperar(execucoes, [], 209, 4).map(x => x.run_number), [180, 183, 190, 208],
    'só as anteriores, sem as canceladas, as 4 mais novas (com a atual dá 5), da mais velha para a mais nova');
  assert.deepEqual(e.execucoesParaRecuperar(execucoes, [{ run: '208', numero: 208 }], 209, 3).map(x => x.run_number), [180, 183, 190],
    'PROD com a #208 gravada: completa com as mais velhas que ela, sem repetir');
});

test('com a rodada anterior recuperada, o e-mail compara o tempo e não mostra "0% (null/null)"', () => {
  const d = dados();
  const velha = { run: '7', numero: 43, sha: 'y', data: '2026-12-05T01:00:00Z', passou: true, total: 260, etapas: {}, aprovados: null, cenarios: null, tempos: {}, recuperada: true };
  const m = e.montarEmail({ ...d, historico: [velha, d.atual] });
  assert.ok(!m.html.includes('sem rodada anterior'), 'tinha rodada antes: compara');
  assert.match(m.html, /Tempo do CI vs\. rodada anterior: <span[^>]*>▼ -1min/);
  assert.ok(!m.html.includes('null'), 'nada de "null" no e-mail');
  assert.match(m.html, /#43 ·[\s\S]*?não registrado/, 'rodada antiga sem contagem de cenários diz isso');
});
