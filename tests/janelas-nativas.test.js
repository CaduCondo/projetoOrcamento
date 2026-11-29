/* Nenhuma janelinha NATIVA do navegador (confirm, alert, prompt): tudo que pergunta ou avisa usa o layout do nosso sistema
   (askChoice / askText / confirmAsync / avisar em src/js/46-ui-dialogs.js). Motivos: visual consistente, funciona bem no celular,
   texto com o nome do que está sendo excluído, e os testes conseguem conferir a pergunta. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, '..', 'src', 'js');
const arquivos = fs.readdirSync(SRC).filter(f => f.endsWith('.js'));

/* só tira os comentários (explicações em texto); as chamadas de verdade ficam. Se uma palavra dessas aparecer dentro de um texto
   e disparar sem querer, o teste mostra o trecho e a gente ajusta o texto (melhor um aviso a mais do que uma janela nativa escondida). */
const semComentarios = codigo => codigo.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

test('o código do app não chama confirm(), alert() nem prompt() do navegador', () => {
  const achados = [];
  for (const f of arquivos) {
    const limpo = semComentarios(fs.readFileSync(path.join(SRC, f), 'utf8'));
    for (const m of limpo.matchAll(/(?<![A-Za-z0-9_$.])(?:window\.)?(confirm|alert|prompt)\s*\(/g)) {
      const trecho = limpo.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, ' ');
      // métodos nossos com o mesmo nome (ex.: MergeDialog.confirm()) são definidos como "confirm(){" e chamados como ".confirm(": não contam
      if (/confirm\s*\(\s*\)\s*\{/.test(limpo.slice(m.index, m.index + 20))) continue;
      achados.push(`${f}: ${m[1]}(  …${trecho}…`);
    }
  }
  assert.deepEqual(achados, [], 'troque por askChoice/askText/confirmAsync/avisar (src/js/46-ui-dialogs.js)');
});

test('os ajudantes de janela do app existem: avisar (só OK), confirmAsync (sim/não) e askText', () => {
  const js = fs.readFileSync(path.join(SRC, '46-ui-dialogs.js'), 'utf8');
  assert.match(js, /const avisar=/);
  assert.match(js, /const confirmAsync=/);
  assert.match(js, /async function askText/);
});
