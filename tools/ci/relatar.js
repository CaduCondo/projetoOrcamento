/* Depois de cada execução do CI num ambiente (push em develop = DEV, push em main = PROD), UMA vez só:
   1) abre uma issue `bug` para cada cenário que reprovou (sem duplicar), com o passo a passo, a massa usada e as fotos;
   2) quando o cenário volta a passar, marca a issue como `done` (sem comentar: cada comentário vira e-mail);
   3) produção publicada: o que estava `done` vira `em-producao` e fecha;
   4) guarda o resultado no histórico (só as últimas 5 execuções de cada ambiente, na branch `ci-historico`);
   5) monta o e-mail do relatório (tools/ci/email.js) e envia pelo Resend (tools/ci/enviar-email.js), só na última rodada do ciclo.
      Sem e-mail configurado, comenta UMA vez na issue "📬 Resultados do CI" (o GitHub avisa por e-mail).
   Só usa o `gh` (logado no Actions pelo GITHUB_TOKEN). Com DRY_RUN=1 apenas mostra o que faria.
   As funções puras (sem rede) são exportadas e testadas em tests/ci-relatar.test.js e tests/ci-email.test.js. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const email = require('./email');
const { enviar } = require('./enviar-email');

const ANSI = /\u001b\[[0-9;]*m/g;
const limpar = t => String(t || '').replace(ANSI, '').trim();
const MARCA = '[CI/';
const MAX_ISSUES_NOVAS = 10;            // pacote muito quebrado: até 10 issues individuais, o resto vai numa issue só (evita enxurrada de e-mails)
const CHAVE_MUITAS = 'Muitos cenários reprovaram ao mesmo tempo';

/* "passou" só quando rodou de verdade e todas as execuções deram o esperado. O Playwright marca spec.ok = true
   também para cenário PULADO ou instável: contar isso como "passou" seria falso positivo no e-mail. */
function passouDeVerdade(spec, resultados) {
  const testes = spec.tests || [];
  return !!spec.ok && testes.length > 0 && resultados.length > 0 && testes.every(t => t.status === 'expected');
}

