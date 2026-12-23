/* Garantias do processo de publicação (lidas do próprio arquivo do CI): nada vai ao ar sem os três grupos de testes passarem,
   o site publicado leva o carimbo do commit e é conferido depois (versão + ciclo com conta de teste que se apaga sozinha). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const ci = fs.readFileSync(path.join(raiz, '.github', 'workflows', 'ci-deploy.yml'), 'utf8');

test('publicar só roda depois dos testes de lógica, do Chrome e da nuvem', () => {
  assert.match(ci, /publicar:[\s\S]*?needs: \[testes, e2e, e2e-nuvem, apk\]/);
});
test('o APK Android nunca barra a publicação do site (continue-on-error) e sai em /apk/', () => {
  assert.match(ci, /  apk:[\s\S]*?continue-on-error: true[\s\S]*?  publicar:/);
  assert.match(ci, /mkdir -p _site\/apk/);
});
test('o site publicado leva o carimbo do commit (produção e teste)', () => {
  assert.equal((ci.match(/BUILD_SHA=\$\(git rev-parse HEAD\) python build\.py/g) || []).length, 2);
  assert.match(fs.readFileSync(path.join(raiz, 'src', 'index.html'), 'utf8'), /name="versao" content="\/\*VERSAO\*\/"/);
});
test('depois de publicar, o CI confere a versão no ar e roda o ciclo com conta de teste', () => {
  assert.match(ci, /conferir-no-ar:[\s\S]*?needs: \[publicar\][\s\S]*?VERSAO_ESPERADA: \$\{\{ github\.sha \}\}[\s\S]*?COM_DADOS: '1'[\s\S]*?npm run e2e:publicado/);
});
test('a limpeza da conta de teste só apaga e-mail de teste da própria sessão (nunca em lote)', () => {
  const spec = fs.readFileSync(path.join(raiz, 'e2e', 'publicado', 'publicado.spec.js'), 'utf8');
  assert.match(spec, /EMAIL_TESTE = \/\^teste-auto/);
  assert.match(spec, /Limpeza recusada/);
  assert.match(spec, /u\.uid !== id/);
  assert.doesNotMatch(spec, /collection\('profiles'\)\.get\(|collection\('users'\)\.get\(/, 'nunca listar contas para apagar');
});

/* ---- rodada rápida (smoke + sanity) e aviso único (pedido do dono em 07/12/2026) ---- */
const job = nome => { const i = ci.indexOf(`\n  ${nome}:\n`); assert.ok(i >= 0, `job ${nome}`); const j = ci.slice(i + 1).search(/\n  [a-z0-9-]+:\n/); return j < 0 ? ci.slice(i) : ci.slice(i, i + 1 + j); };

test('a rodada rápida vem primeiro e barra tudo: a completa só roda depois dela (fail-fast)', () => {
  for (const nome of ['testes', 'e2e', 'e2e-nuvem']) assert.match(job(nome), /needs: \[smoke\]/, nome);
  const smoke = job('smoke');
  assert.doesNotMatch(smoke, /needs:/, 'a rodada rápida não espera ninguém');
  assert.match(smoke, /node tools\/ci\/smoke\.js rodar/);
  assert.match(smoke, /fetch-depth: 0/, 'precisa do histórico para saber o que o pacote mexeu (sanity)');
  assert.doesNotMatch(smoke, /continue-on-error/, 'falha na rodada rápida não pode ser ignorada');
});

test('um aviso só por execução: só DEV e PROD, nunca em PR nem em execução cancelada', () => {
  const avisar = job('avisar');
  assert.match(avisar, /if: \$\{\{ !cancelled\(\) && github\.event_name != 'pull_request' && \(github\.ref_name == 'main' \|\| github\.ref_name == 'develop'\) \}\}/);
  assert.match(avisar, /needs: \[smoke, testes, e2e, e2e-nuvem, publicar, conferir-no-ar\]/, 'espera tudo, inclusive a conferência no ar, para avisar uma vez só');
  assert.match(ci, /concurrency:\n  group: ci-\$\{\{ github\.ref \}\}\n  cancel-in-progress: \$\{\{ github\.ref != 'refs\/heads\/main' \}\}/);
  assert.equal((ci.match(/gh api "repos\/\$\{\{ github\.repository \}\}\/issues" -f title/g) || []).length, 0, 'nenhum outro job abre issue por conta própria');
  assert.equal((ci.match(/RESEND_API_KEY: \$\{\{ secrets\.RESEND_API_KEY \}\}/g) || []).length, 1, 'o e-mail sai de um lugar só (o passo do relatório)');
  assert.match(avisar, /Decidir se esta é a última rodada do ciclo[\s\S]*?run_number > \$\{\{ github\.run_number \}\}/, 'só a última rodada de uma sequência de pushes manda e-mail');
  assert.match(avisar, /ULTIMA_DO_CICLO: \$\{\{ steps\.ciclo\.outputs\.ultima \}\}/);
});

test('o histórico (últimas 5) e as fotos das falhas vão para a branch ci-historico, nunca para main/dev', () => {
  const avisar = job('avisar');
  assert.match(avisar, /contents: write/);
  assert.match(avisar, /git push origin HEAD:ci-historico/);
  assert.doesNotMatch(avisar, /push origin (HEAD:)?(main|dev)\b/);
  assert.match(avisar, /RESEND_API_KEY: \$\{\{ secrets\.RESEND_API_KEY \}\}/, 'a chave do e-mail vem dos segredos do GitHub, nunca do repositório');
  assert.match(avisar, /EMAIL_PARA: \$\{\{ secrets\.EMAIL_PARA \}\}/, 'o e-mail do dono não fica no repositório público');
});

test('todo job que abre o Chrome prepara a máquina pelo script com limite de tempo (apt lento não derruba a rodada)', () => {
  const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ci-deploy.yml'), 'utf8');
  assert.equal((wf.match(/bash tools\/ci\/instalar-chrome\.sh/g) || []).length, 4, 'smoke, e2e, nuvem e conferir no ar');
  assert.doesNotMatch(wf, /npx playwright install/, 'nada de instalar direto no workflow, sem limite de tempo');
  const sh = fs.readFileSync(path.join(__dirname, '..', 'tools', 'ci', 'instalar-chrome.sh'), 'utf8');
  assert.match(sh, /^set -euo pipefail$/m, 'baixar o navegador continua obrigatório');
  assert.match(sh, /^npx playwright install chromium$/m);
  assert.match(sh, /timeout 240 npx playwright install-deps chromium/);
});
