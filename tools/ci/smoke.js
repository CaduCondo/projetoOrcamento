/* RODADA RÁPIDA do CI (até 5 minutos), que roda ANTES de tudo e barra o pacote se falhar.
   Ela junta dois tipos de teste (definições em docs/TESTES.md):
   - SMOKE  (@smoke): o caminho que não pode quebrar de jeito nenhum (conta, lançar, pago x previsto, categoria, importar, backup).
            Roda SEMPRE, em todo pacote.
   - SANITY (@principal): o caminho mais importante de cada tela que o pacote MEXEU. Cada .feature tem uma marca de área
            (@mes, @categorias...) e um cenário @principal. Este script olha os arquivos alterados e escolhe as áreas.
   Uso:
     npm run e2e:smoke                                               → no computador: smoke + sanity de todas as telas (~30 s)
     node tools/ci/smoke.js rodar <commit-base> <commit-novo>        → no CI: escolhe, monta o app, roda e confere
     node tools/ci/smoke.js expressao <commit-base> <commit-novo>   → imprime a expressão de marcas para o E2E_TAGS
     node tools/ci/smoke.js conferir "<expressão>" [smoke|sanity]    → confere que rodou exatamente o que devia (nada pulado)
   As funções puras são testadas em tests/ci-smoke.test.js. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parse: lerExpressao } = require('@cucumber/tag-expressions');   // vem junto com o playwright-bdd

const RAIZ = path.join(__dirname, '..', '..');
const PASTA = path.join(RAIZ, 'e2e', 'features');
const TODAS = '*';

/* arquivo alterado → áreas do sanity. "*" = mexe no coração do app: roda o @principal de TODAS as telas.
   Arquivo de código que não está aqui também conta como "*" (na dúvida, testa mais). Docs, testes de lógica e ferramentas: só o smoke. */
