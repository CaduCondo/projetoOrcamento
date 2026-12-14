/* Rodada rápida (smoke + sanity) — tools/ci/smoke.js: quais cenários entram, a partir dos arquivos que o pacote mexeu. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const s = require('../tools/ci/smoke');

const cenarios = s.lerCenarios();

test('o smoke tem os caminhos que não podem quebrar (conta, lançar pago e previsto, categoria, importar, backup)', () => {
  const smoke = cenarios.filter(c => c.marcas.includes('@smoke')).map(c => c.titulo);
  assert.ok(smoke.length >= 5 && smoke.length <= 10, `smoke enxuto: ${smoke.length} cenários`);
  for (const t of [/Criar a conta/, /senha errada/, /já pago soma no total pago/, /só previsto não entra/, /Criar uma categoria/, /Importar o extrato/, /backup/]) assert.ok(smoke.some(x => t.test(x)), String(t));
});

test('cada tela (.feature) tem marca de área e exatamente um cenário @principal (o caminho do sanity)', () => {
  const pasta = path.join(__dirname, '..', 'e2e', 'features');
  for (const arq of fs.readdirSync(pasta).filter(f => f.endsWith('.feature'))) {
    const doArq = cenarios.filter(c => c.arquivo === arq);
    assert.ok(doArq.length, arq);
    const area = doArq[0].marcas.find(m => !['@smoke', '@principal'].includes(m));
    assert.ok(area, `${arq} sem marca de área (ex.: @mes)`);
    assert.ok(doArq.every(c => c.marcas.includes(area)), `${arq}: a marca de área vale para todos os cenários`);
    assert.equal(doArq.filter(c => c.marcas.includes('@principal')).length, 1, `${arq}: um @principal`);
  }
});

test('só documentação, testes de lógica ou ferramentas mudaram: só o smoke', () => {
  assert.equal(s.expressao(s.areasMexidas(['docs/TESTES.md', 'tests/model.test.js', 'tools/ci/relatar.js']), cenarios), '@smoke');
});

test('mexeu numa tela: smoke + o principal daquela tela', () => {
  const expr = s.expressao(s.areasMexidas(['src/js/50-view-month.js', 'e2e/features/14-feedback.feature']), cenarios);
  assert.equal(expr, '@smoke or (@principal and (@feedback or @mes))');
  const n = s.contar(expr, cenarios), smoke = s.contar('@smoke', cenarios);
  assert.equal(n, smoke + 1, 'o principal do mês já está no smoke; entra só o do feedback');
});

test('mexeu no coração do app (ou num arquivo de código que ninguém mapeou): sanity de todas as telas', () => {
  for (const arq of ['src/js/70-events.js', 'src/index.html', 'build.py', 'e2e/steps/comum.steps.js', 'src/js/88-arquivo-novo.js'])
    assert.equal(s.expressao(s.areasMexidas([arq]), cenarios), '@smoke or @principal', arq);
});

test('todos os arquivos de código do app estão no mapa ou caem em "todas as telas" (nenhum fica sem teste)', () => {
  const pasta = path.join(__dirname, '..', 'src', 'js');
  for (const f of fs.readdirSync(pasta)) assert.ok(s.areasMexidas([`src/js/${f}`]).length > 0, f);
});

test('a rodada rápida inteira (smoke + todos os principais) cabe com folga: no máximo 30 cenários', () => {
  assert.ok(s.contar('@smoke or @principal', cenarios) <= 30);
});

test('o Playwright limita a rodada rápida a 5 minutos e grava em pastas próprias', () => {
  const cfg = fs.readFileSync(path.join(__dirname, '..', 'playwright.config.js'), 'utf8');
  assert.match(cfg, /globalTimeout: 5 \* 60_000/);
  assert.match(cfg, /tags: TAGS/);
  assert.match(cfg, /resultado\$\{SUF\}\.json/);
});

test('a 2ª rodada (sanity) roda só os principais das telas mexidas que o smoke ainda não rodou', () => {
  assert.equal(s.sanityDe('@smoke'), null, 'nada mexido fora do smoke: não há 2ª rodada');
  const san = s.sanityDe('@smoke or (@principal and (@feedback or @mes))');
  assert.equal(san, '((@principal and (@feedback or @mes))) and not @smoke');
  assert.equal(s.contar(san, cenarios), 1, 'o principal do mês já está no smoke; sobra só o do feedback');
  assert.equal(s.contar('@smoke', cenarios) + s.contar(s.sanityDe('@smoke or @principal'), cenarios), s.contar('@smoke or @principal', cenarios), 'as duas rodadas juntas = smoke + todos os principais, sem repetir');
});
