/* Garantias do processo de publicação (lidas do próprio arquivo do CI): nada vai ao ar sem os três grupos de testes passarem,
   o site publicado leva o carimbo do commit e é conferido depois (versão + ciclo com conta de teste que se apaga sozinha). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const ci = fs.readFileSync(path.join(raiz, '.github', 'workflows', 'ci-deploy.yml'), 'utf8');

test('publicar só roda depois dos testes de lógica, do Chrome e da nuvem', () => {
  assert.match(ci, /publicar:[\s\S]*?needs: \[testes, e2e, e2e-nuvem\]/);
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