const MAPA = [
  [/^src\/js\/(00-config|10-format|20-model-state|30-storage|36-backend|44-ui-util|45-ui-notice|46-ui-dialogs|70-events|99-boot)\.js$/, [TODAS]],
  [/^src\/index\.html$|^build\.py$|^src\/config\//, [TODAS]],
  [/^src\/js\/(27-model-password|31-backend-local|42-ui-login|47-ui-password)\.js$/, ['conta']],
  [/^src\/js\/(32-backend-cloud|33-device-store|35-device-mirror|34-firestore-store|37-error-log|64-ui-storage-switch)\.js$/, ['conta', 'dados']],
  [/^src\/js\/(22-model-categories|24-model-schedule|61-ui-category-merge|62-ui-categories-panel|63-ui-category-dialog)\.js$/, ['categorias', 'ano']],
  [/^src\/js\/60-ui-combobox\.js$/, ['categorias', 'lancamentos']],
  [/^src\/js\/(21-model-calc|40-ui-money|50-view-month|52-dialog-cell)\.js$/, ['mes']],
  [/^src\/js\/(25-model-csv|28-model-import|29-model-import-generic|29-model-parcelas|66-ui-import|69-ui-parcelas)\.js$/, ['importacao']],
  [/^src\/js\/(29-model-rules|68-view-ledger)\.js$/, ['lancamentos']],
  [/^src\/js\/(29-model-carteira|54-view-patrimonio)\.js$/, ['carteira']],
  [/^src\/js\/(29-model-recorrentes|53-view-charts)\.js$/, ['relatorios']],
  [/^src\/js\/(23-model-serialize|29-model-sync|55-view-settings)\.js$/, ['dados']],
  [/^src\/js\/51-view-year\.js$/, ['ano']],
  [/^src\/js\/(29-model-feedback|57-ui-feedback)\.js$/, ['feedback']],
  [/^src\/js\/(26-model-profile|41-ui-shell|43-ui-tooltip|48-ui-tour|56-view-profile|65-ui-admin)\.js$/, ['menu']],
  [/^src\/js\/(29-model-pluggy|67-ui-bank)\.js$/, ['importacao', 'lancamentos']],
  [/^src\/(css|fonts|img)\//, ['layout', 'celular']],
  [/^e2e\/(steps|support)\/|^playwright\.config\.js$|^package(-lock)?\.json$/, [TODAS]],
];

/* lê os .feature: marcas da funcionalidade + do cenário; "Esquema do Cenário" conta uma vez por linha de Exemplos */
function lerCenarios(pasta = PASTA) {
  const lista = [];
  for (const arq of fs.readdirSync(pasta).filter(f => f.endsWith('.feature')).sort()) {
    let marcasFunc = [], pendentes = [], atual = null, emExemplos = false, linhasTabela = 0;
    const fecha = () => { if (atual && atual.esquema) atual.quantos = Math.max(0, linhasTabela - 1); atual = null; emExemplos = false; linhasTabela = 0; };
    for (const bruta of fs.readFileSync(path.join(pasta, arq), 'utf8').split(/\r?\n/)) {
      const l = bruta.trim();
      if (l.startsWith('@')) { pendentes.push(...l.split(/\s+/).filter(t => t.startsWith('@'))); continue; }
      if (/^Funcionalidade:/.test(l)) { marcasFunc = pendentes; pendentes = []; continue; }
      const m = l.match(/^(Cenário|Cenario|Esquema do Cenário|Esquema do Cenario):\s*(.*)$/);
      if (m) {
        fecha();
        atual = { arquivo: arq, titulo: m[2], esquema: /^Esquema/.test(m[1]), quantos: 1, marcas: [...marcasFunc, ...pendentes] };
        lista.push(atual); pendentes = []; continue;
      }
      if (/^Exemplos:?/.test(l)) emExemplos = true;
      else if (emExemplos && l.startsWith('|')) linhasTabela += 1;
    }
    fecha();
  }
  return lista;
}

/* quais áreas o pacote mexeu (sem duplicar); TODAS vence */
function areasMexidas(arquivos, mapa = MAPA) {
  const areas = new Set();
  for (const a of arquivos) {
    const f = a.replace(/\\/g, '/');
    const feat = f.match(/^e2e\/features\/(.+\.feature)$/);
    if (feat) { areas.add('feature:' + feat[1]); continue; }
    const achou = mapa.find(([re]) => re.test(f));
    if (achou) achou[1].forEach(x => areas.add(x));
    else if (/^src\//.test(f)) areas.add(TODAS);                  // código novo que ninguém mapeou: na dúvida, testa tudo
  }
  return areas.has(TODAS) ? [TODAS] : [...areas].sort();
}

/* monta a expressão de marcas do Cucumber/playwright-bdd. Feature alterada entra pela marca de área dela. */
function expressao(areas, cenarios = []) {
  if (!areas.length) return '@smoke';
  if (areas.includes(TODAS)) return '@smoke or @principal';
  const marcas = new Set();
  for (const a of areas) {
    if (a.startsWith('feature:')) {
      const c = cenarios.find(x => x.arquivo === a.slice(8));
      const area = c && c.marcas.find(t => !['@smoke', '@principal'].includes(t));
      if (area) marcas.add(area);
    } else marcas.add('@' + a);
  }
  return marcas.size ? `@smoke or (@principal and (${[...marcas].sort().join(' or ')}))` : '@smoke';
}

/* a 2ª rodada (sanity) = os principais das telas mexidas que o smoke ainda não rodou; null = nada a rodar */
function sanityDe(expr) {
  if (!expr || expr === '@smoke') return null;
  return `(${expr.replace(/^@smoke or /, '')}) and not @smoke`;
}

/* quantos cenários a expressão pega (para conferir que nada foi pulado) */
function contar(expr, cenarios) {
  const e = lerExpressao(expr);
  return cenarios.filter(c => e.evaluate(c.marcas)).reduce((s, c) => s + c.quantos, 0);
}

function arquivosAlterados(base, novo) {
  if (!base || /^0+$/.test(base)) return null;                    // primeiro envio da branch: não dá para comparar
  try { return execFileSync('git', ['diff', '--name-only', `${base}...${novo || 'HEAD'}`], { cwd: RAIZ, encoding: 'utf8' }).split('\n').filter(Boolean); }
  catch { return null; }
}

if (require.main === module) {
  const [, , modo, a, b] = process.argv;
  const cenarios = lerCenarios();
  const escolher = () => {
    const arquivos = a ? arquivosAlterados(a, b) : null;
    const areas = arquivos === null ? [TODAS] : areasMexidas(arquivos);
    const expr = expressao(areas, cenarios);
    console.error(`Arquivos alterados: ${arquivos === null ? '(sem base para comparar: sanity de todas as telas)' : arquivos.length}`);
    console.error(`Telas mexidas (sanity): ${areas.join(', ') || 'nenhuma (só o smoke)'}`);
    console.error(`Cenários na rodada rápida: ${contar(expr, cenarios)}  [${expr}]`);
    return expr;
  };
  if (modo === 'rodar') {
    /* duas rodadas, uma depois da outra (como no e-mail): 1ª SMOKE e 2ª SANITY (só o que o smoke ainda não cobriu).
       A sanity roda mesmo se o smoke falhar: é rápida e mostra se a tela mexida também quebrou. */
    const expr = escolher();
    const san = sanityDe(expr);
    const rodar = (cmd, args, extra = {}) => { const { status } = require('node:child_process').spawnSync(cmd, args, { cwd: RAIZ, env: { ...process.env, ...extra }, stdio: 'inherit', shell: process.platform === 'win32' }); return status; };
    if (rodar('python', ['build.py', '--env', 'local', '--out', 'dist/e2e/index.html']) !== 0) process.exit(1);
    let falhou = false;
    for (const [nome, tags] of [['smoke', '@smoke'], ['sanity', san]]) {
      if (!tags) { console.log(`\n== ${nome}: nenhuma tela mexida fora do smoke, nada a rodar ==`); continue; }
      console.log(`\n== ${nome === 'smoke' ? '1ª rodada: SMOKE' : '2ª rodada: SANITY (telas mexidas)'} [${tags}] ==`);
      const extra = { E2E_TAGS: tags, E2E_SUFIXO: '-' + nome };
      if (rodar('npx', ['bddgen'], extra) !== 0) { falhou = true; continue; }
      const st = rodar('npx', ['playwright', 'test'], extra);
      fs.writeFileSync(path.join(RAIZ, 'e2e', `${nome}-expressao.txt`), tags);
      if (rodar('node', [__filename, 'conferir', tags, nome]) !== 0 || st !== 0) falhou = true;
    }
    if (falhou) process.exit(1);
  } else if (modo === 'expressao') {
    process.stdout.write(escolher());
  } else if (modo === 'conferir') {
    const nome = b || 'smoke';
    const esperado = contar(a, cenarios);
    const r = JSON.parse(fs.readFileSync(path.join(RAIZ, 'e2e', `resultado-${nome}.json`), 'utf8'));
    const { expected = 0, unexpected = 0, flaky = 0, skipped = 0 } = r.stats;
    const problemas = [];
    if (unexpected) problemas.push(`${unexpected} cenário(s) reprovaram`);
    if (flaky) problemas.push(`${flaky} cenário(s) instáveis`);
    if (skipped) problemas.push(`${skipped} cenário(s) pulados (ou estourou o limite de tempo)`);
    if (expected !== esperado) problemas.push(`a rodada devia ter ${esperado} cenário(s), mas passaram ${expected}`);
    if (contar('@smoke', cenarios) < 5) problemas.push('menos de 5 cenários @smoke: alguma marca sumiu');
    console.log(`Rodada ${nome} (${a}): esperados ${esperado} · passaram ${expected} · reprovados ${unexpected} · pulados ${skipped} · tempo ${Math.round(r.stats.duration / 1000)}s`);
    if (problemas.length) { console.error(`\nRODADA ${nome.toUpperCase()} NÃO CONFERE:\n- ` + problemas.join('\n- ')); process.exit(1); }
    console.log(`Rodada ${nome} conferida.`);
  } else { console.error('uso: node tools/ci/smoke.js rodar [base novo] | expressao <base> <novo> | conferir "<expressão>"'); process.exit(2); }
}

module.exports = { lerCenarios, areasMexidas, expressao, sanityDe, contar, MAPA, TODAS };
