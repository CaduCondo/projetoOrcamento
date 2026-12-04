/* Feedback (#97, RN-feedback): a pessoa escreve um texto no menu do perfil e ele chega ao dono do app.
   Aqui só as regras puras: o que é um texto válido, o que vai no envio e o limite de envios. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModel } = require('./helpers/model');

const m = loadModel();

test('texto vazio ou só com espaços não envia e explica o que fazer', () => {
  for (const t of ['', '   ', '\n\t ', null, undefined]) assert.equal(m.feedbackProblema(t), 'Escreva sua mensagem antes de enviar.');
});

test('texto acima do limite não envia e diz quantos caracteres pode ter', () => {
  assert.equal(m.FEEDBACK_MAX, 2000);
  assert.equal(m.feedbackProblema('a'.repeat(2000)), '');
  assert.match(m.feedbackProblema('a'.repeat(2001)), /2\.?000 caracteres/);
});

test('texto normal é aceito', () => {
  assert.equal(m.feedbackProblema('Gostei muito do app'), '');
});

test('o envio leva o texto limpo, a tela, o ambiente e a data; o nome vem do cadastro e é limitado', () => {
  const quando = new Date(Date.UTC(2026, 9, 15, 13, 0, 0));
  const d = m.montarFeedback({ texto: '  Gostei muito\n do app  ', nome: ' Ana ', tela: 'mes', env: 'dev', agente: 'Chrome', quando });
  assert.deepEqual({ ...d }, { quando: '2026-10-15T13:00:00.000Z', texto: 'Gostei muito\n do app', nome: 'Ana', tela: 'mes', env: 'dev', agente: 'Chrome' });
  const longo = m.montarFeedback({ texto: 'x', nome: 'n'.repeat(300), tela: 't'.repeat(50), agente: 'a'.repeat(500), quando });
  assert.equal(longo.nome.length, 100);
  assert.equal(longo.tela.length, 20);
  assert.equal(longo.agente.length, 200);
  assert.equal(longo.env, '');
});

test('o envio guarda o texto como texto puro (nada de HTML vira código): quem mostra é que escapa', () => {
  const d = m.montarFeedback({ texto: '<img src=x onerror=alert(1)>', quando: new Date(0) });
  assert.equal(d.texto, '<img src=x onerror=alert(1)>');
  assert.equal(m.esc(d.texto).includes('<img'), false);
});

test('limite contra spam: no máximo 5 envios por hora', () => {
  const agora = Date.UTC(2026, 9, 15, 12, 0, 0), min = 60_000;
  assert.equal(m.feedbackLiberado([], agora), true);
  const quatro = [1, 2, 3, 4].map(i => agora - i * min);
  assert.equal(m.feedbackLiberado(quatro, agora), true);
  const cinco = [...quatro, agora - 5 * min];
  assert.equal(m.feedbackLiberado(cinco, agora), false);
  const antigos = [...quatro, agora - 61 * min];          // um deles já passou de uma hora: libera de novo
  assert.equal(m.feedbackLiberado(antigos, agora), true);
});