/* percorre o resultado.json do Playwright e devolve cada cenário: nome, tela, ok, erro, tempo, passos e fotos */
function lerCenarios(resultado, fonte = 'e2e') {
  const lista = [];
  const visitar = (suite, caminho) => {
    const c = suite.title && !/\.spec\.js$/.test(suite.title) ? [...caminho, suite.title] : caminho;
    for (const spec of suite.specs || []) {
      const resultados = (spec.tests || []).flatMap(t => t.results || []);
      const ultimo = resultados[resultados.length - 1] || {};
      const erro = resultados.map(r => (r.error && r.error.message) || (r.errors && r.errors[0] && r.errors[0].message)).find(Boolean);
      const passos = (ultimo.steps || []).filter(s => !/^(Before|After) Hooks$/.test(s.title)).map(s => ({ titulo: s.title, ok: !s.error, ms: s.duration, erro: s.error ? limpar(s.error.message).split('\n')[0].slice(0, 300) : '' }));
      const fotos = (ultimo.attachments || []).filter(a => a.path && /^image\//.test(a.contentType || '')).map(a => a.path);
      lista.push({
        fonte, nome: spec.title, funcionalidade: c[0] || '', ok: passouDeVerdade(spec, resultados), status: (spec.tests || []).map(t => t.status).join(','),
        ms: resultados.length ? resultados.reduce((s, r) => s + (r.duration || 0), 0) : null,
        marcas: spec.tags || [], arquivo: spec.file || '', passos, fotos,
        erro: limpar(erro).split('\n').slice(0, 8).join('\n').slice(0, 900),
      });
    }
    for (const s of suite.suites || []) visitar(s, c);
  };
  for (const s of resultado.suites || []) visitar(s, []);
  return lista;
}

const tituloBug = (branch, chave) => `${MARCA}${branch}] ${chave}`.slice(0, 200);

/* o mesmo cenário roda na rodada rápida e na completa: vale um só (o que reprovou, se algum reprovou) */
function juntarCenarios(cenarios) {
  const mapa = new Map();
  for (const c of cenarios) {
    const rapida = f => f === 'smoke' || f === 'sanity';
    const k = `${rapida(c.fonte) ? 'e2e' : c.fonte}|${c.nome}`;
    const ja = mapa.get(k);
    if (!ja || (ja.ok && !c.ok) || (ja.ok === c.ok && rapida(ja.fonte) && !rapida(c.fonte))) mapa.set(k, c);   // empate: vale o da rodada completa
  }
  return [...mapa.values()];
}

/* decide o que fazer com as issues de bug: criar (reprovou e não tem aberta) e fechar (tem aberta e não reprova mais) */
function planejar({ branch, falhas, abertas, podeFechar, max = MAX_ISSUES_NOVAS }) {
  const titulos = new Map(falhas.map(f => [tituloBug(branch, f.chave), f]));
  const abertasDaBranch = abertas.filter(i => i.title.startsWith(`${MARCA}${branch}]`));
  let criar = [...titulos].filter(([t]) => !abertasDaBranch.some(i => i.title === t)).map(([titulo, f]) => ({ titulo, falha: f }));
  let agrupadas = [];
  if (criar.length > max) {
    agrupadas = criar.slice(max - 1).map(c => c.falha);
    criar = criar.slice(0, max - 1);
    const t = tituloBug(branch, CHAVE_MUITAS);
    if (!abertasDaBranch.some(i => i.title === t)) criar.push({ titulo: t, falha: { chave: CHAVE_MUITAS, nome: CHAVE_MUITAS, funcionalidade: 'Vários', fonte: 'e2e', agrupadas, erro: agrupadas.map(f => '- ' + f.chave).join('\n') } });
  }
  const fechar = abertasDaBranch.filter(i => !titulos.has(i.title) && podeFechar(i.title) && !(i.labels || []).some(l => (l.name || l) === 'done')).map(i => i.number);
  return { criar, fechar, agrupadas };
}

/* decide se uma issue do CI pode ser dada como resolvida nesta execução.
   Falha de etapa inteira: só se a etapa passou agora. Cenário: só se ele RODOU nesta execução e passou
   (se a etapa dele não rodou, por exemplo barrada no smoke, não dá para saber e a issue fica como está). */
function criarPodeFechar({ jobs, cenarios, amb }) {
  const GENERICAS = {
    'Rodada rápida não executou ou não confere': () => jobs.smoke === 'success',
    'Testes de lógica ou regras do banco reprovaram': () => jobs.testes === 'success',
    'Testes de ponta a ponta não executaram ou não conferem': () => jobs.e2e === 'success',
    'Testes da nuvem não executaram ou não conferem': () => jobs.nuvem === 'success',
    'Publicação do site falhou': () => jobs.publicar === 'success',
    [`Conferência do site no ar falhou (${amb})`]: () => jobs.conferir === 'success',
    [CHAVE_MUITAS]: () => jobs.e2e === 'success',
  };
  return titulo => {
    const chave = titulo.replace(/^\[CI\/[^\]]+\] /, '');
    if (GENERICAS[chave]) return GENERICAS[chave]();
    return cenarios.some(c => c.nome === chave && c.ok);
  };
}

/* Quadro: backlog → todo → wip → wtt → done → em-producao.
   `done` = testes verdes no dev; quando a main é publicada, tudo que está `done` (e aberto) vira `em-producao` (sem fechar: fechar manda e-mail). */
function issuesParaProducao(abertas) {
  return abertas.filter(i => !i.pull_request && (i.labels || []).some(l => (l.name || l) === 'done') && !(i.labels || []).some(l => ['epic'].includes(l.name || l))).map(i => i.number);
}

