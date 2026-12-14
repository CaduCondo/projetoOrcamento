/* Regras do relato automático do CI (tools/ci/relatar.js): sem rede, com resultado.json inventado. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { lerCenarios, juntarCenarios, planejar, criarPodeFechar, corpoBug, tituloBug, issuesParaProducao, preCondicoes, massaDe, MAX_ISSUES_NOVAS, CHAVE_MUITAS } = require('../tools/ci/relatar');

const resultado = { suites: [{ title: '10-celular.feature.spec.js', suites: [{ title: 'Uso no celular', specs: [
  { title: 'A tela mês cabe', ok: true, tags: ['celular'], tests: [{ status: 'expected', results: [{ status: 'passed', duration: 1200, steps: [{ title: 'Dado que tenho uma conta nova e vazia', duration: 300 }] }] }] },
  { title: 'A tela ano cabe', ok: false, tests: [{ status: 'unexpected', results: [{ status: 'failed', duration: 3400, error: { message: '\u001b[31mExpected: 1\u001b[39m\nReceived: 9' },
    steps: [{ title: 'Before Hooks', duration: 5 }, { title: 'Dado que tenho uma conta nova e vazia', duration: 300 }, { title: 'E lancei "Aluguel" de "1.000,00"', duration: 100 }, { title: 'Quando abro a tela "Ano"', duration: 200 }, { title: 'Então a tela cabe', duration: 50, error: { message: '\u001b[31mExpected: 1\u001b[39m' } }],
    attachments: [{ name: 'screenshot', contentType: 'image/png', path: '/home/runner/work/p/p/test-results/x/test-failed-1.png' }, { name: 'trace', contentType: 'application/zip', path: '/t.zip' }] }] }] },
] }] }] };

test('lê cenários e separa os que reprovaram, sem códigos de cor no erro, com tempo, passos e fotos', () => {
  const c = lerCenarios(resultado, 'e2e');
  assert.equal(c.length, 2);
  assert.deepEqual(c.map(x => x.ok), [true, false]);
  assert.equal(c[1].funcionalidade, 'Uso no celular');
  assert.equal(c[1].erro, 'Expected: 1\nReceived: 9');
  assert.equal(c[1].ms, 3400);
  assert.deepEqual(c[1].passos.map(p => p.ok), [true, true, true, false], 'os ganchos internos (Before Hooks) não entram no passo a passo');
  assert.equal(c[1].passos[3].erro, 'Expected: 1');
  assert.deepEqual(c[1].fotos, ['/home/runner/work/p/p/test-results/x/test-failed-1.png'], 'só imagens são evidência visual');
  assert.equal(c[0].fonte, 'e2e');
});

test('mesmo cenário na rodada rápida e na completa conta uma vez; vale o que reprovou, e no empate o da completa', () => {
  const smoke = lerCenarios(resultado, 'smoke'), completa = lerCenarios(resultado, 'e2e').map(c => ({ ...c, ok: true }));
  const j = juntarCenarios([...smoke, ...completa]);
  assert.equal(j.length, 2);
  assert.equal(j.find(c => c.nome === 'A tela ano cabe').ok, false);
  assert.equal(j.find(c => c.nome === 'A tela mês cabe').fonte, 'e2e');
  assert.equal(juntarCenarios([...smoke, { ...smoke[0], fonte: 'nuvem' }]).length, 3, 'cenário da nuvem com o mesmo nome é outro cenário');
  const sanity = lerCenarios(resultado, 'sanity').map(c => ({ ...c, ok: true }));
  assert.equal(juntarCenarios([...sanity, ...completa]).find(c => c.nome === 'A tela mês cabe').fonte, 'e2e', 'sanity e completo com o mesmo cenário: vale o completo');
  assert.equal(juntarCenarios([...sanity, ...completa]).length, 2);
});

const falha = { chave: 'A tela ano cabe', funcionalidade: 'Uso no celular', nome: 'A tela ano cabe', erro: 'x', fonte: 'e2e' };

test('cenário reprovado sem issue aberta: cria; com issue aberta: não duplica', () => {
  assert.equal(planejar({ branch: 'dev', falhas: [falha], abertas: [], podeFechar: () => true }).criar.length, 1);
  const abertas = [{ number: 7, title: tituloBug('dev', 'A tela ano cabe') }];
  const p = planejar({ branch: 'dev', falhas: [falha], abertas, podeFechar: () => true });
  assert.deepEqual([p.criar.length, p.fechar.length], [0, 0]);
});

test('pacote muito quebrado: no máximo 10 issues novas, o resto vai junto numa só (sem enxurrada de e-mails)', () => {
  const muitas = Array.from({ length: 25 }, (_, i) => ({ ...falha, chave: 'C' + i, nome: 'C' + i }));
  const p = planejar({ branch: 'dev', falhas: muitas, abertas: [], podeFechar: () => true });
  assert.equal(p.criar.length, MAX_ISSUES_NOVAS);
  const agrupada = p.criar.find(c => c.falha.chave === CHAVE_MUITAS);
  assert.ok(agrupada, 'existe a issue que agrupa o resto');
  assert.equal(agrupada.falha.agrupadas.length, 25 - (MAX_ISSUES_NOVAS - 1), 'nenhum cenário reprovado fica de fora');
  assert.equal(planejar({ branch: 'dev', falhas: muitas.slice(0, 10), abertas: [], podeFechar: () => true }).criar.length, 10, 'até 10, uma issue por cenário');
});

test('issue aberta de cenário que voltou a passar fecha; de outra branch nunca é mexida', () => {
  const abertas = [{ number: 7, title: tituloBug('dev', 'A tela ano cabe') }, { number: 8, title: tituloBug('main', 'Outro') }];
  assert.deepEqual(planejar({ branch: 'dev', falhas: [], abertas, podeFechar: () => true }).fechar, [7]);
});

test('não fecha issue quando não dá para saber (o cenário não rodou nesta execução)', () => {
  const abertas = [{ number: 7, title: tituloBug('dev', 'A tela ano cabe') }];
  assert.deepEqual(planejar({ branch: 'dev', falhas: [], abertas, podeFechar: () => false }).fechar, []);
});

test('bug do CI que passou de novo e já está done não é mexido de novo a cada execução', () => {
  const abertas = [{ number: 7, title: tituloBug('dev', 'X'), labels: [{ name: 'bug' }, { name: 'done' }] }, { number: 8, title: tituloBug('dev', 'Y'), labels: [{ name: 'bug' }] }];
  assert.deepEqual(planejar({ branch: 'dev', falhas: [], abertas, podeFechar: () => true }).fechar, [8]);
});

test('o corpo do bug traz ambiente, passo a passo, massa usada, erro, fotos e como reproduzir', () => {
  const [, f] = lerCenarios(resultado, 'smoke');
  const b = corpoBug({ falha: { ...f, chave: f.nome }, branch: 'main', sha: 'abcdef123', runUrl: 'https://x/run', artefatoUrl: 'https://x/zip', fotos: ['https://raw/foto1.png'] });
  for (const t of ['**PROD**', '1ª rodada - Smoke', 'A tela ano cabe', 'Uso no celular', '### Passo a passo', '4. ❌ Então a tela cabe', '> Expected: 1',
    '### Massa usada', 'ana@exemplo.com', 'Dado que tenho uma conta nova e vazia', '![foto 1 do cenário](https://raw/foto1.png)', 'https://x/run', 'https://x/zip', 'npx playwright test -g "A tela ano cabe"']) assert.ok(b.includes(t), t);
  assert.doesNotMatch(b, /Before Hooks/);
});

test('pré-condições são os passos "Dado"/"E" antes da primeira ação', () => {
  assert.deepEqual(preCondicoes([{ titulo: 'Dado a' }, { titulo: 'E b' }, { titulo: 'Quando c' }, { titulo: 'E d' }]), ['Dado a', 'E b']);
});

test('a massa da conferência no ar diz que a conta é de teste e é apagada (nunca dado real)', () => {
  const m = massaDe('publicado', 'PROD').join(' ');
  assert.match(m, /teste-auto\+/);
  assert.match(m, /APAGADA/);
  assert.match(m, /nenhum dado real/);
  assert.match(massaDe('nuvem', 'DEV').join(' '), /EMULADORES/);
});

test('quadro: só o que está done e aberto sobe para produção (épico, PR e outros estados ficam)', () => {
  const abertas = [
    { number: 1, labels: [{ name: 'done' }] },
    { number: 2, labels: [{ name: 'wtt' }] },
    { number: 3, labels: [{ name: 'done' }, { name: 'epic' }] },
    { number: 4, labels: [{ name: 'done' }], pull_request: {} },
    { number: 5, labels: [{ name: 'done' }, { name: 'bug' }] },
    { number: 6, labels: [] },
  ];
  assert.deepEqual(issuesParaProducao(abertas), [1, 5]);
});

test('o relato não comenta nas issues de bug (cada comentário vira mais um e-mail)', () => {
  const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'tools', 'ci', 'relatar.js'), 'utf8');
  const comentarios = fonte.match(/'issue', 'comment'/g) || [];
  assert.equal(comentarios.length, 1, 'o único comentário é o aviso na issue 📬, e só quando o e-mail próprio não está configurado');
  assert.match(fonte, /if \(ultima && env\.EMAIL_CONFIGURADO !== '1'\) \{[\s\S]*?'issue', 'comment'/, 'só a última rodada do ciclo avisa, e só sem e-mail próprio');
});

test('só dá como resolvido o cenário que rodou agora e passou; etapa inteira, só se a etapa passou', () => {
  const jobs = { smoke: 'failure', testes: 'skipped', e2e: 'skipped', nuvem: 'skipped', publicar: 'skipped', conferir: 'skipped' };
  const pode = criarPodeFechar({ jobs, cenarios: [{ nome: 'A', ok: true }, { nome: 'B', ok: false }], amb: 'DEV' });
  assert.equal(pode(tituloBug('dev', 'A')), true, 'rodou e passou');
  assert.equal(pode(tituloBug('dev', 'B')), false, 'rodou e reprovou');
  assert.equal(pode(tituloBug('dev', 'C')), false, 'não rodou (barrado no smoke): não dá para saber');
  assert.equal(pode(tituloBug('dev', 'Testes de lógica ou regras do banco reprovaram')), false, 'etapa pulada não conta como passou');
  assert.equal(criarPodeFechar({ jobs: { ...jobs, testes: 'success' }, cenarios: [], amb: 'DEV' })(tituloBug('dev', 'Testes de lógica ou regras do banco reprovaram')), true);
  assert.equal(criarPodeFechar({ jobs: { ...jobs, conferir: 'success' }, cenarios: [], amb: 'PROD' })(tituloBug('main', 'Conferência do site no ar falhou (PROD)')), true);
});

test('nome de cenário com barra, aspas, $ ou crase vai escapado no comando de reproduzir', () => {
  const b = corpoBug({ falha: { ...falha, nome: 'Texto "a\\b" $x `y`' }, branch: 'dev', sha: 'a', runUrl: 'u' });
  assert.ok(b.includes('npx playwright test -g "Texto \\"a\\\\b\\" \\$x \\`y\\`"'), b.split('\n').find(l => l.includes('-g')));
});

test('sem falso positivo no e-mail: cenário pulado, instável ou que não rodou NÃO conta como "passou"', () => {
  const spec = (title, status, results = [{ duration: 10 }]) => ({ title, ok: true, tests: [{ status, results }] });
  const resultado = { suites: [{ title: 'conta.feature', suites: [{ title: 'Conta', specs: [
    spec('Rodou e passou', 'expected'), spec('Pulado', 'skipped', []), spec('Instável', 'flaky'), spec('Sem resultado', 'expected', []),
  ] }] }] };
  const ok = Object.fromEntries(lerCenarios(resultado, 'e2e').map(c => [c.nome, c.ok]));
  assert.deepEqual(ok, { 'Rodou e passou': true, 'Pulado': false, 'Instável': false, 'Sem resultado': false });
});

test('o CI não fecha issue nem comenta (fechar issue manda e-mail do github-actions[bot]: pedido do dono em 14/12/2026)', () => {
  const fonte = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'tools', 'ci', 'relatar.js'), 'utf8');
  assert.doesNotMatch(fonte, /'issue', 'close'|'issue', 'reopen'|state=closed|-f state=/, 'fechar/reabrir issue dispara e-mail do GitHub');
  assert.match(fonte, /'--add-label', 'em-producao'/, 'em produção continua marcado (etiqueta não manda e-mail)');
});
