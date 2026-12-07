/* E-mail do relatório do CI e histórico das últimas 5 execuções (tools/ci/email.js): sem rede, com dados inventados. */
const test = require('node:test');
const assert = require('node:assert/strict');
const e = require('../tools/ci/email');

const OK = { smoke: 'success', testes: 'success', e2e: 'success', nuvem: 'success', publicar: 'success', conferir: 'success' };

test('assunto diz o projeto, o ambiente e o resultado, como o dono pediu', () => {
  assert.equal(e.assunto('dev', true), '✅ Projeto Gerenciamento Orçamento - DEV - PASSOU');
  assert.equal(e.assunto('dev', false), '❌ Projeto Gerenciamento Orçamento - DEV - FALHOU');
  assert.equal(e.assunto('main', true), '✅ Projeto Gerenciamento Orçamento - PROD - PASSOU');
  assert.equal(e.assunto('main', false), '❌ Projeto Gerenciamento Orçamento - PROD - FALHOU');
});

test('PASSOU só quando todas as etapas passaram; qualquer falha ou etapa que não terminou é FALHOU', () => {
  assert.equal(e.situacao(OK).passou, true);
  const smoke = e.situacao({ ...OK, smoke: 'failure', testes: 'skipped', e2e: 'skipped', nuvem: 'skipped', publicar: 'skipped', conferir: 'skipped' });
  assert.equal(smoke.passou, false);
  assert.match(smoke.motivo, /rodada rápida.*barrado.*completa não rodou/i);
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

test('tempo de cada etapa e total vêm dos jobs do GitHub; etapa pulada e o próprio aviso não contam', () => {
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

test('compara com a média das execuções anteriores que passaram: mais lento/mais rápido, por etapa e por cenário', () => {
  const h = [
    { run: '1', passou: true, total: 100, etapas: { e2e: 50 }, tempos: { 'e2e|A': 2000, 'e2e|B': 4000, 'e2e|C': 1000 } },
    { run: '2', passou: false, total: 10, etapas: { smoke: 10 }, tempos: {} },
    { run: '3', passou: true, total: 100, etapas: { e2e: 70 }, tempos: { 'e2e|A': 2000, 'e2e|B': 4000, 'e2e|C': 1100 } },
  ];
  const atual = { run: '4', total: 150, etapas: { e2e: 90 }, tempos: { 'e2e|A': 4000, 'e2e|B': 4100, 'e2e|C': 1400 } };
  const c = e.comparar([...h, atual], atual);
  assert.equal(c.totalAntes, 100, 'a execução barrada no smoke (curta) não entra na média');
  assert.equal(Math.round(c.pct), 50);
  assert.equal(c.etapasAntes.e2e, 60);
  assert.deepEqual(c.mudaram.map(m => m.chave), ['e2e|A'], 'B mudou pouco; C é rápido demais para comparar (barulho)');
  assert.equal(Math.round(c.mudaram[0].pct), 100);
});

function dados(extra = {}) {
  const cenarios = [{ fonte: 'e2e', nome: 'Lançar <script>', ok: true, ms: 3000 }, { fonte: 'smoke', nome: 'Criar conta', ok: false, ms: 2000, funcionalidade: 'Conta' }];
  const atual = e.entradaHistorico({ run: '9', sha: 'abcdef1234', data: '2026-12-07T01:00:00Z', passou: false, tempos: { total: 200, etapas: { smoke: 60 } }, cenarios });
  return {
    branch: 'dev', sha: 'abcdef1234', repo: 'Dono/proj', runUrl: 'https://github.com/Dono/proj/actions/runs/9', data: '2026-12-07T01:00:00Z',
    jobs: { ...OK, smoke: 'failure', testes: 'skipped', e2e: 'skipped', nuvem: 'skipped', publicar: 'skipped', conferir: 'skipped' }, cenarios,
    historico: [{ run: '8', sha: 'x', data: '2026-12-06T01:00:00Z', passou: true, total: 300, etapas: { smoke: 50 }, aprovados: 2, cenarios: 2, tempos: {} }, atual], atual,
    falhas: [{ chave: 'Criar conta', fonte: 'smoke', funcionalidade: 'Conta' }], issues: { 'Criar conta': { numero: 42, url: 'https://github.com/Dono/proj/issues/42', nova: true } },
    commits: [{ sha: '1234567abc', titulo: 'Botão novo <b>', url: 'https://github.com/Dono/proj/commit/1234567abc' }],
    links: { zips: [{ nome: 'rodada rápida', url: 'https://x/smoke.zip' }] }, ...extra,
  };
}

test('o e-mail traz KPIs, gráficos do histórico, falhas com link da issue e do quadro, commits e evidências', () => {
  const m = e.montarEmail(dados());
  assert.equal(m.assunto, '❌ Projeto Gerenciamento Orçamento - DEV - FALHOU');
  for (const t of ['Cenários aprovados', '1 de 2', 'Tempo total', 'Tempo total das últimas execuções', 'Cenários aprovados nas últimas execuções', 'Tempo de cada etapa',
    'O que falhou', 'https://github.com/Dono/proj/issues/42', 'issue #42 (nova)', 'Abrir o quadro (Kanban) de bugs', 'label%3Abug',
    'O que está neste pacote', '1234567', 'https://x/smoke.zip', 'Ver esta execução no GitHub', 'horário de Brasília', '22:00']) assert.ok(m.html.includes(t), t);
  assert.ok(!m.html.includes('<script>') && !m.html.includes('<b>'), 'texto de cenário e de commit é escapado (nada vira código no e-mail)');
  assert.ok(m.html.includes('Lançar &lt;script&gt;'));
  assert.doesNotMatch(m.html, /<script|<style|javascript:/i, 'e-mail só com HTML simples e estilos na própria tag');
  assert.match(m.texto, /Criar conta → #42/);
});

test('e-mail de sucesso não mostra seção de falhas e aponta o relatório publicado', () => {
  const d = dados();
  const m = e.montarEmail({ ...d, jobs: OK, cenarios: d.cenarios.map(c => ({ ...c, ok: true })), falhas: [], issues: {}, links: { relatorio: 'https://site/relatorio/dev/' } });
  assert.equal(m.passou, true);
  assert.doesNotMatch(m.html, /O que falhou/);
  assert.ok(m.html.includes('https://site/relatorio/dev/'));
});

test('formatos de tempo em português', () => {
  assert.equal(e.fmtDur(45), '45 s');
  assert.equal(e.fmtDur(125), '2 min 5 s');
  assert.equal(e.fmtDur(120), '2 min');
  assert.equal(e.fmtDur(null), '—');
  assert.equal(e.fmtMs(1500), '1,5 s');
  assert.equal(e.fmtMs(300), '300 ms');
});