/* a "massa" de cada tipo de teste: com que conta e dados o cenário rodou (sempre dados inventados) */
function massaDe(fonte, ambiente) {
  let k = {};
  try { k = require('../../e2e/support/constantes'); } catch { /* sem o arquivo: descreve sem os valores */ }
  const data = k.HOJE ? new Date(k.HOJE).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : 'fixa';
  return {
    sanity: null,
    smoke: [`App montado no modo local (sem nuvem), num Chrome limpo.`, `Conta nova e vazia, criada só para o teste (${k.EMAIL_PADRAO || 'e-mail de exemplo'}), com as 9 categorias padrão.`, `Relógio do navegador fixado em ${data} ("hoje" do teste).`, 'Nenhum dado real: tudo é inventado e some ao fechar o navegador.'],
    e2e: null,
    nuvem: ['App no modo nuvem, falando com os EMULADORES do Firebase (login e banco de mentira, apagados no fim).', 'Regras de segurança reais do banco (firestore.rules).', 'Contas criadas pelo próprio cenário (e-mails de exemplo); nenhum dado real.'],
    publicado: [`Site no ar (${ambiente}), banco ${ambiente === 'PROD' ? 'de produção' : 'de teste'}.`, 'Conta de teste criada na hora (teste-auto+...@example.com) e APAGADA no fim pela própria sessão; nenhum dado real é lido ou alterado.'],
  }[fonte] || massaDe('smoke', ambiente);   // sanity e sistema completo usam a mesma massa do smoke
}

/* pré-condições = passos "Dado" (e os "E" logo depois) antes do primeiro "Quando"/"Então" */
function preCondicoes(passos) {
  const r = [];
  for (const p of passos) { if (/^(Quando|Então|Entao|Mas)\b/.test(p.titulo)) break; r.push(p.titulo); }
  return r;
}

const COMO_REPRODUZIR = {
  smoke: ['python build.py --env local --out dist/e2e/index.html', 'npx bddgen'],
  sanity: ['python build.py --env local --out dist/e2e/index.html', 'npx bddgen'],
  e2e: ['python build.py --env local --out dist/e2e/index.html', 'npx bddgen'],
  nuvem: ['npm run e2e:nuvem:emu   # precisa de Java'],
  publicado: ['SITE_URL=<endereço do site> AMBIENTE=dev COM_DADOS=1 npm run e2e:publicado'],
};

function corpoBug({ falha, branch, sha, runUrl, artefatoUrl, fotos = [] }) {
  const amb = email.ambienteDe(branch);
  const passos = falha.passos || [];
  const cmd = [...(COMO_REPRODUZIR[falha.fonte] || COMO_REPRODUZIR.e2e)];
  if (['e2e', 'smoke', 'sanity', undefined].includes(falha.fonte) && falha.nome && !falha.agrupadas) cmd.push(`npx playwright test -g "${falha.nome.replace(/[\\"$`]/g, '\\$&')}"`);
  const pre = preCondicoes(passos);
  return [
    `**Achado pelos testes automáticos (CI)** em **${amb}** (branch \`${branch}\`, commit ${String(sha || '').slice(0, 7)}).`,
    '', `- **Tipo de teste:** ${email.FONTES[falha.fonte] || 'Ponta a ponta'}`, `- **Funcionalidade:** ${falha.funcionalidade || '—'}`, `- **Cenário:** ${falha.nome}`,
    ...(falha.marcas && falha.marcas.length ? [`- **Marcas:** ${falha.marcas.map(m => '`@' + m + '`').join(' ')}`] : []),
    '', '### Passo a passo', ...(passos.length
      ? [...passos.map((p, i) => `${i + 1}. ${p.ok ? '✅' : '❌'} ${p.titulo}${p.ms != null ? ` _(${email.fmtMs(p.ms)})_` : ''}${p.erro ? `\n   > ${p.erro}` : ''}`), ...(passos[passos.length - 1].ok ? [] : ['', '_O teste parou no passo que falhou: se o cenário tinha mais passos, eles não rodaram._'])]
      : ['_(este teste não é escrito em passos: veja o erro abaixo e o relatório)_']),
    '', '### Massa usada', ...massaDe(falha.fonte, amb).map(m => `- ${m}`),
    ...(pre.length ? ['- **Pré-condições do cenário:**', ...pre.map(p => `  - ${p}`)] : []),
    ...(falha.agrupadas ? ['', '### Cenários que reprovaram juntos', falha.erro] : ['', '### O que aconteceu (erro do teste)', '```', falha.erro || '(sem mensagem: veja a execução)', '```']),
    '', '### Evidências', ...fotos.map((u, i) => `![foto ${i + 1} do cenário](${u})`), `- [Execução do CI](${runUrl})`, ...(artefatoUrl ? [`- [Relatório, fotos e trace (.zip, 14 dias)](${artefatoUrl})`] : []),
    '', '### Para reproduzir no computador', '```bash', ...cmd, '```',
    '', 'Defeito do app → corrigir o app. Teste errado → corrigir o teste e provar por mutação (veja CLAUDE.md). Esta issue vira `done` sozinha quando o cenário voltar a passar.',
    '', '_Aberta automaticamente pelo CI. Prioridade sugerida: P1; ajuste se for o caso._',
  ].join('\n');
}

/* caminho da foto como estava no runner → onde ficou no .zip baixado */
function fotoLocal(caminho, raizes) {
  const m = String(caminho).replace(/\\/g, '/').match(/\/(test-results[^/]*)\/(.+)$/);
  if (!m) return null;
  for (const r of raizes) { const p = path.join(r, m[1], m[2]); if (fs.existsSync(p)) return p; }
  return null;
}
const slug = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/* ---------- parte com rede (gh) ---------- */
const DRY = !!process.env.DRY_RUN;
function gh(args, entrada) {
  if (DRY) { console.log('[simulação] gh ' + args.join(' ') + (entrada ? '\n' + entrada : '')); return args.includes('create') ? 'https://github.com/x/y/issues/0' : '[]'; }
  return execFileSync('gh', args, { encoding: 'utf8', input: entrada, maxBuffer: 20 * 1024 * 1024 });
}
const ghJson = (args, padrao) => { try { const t = gh(args); return t && t.trim() ? JSON.parse(t) : padrao; } catch (e) { console.error('aviso: ' + e.message.split('\n')[0]); return padrao; } };
const lerJson = (arq, padrao) => { try { return JSON.parse(fs.readFileSync(arq, 'utf8')); } catch { return padrao; } };

async function principal() {
  const env = process.env;
  const { BRANCH: branch, REPO: repo, RUN_URL: runUrl, SHA: sha } = env;
  const runId = env.RUN_ID || (runUrl || '').split('/').pop();
  const amb = email.ambienteDe(branch);
  const jobs = { smoke: env.R_SMOKE || undefined, testes: env.R_TESTES || 'skipped', e2e: env.R_E2E || 'skipped', nuvem: env.R_E2E_NUVEM || 'skipped', publicar: env.R_PUBLICAR || 'skipped', conferir: env.R_CONFERIR || 'skipped' };
  const saida = env.SAIDA || 'relatorio-ci';
  fs.mkdirSync(saida, { recursive: true });

  /* cenários de todas as rodadas */
  const fontes = [['smoke', env.RESULTADO_SMOKE_JSON], ['sanity', env.RESULTADO_SANITY_JSON], ['e2e', env.RESULTADO_JSON], ['nuvem', env.RESULTADO_NUVEM_JSON], ['publicado', env.RESULTADO_PUBLICADO_JSON]];
  let brutos = [];
  const segundos = {};
  for (const [fonte, arq] of fontes) { const r = arq && lerJson(arq, null); if (r && r.stats) segundos[fonte] = Math.round((r.stats.duration || 0) / 1000); if (r) brutos.push(...lerCenarios(r, fonte).map(c => fonte === 'nuvem' ? { ...c, funcionalidade: '[nuvem] ' + c.funcionalidade } : c)); }
  const cenarios = juntarCenarios(brutos.filter(c => !(c.fonte === 'publicado' && /skipped/.test(c.status))));

  /* o que está reprovado agora: cenários + etapas inteiras que quebraram sem listar cenário */
  const falhas = cenarios.filter(c => !c.ok).map(c => ({ chave: c.nome, ...c }));
  const tem = f => falhas.some(x => x.fonte === f);
  const generica = (chave, fonte, nome, erro) => falhas.push({ chave, fonte, funcionalidade: chave, nome, erro, passos: [] });
  if (jobs.smoke === 'failure' && !tem('smoke')) generica('Rodada rápida não executou ou não confere', 'smoke', 'npm run e2e:smoke', 'Nenhum cenário reprovou sozinho: veja o log (montagem do app, limite de 5 minutos estourado ou quantidade de cenários diferente da esperada).');
  if (jobs.testes === 'failure') generica('Testes de lógica ou regras do banco reprovaram', 'e2e', 'npm test / npm run test:rules', 'Veja o log da etapa "Testes" na execução.');
  if (jobs.e2e === 'failure' && !tem('e2e')) generica('Testes de ponta a ponta não executaram ou não conferem', 'e2e', 'npm run e2e / npm run e2e:ver', 'Nenhum cenário reprovado individualmente: veja o log (instalação, montagem do app ou conferência da quantidade de cenários).');
  if (jobs.nuvem === 'failure' && !tem('nuvem')) generica('Testes da nuvem não executaram ou não conferem', 'nuvem', 'npm run e2e:nuvem:emu / npm run e2e:nuvem:ver', 'Nenhum cenário da nuvem reprovado individualmente: veja o log (emuladores, montagem do app ou conferência da quantidade de cenários).');
  if (jobs.publicar === 'failure') generica('Publicação do site falhou', 'e2e', 'Publicar site (GitHub Pages)', 'Os testes passaram, mas o site não foi publicado. Veja o log da etapa "Publicar site" (pode ser instabilidade do GitHub).');
  if (jobs.conferir === 'failure' && !tem('publicado')) generica(`Conferência do site no ar falhou (${amb})`, 'publicado', 'npm run e2e:publicado', 'Veja o log. Se ele disser "LIMPEZA FALHOU", há uma conta de teste (teste-auto+...@example.com) para remover à mão no Firebase.');

  const abertas = ghJson(['api', `repos/${repo}/issues?labels=ci-automatico&state=open&per_page=100`], []).filter(i => !i.pull_request);
  const podeFechar = criarPodeFechar({ jobs, cenarios, amb });
  const { criar, fechar } = planejar({ branch, falhas, abertas, podeFechar });

  /* fotos das falhas: vão para a branch ci-historico (pasta do histórico) e aparecem dentro da issue */
  const hist = env.HISTORICO_DIR || 'ci-historico';
  const raizes = (env.EVIDENCIAS_DIRS || '').split(',').filter(Boolean);
  const fotosPara = falha => {
    const urls = [];
    for (const p of (falha.fotos || []).slice(-3)) {
      const local = fotoLocal(p, raizes);
      if (!local) continue;
      const rel = `evidencias/${amb.toLowerCase()}/${runId}/${slug(falha.nome)}-${urls.length + 1}.png`;
      fs.mkdirSync(path.join(hist, path.dirname(rel)), { recursive: true });
      fs.copyFileSync(local, path.join(hist, rel));
      urls.push(`https://raw.githubusercontent.com/${repo}/ci-historico/${rel}`);
    }
    return urls;
  };

  const issues = {};
  for (const i of abertas) { const k = i.title.replace(/^\[CI\/[^\]]+\] /, ''); if (i.title.startsWith(`${MARCA}${branch}]`)) issues[k] = { numero: i.number, url: i.html_url, nova: false }; }
  if (criar.length) gh(['label', 'create', 'ci-automatico', '--repo', repo, '--color', 'ededed', '--description', 'Aberta/fechada sozinha pelo CI', '--force']);
  for (const { titulo, falha } of criar) {
    const url = gh(['issue', 'create', '--repo', repo, '--title', titulo, '--label', 'bug', '--label', 'backlog', '--label', 'P1', '--label', 'ci-automatico', '--body-file', '-'],
      corpoBug({ falha, branch, sha, runUrl, artefatoUrl: { smoke: env.ARTEFATO_SMOKE_URL, nuvem: env.ARTEFATO_NUVEM_URL, publicado: env.ARTEFATO_CONFERIR_URL }[falha.fonte] || env.ARTEFATO_URL, fotos: fotosPara(falha) })).trim();
    issues[falha.chave] = { numero: url.split('/').pop(), url, nova: true };
  }
  /* voltou a passar: só troca a etiqueta (sem comentário = sem e-mail extra); o relatório conta isso */
  for (const n of fechar) gh(['issue', 'edit', String(n), '--repo', repo, '--remove-label', 'backlog', '--remove-label', 'todo', '--remove-label', 'wip', '--remove-label', 'wtt', '--add-label', 'done']);

  let promovidas = [];
  /* só troca a etiqueta: FECHAR a issue faz o GitHub mandar e-mail do github-actions[bot] ("Re: [...] título"), e o dono
     quer UM e-mail por execução (pedido de 14/12/2026). As que foram ao ar já aparecem no e-mail do CI. */
  if (branch === 'main' && jobs.publicar === 'success') {
    promovidas = issuesParaProducao(ghJson(['api', `repos/${repo}/issues?labels=done&state=open&per_page=100`], []));
    for (const n of promovidas) gh(['issue', 'edit', String(n), '--repo', repo, '--remove-label', 'done', '--add-label', 'em-producao']);
  }

  /* histórico (últimas 5) + o que está subindo */
  const arqHist = path.join(hist, `${amb.toLowerCase()}.json`);
  let historicoAntes = lerJson(arqHist, []);
  const faltam = email.faltamNoHistorico(historicoAntes, runId);
  if (faltam > 0) {
    /* histórico com menos de 5: completa com as execuções anteriores do GitHub (mesmo workflow e branch) */
    const wf = ghJson(['api', `repos/${repo}/actions/runs/${runId}`, '--jq', '{id: .workflow_id}'], {}).id;
    const execs = wf ? ghJson(['api', `repos/${repo}/actions/workflows/${wf}/runs?branch=${branch}&event=push&status=completed&per_page=30`, '--jq', '.workflow_runs'], []) : [];
    const recuperadas = email.execucoesParaRecuperar(execs, historicoAntes, env.RUN_NUMBER, faltam)
      .map(r => email.entradaRecuperada(r, ghJson(['api', `repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`, '--jq', '.jobs'], [])))
      .filter(h => h.total != null);
    if (recuperadas.length) console.log(`histórico de ${amb} incompleto: ${recuperadas.length} rodada(s) anterior(es) recuperada(s) do GitHub`);
    historicoAntes = [...recuperadas, ...historicoAntes];
  }
  const listaJobs = env.JOBS_JSON ? lerJson(env.JOBS_JSON, []) : ghJson(['api', `repos/${repo}/actions/runs/${runId}/jobs?per_page=100`, '--jq', '.jobs'], []);
  const tempos = email.duracoes(listaJobs);
  const data = new Date().toISOString();
  const situ = email.situacao(jobs);
  const atual = email.entradaHistorico({ run: runId, numero: env.RUN_NUMBER, sha, data, passou: situ.passou, tempos, cenarios });
  const historico = email.guardarNoHistorico(historicoAntes, atual);
  fs.mkdirSync(hist, { recursive: true });
  fs.writeFileSync(arqHist, JSON.stringify(historico, null, 1));
  /* só as fotos das execuções que ainda estão no histórico ficam guardadas */
  const pastaEv = path.join(hist, 'evidencias', amb.toLowerCase());
  if (fs.existsSync(pastaEv)) for (const d of fs.readdirSync(pastaEv)) if (!historico.some(h => h.run === d)) fs.rmSync(path.join(pastaEv, d), { recursive: true, force: true });

  const anterior = [...historicoAntes].reverse().find(h => h.sha && h.sha !== sha);
  const base = (anterior && anterior.sha) || (env.BEFORE && !/^0+$/.test(env.BEFORE) ? env.BEFORE : '');
  let commits = env.COMMITS_JSON ? lerJson(env.COMMITS_JSON, []) : base ? ghJson(['api', `repos/${repo}/compare/${base}...${sha}`, '--jq', '.commits'], []) : [ghJson(['api', `repos/${repo}/commits/${sha}`], null)];
  /* sem os "Merge pull request" (só repetem o que já está na lista); o mais novo primeiro */
  commits = (Array.isArray(commits) ? commits : []).filter(c => c && c.commit && (c.parents || []).length < 2).reverse().map(c => ({ sha: c.sha, titulo: String(c.commit.message).split('\n')[0].slice(0, 140), url: c.html_url }));

  const site = `https://${repo.split('/')[0].toLowerCase()}.github.io/${repo.split('/')[1]}`;
  const links = {
    relatorio: jobs.publicar === 'success' ? `${site}/relatorio/${branch}/` : '',
    relatorioSmoke: jobs.publicar === 'success' ? `${site}/relatorio/${branch}-smoke/` : '',
    relatorioNuvem: jobs.publicar === 'success' ? `${site}/relatorio/${branch}-nuvem/` : '',
    zips: jobs.publicar === 'success' ? [] : [['rodada rápida', env.ARTEFATO_SMOKE_URL], ['rodada completa', env.ARTEFATO_URL], ['nuvem', env.ARTEFATO_NUVEM_URL]].filter(z => z[1]).map(([nome, url]) => ({ nome, url })),
  };
  if (jobs.conferir === 'failure' && env.ARTEFATO_CONFERIR_URL) links.zips.push({ nome: 'conferência no ar', url: env.ARTEFATO_CONFERIR_URL });
  const ultima = env.ULTIMA_DO_CICLO !== 'nao';   // existe rodada mais nova da mesma branch: ela é que avisa

  const rodadas = email.montarRodadas({ brutos, segundos, jobs, tempos, branch });
  const m = email.montarEmail({ branch, sha, repo, runUrl, runNumero: env.RUN_NUMBER, data, jobs, cenarios, rodadas, historico, atual, falhas, issues, commits, links, promovidas, voltaram: fechar });
  fs.writeFileSync(path.join(saida, 'assunto.txt'), m.assunto);
    fs.writeFileSync(path.join(saida, 'email.html'), m.html);
  fs.writeFileSync(path.join(saida, 'resumo.md'), m.texto);
  if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, m.texto + '\n');

  /* sem e-mail próprio configurado: UM comentário na issue fixa (o GitHub manda o e-mail) */
  if (ultima && env.EMAIL_CONFIGURADO !== '1') {
    const fixa = ghJson(['api', `repos/${repo}/issues?state=all&labels=qualidade&per_page=100`], []).find(i => i.title === '📬 Resultados do CI');
    let numero = fixa && fixa.number;
    if (!numero) numero = gh(['issue', 'create', '--repo', repo, '--title', '📬 Resultados do CI', '--label', 'qualidade', '--body-file', '-'], 'Cada execução de DEV e PROD comenta aqui o resultado, enquanto o e-mail próprio do CI não está configurado. Não fechar.').trim().split('/').pop();
    gh(['issue', 'comment', String(numero), '--repo', repo, '--body-file', '-'], `${m.texto}\n\n@${repo.split('/')[0]}\n\n---\n_Gerado automaticamente pelo CI (tools/ci/relatar.js)._`);
  }
  if (ultima && env.EMAIL_CONFIGURADO === '1') await enviar(m);
  console.log(`${m.assunto} · bugs novos: ${criar.length} · voltaram a passar: ${fechar.length} · em produção: ${promovidas.length} · histórico: ${historico.length} execução(ões) · e-mail ${!ultima ? 'NÃO enviado (há rodada mais nova da branch)' : env.EMAIL_CONFIGURADO === '1' ? 'pronto para envio' : 'não configurado (comentário na issue 📬)'}`);
}

module.exports = { lerCenarios, juntarCenarios, planejar, criarPodeFechar, corpoBug, tituloBug, limpar, issuesParaProducao, preCondicoes, massaDe, fotoLocal, slug, MAX_ISSUES_NOVAS, CHAVE_MUITAS };
if (require.main === module) principal().catch(e => { console.error(e); process.exit(1); });
