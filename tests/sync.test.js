/* Sincronização por registro (#133, #136, #137): mesclar item a item, exclusões, conflitos, dados antigos sem id. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModel, sampleState } = require('./helpers/model');

const T0 = 1_000_000;            // "última sincronização"
function par() {                  // dois aparelhos que partiram do mesmo estado, já carimbado
  const m = loadModel(), base = sampleState(m);
  m.carimbar(base, null, T0);
  const a = structuredClone(base), b = structuredClone(base);
  return { m, base, a, b };
}
const J = x => JSON.parse(JSON.stringify(x));   // objetos criados no ambiente isolado (vm) não são comparáveis direto
const itens = (s, k) => (s.data[k] || { items: [] }).items;

test('dados antigos (sem id) ganham id na 1ª vez, sem mudar nenhum valor', () => {
  const m = loadModel(), s = sampleState(m);
  const antes = JSON.stringify(Object.fromEntries(Object.entries(s.data).map(([k, c]) => [k, c.items.map(i => ({ v: i.v, d: i.d, ok: i.ok, info: i.info }))])));
  const n = m.garantirIds(s, true);
  assert.equal(n, 8);
  const depois = JSON.stringify(Object.fromEntries(Object.entries(s.data).map(([k, c]) => [k, c.items.map(i => ({ v: i.v, d: i.d, ok: i.ok, info: i.info }))])));
  assert.equal(depois, antes);
  const ids = Object.values(s.data).flatMap(c => c.items.map(i => i.id));
  assert.equal(new Set(ids).size, ids.length, 'ids únicos');
});

test('lançamento copiado (mesmo id repetido) recebe id novo', () => {
  const m = loadModel(), s = sampleState(m);
  m.garantirIds(s, true);
  const c = s.data['sal|2026|0'].items; c.push({ ...c[0] });
  assert.equal(m.garantirIds(s), 1);
  assert.notEqual(c[0].id, c[2].id);
});

test('carimbar: só o item alterado ganha carimbo; apagar vira exclusão', () => {
  const { m, a } = par();
  const base = structuredClone(a);
  itens(a, 'sal|2026|0')[0].v = 6000;
  const apagado = itens(a, 'alu|2026|0')[0].id;
  a.data['alu|2026|0'].items = [];
  m.carimbar(a, base, T0 + 50);
  assert.equal(itens(a, 'sal|2026|0')[0].m, T0 + 50);
  assert.equal(itens(a, 'sal|2026|0')[1].m, undefined, 'o outro item não muda (dado antigo continua sem carimbo)');
  assert.deepEqual(J(a.del[apagado]), { m: T0 + 50, k: 'alu|2026|0' });
});

test('cada aparelho mexeu em um item diferente: os dois valem, sem conflito', () => {
  const { m, base, a, b } = par();
  const ba = structuredClone(a), bb = structuredClone(b);
  itens(a, 'sal|2026|0')[0].v = 6000; m.carimbar(a, ba, T0 + 10);
  itens(b, 'luz|2026|0')[0].v = 250; m.carimbar(b, bb, T0 + 20);
  const { estado, novos } = m.mesclar(a, b, { desde: T0, agora: T0 + 100 });
  assert.equal(itens(estado, 'sal|2026|0')[0].v, 6000);
  assert.equal(itens(estado, 'luz|2026|0')[0].v, 250);
  assert.equal(novos.length, 0);
});

test('mesmo item nos dois aparelhos: vence o mais recente e o outro valor fica guardado', () => {
  const { m, a, b } = par();
  const ba = structuredClone(a), bb = structuredClone(b);
  itens(a, 'sal|2026|0')[0].v = 6000; m.carimbar(a, ba, T0 + 10);
  itens(b, 'sal|2026|0')[0].v = 7000; m.carimbar(b, bb, T0 + 20);
  const r1 = m.mesclar(a, b, { desde: T0, agora: T0 + 100 }), r2 = m.mesclar(b, a, { desde: T0, agora: T0 + 100 });
  assert.equal(itens(r1.estado, 'sal|2026|0')[0].v, 7000);
  assert.equal(JSON.stringify(r1.estado.data), JSON.stringify(r2.estado.data), 'mesmo resultado nos dois sentidos');
  assert.equal(r1.novos.length, 1);
  assert.equal(r1.novos[0].valor.v, 6000, 'o valor que perdeu fica guardado');
  assert.equal(r1.estado.conflitos.length, 1);
});

test('só um aparelho mexeu desde a última sincronização: sem conflito, vence o novo (o antigo não volta)', () => {
  const { m, a, b } = par();
  const bb = structuredClone(b);
  itens(b, 'sal|2026|0')[0].v = 7000; m.carimbar(b, bb, T0 + 20);
  const { estado, novos } = m.mesclar(a, b, { desde: T0, agora: T0 + 100 });
  assert.equal(itens(estado, 'sal|2026|0')[0].v, 7000);
  assert.equal(novos.length, 0);
});

test('apagar em um aparelho some no outro (a exclusão viaja)', () => {
  const { m, a, b } = par();
  const ba = structuredClone(a);
  a.data['luz|2026|0'].items.splice(0, 1); m.carimbar(a, ba, T0 + 10);
  const { estado } = m.mesclar(b, a, { desde: T0, agora: T0 + 100 });
  assert.equal(itens(estado, 'luz|2026|0').length, 1);
  assert.equal(itens(estado, 'luz|2026|0')[0].d, 'no cartão');
});

test('apagado aqui, mas editado lá DEPOIS: a edição volta; apagado depois da edição: some e a edição fica guardada', () => {
  const { m, a, b } = par();
  const ba = structuredClone(a), bb = structuredClone(b);
  a.data['luz|2026|0'].items.splice(0, 1); m.carimbar(a, ba, T0 + 10);      // apaga às T0+10
  itens(b, 'luz|2026|0')[0].v = 300; m.carimbar(b, bb, T0 + 30);            // edita às T0+30 (depois)
  let r = m.mesclar(a, b, { desde: T0, agora: T0 + 100 });
  assert.equal(itens(r.estado, 'luz|2026|0').length, 2, 'a edição mais nova vence a exclusão');
  const b2 = structuredClone(b); itens(b2, 'luz|2026|0')[0].m = T0 + 5;      // edição ANTES da exclusão
  r = m.mesclar(a, b2, { desde: T0, agora: T0 + 100 });
  assert.equal(itens(r.estado, 'luz|2026|0').length, 1, 'a exclusão mais nova vence');
  assert.equal(r.novos.length, 1, 'a edição que perdeu fica guardada');
});

test('item novo criado em cada aparelho: os dois ficam; categorias novas dos dois lados se somam', () => {
  const { m, a, b } = par();
  const ba = structuredClone(a), bb = structuredClone(b);
  a.cats.push({ id: 'pet', tipo: 'pagar', nome: 'Pet', dia: null }); a.data['pet|2026|1'] = { items: [{ v: 50, d: 'ração', ok: true }] }; m.carimbar(a, ba, T0 + 10);
  b.cats.push({ id: 'gas', tipo: 'pagar', nome: 'Gás', dia: null }); b.data['gas|2026|1'] = { items: [{ v: 90, d: '', ok: true }] }; m.carimbar(b, bb, T0 + 20);
  const { estado } = m.mesclar(a, b, { desde: T0, agora: T0 + 100 });
  assert.deepEqual(J(estado.cats.map(c => c.id).sort()), ['alu', 'cel', 'gas', 'luz', 'pet', 'sal']);
  assert.equal(itens(estado, 'pet|2026|1').length, 1);
  assert.equal(itens(estado, 'gas|2026|1').length, 1);
});

test('mesclar o mesmo estado com ele mesmo não muda nada (repetir não duplica)', () => {
  const { m, a } = par();
  const { estado, novos } = m.mesclar(a, structuredClone(a), { desde: T0 });
  assert.equal(JSON.stringify(estado.data), JSON.stringify(a.data));
  assert.equal(novos.length, 0);
});

test('dados antigos dos dois lados (sem carimbo): nada se perde nem duplica quando são iguais', () => {
  const m = loadModel(), x = sampleState(m), y = structuredClone(x);
  m.carimbar(x, null, T0); y.data = structuredClone(x.data);
  const { estado } = m.mesclar(x, y, { desde: 0 });
  const total = s => Object.values(s.data).reduce((t, c) => t + c.items.length, 0);
  assert.equal(total(estado), total(x));
});

test('hora do servidor: corrige o relógio errado do aparelho', () => {
  const m = loadModel();
  const real = 1_900_000_000_000;
  m.ajustarRelogio(new Date(real + 3_600_000).toUTCString(), real, real);     // aparelho 1 h atrasado
  assert.ok(Math.abs(m.DIF_RELOGIO - 3_600_000) < 1000);
  m.ajustarRelogio('lixo', real, real);
  assert.ok(Math.abs(m.DIF_RELOGIO - 3_600_000) < 1000, 'resposta inválida mantém a última diferença');
});

test('o serializador guarda exclusões, carimbos de seção e conflitos', () => {
  const m = loadModel(), s = sampleState(m);
  m.carimbar(s, null, T0); s.del = { x: { m: 5, k: 'a|2026|0' } }; s.conflitos = [{ id: 'q', quando: 1 }];
  const ser = m.serializeState(s), volta = m.deserializeState(ser.meta, ser.years);
  assert.deepEqual(J(volta.del), J(s.del));
  assert.deepEqual(J(volta.conflitos), J(s.conflitos));
  assert.equal(volta.data['sal|2026|0'].items[0].id, s.data['sal|2026|0'].items[0].id);
});

test('dados antigos nos dois aparelhos ganham os MESMOS ids: juntar não duplica', () => {
  const m = loadModel(), x = sampleState(m), y = sampleState(m);
  m.garantirIds(x, true); m.garantirIds(y, true);
  const { estado } = m.mesclar(x, y, { desde: 0 });
  const total = s => Object.values(s.data).reduce((t, c) => t + c.items.length, 0);
  assert.equal(total(estado), total(x));
});

test('lançamentos NOVOS na mesma posição em dois aparelhos têm ids diferentes (não se confundem)', () => {
  const { m, a, b } = par();
  const ba = structuredClone(a), bb = structuredClone(b);
  a.data['sal|2026|0'].items.push({ v: 1, d: 'novo-a', ok: true }); m.carimbar(a, ba, T0 + 10);
  b.data['sal|2026|0'].items.push({ v: 2, d: 'novo-b', ok: true }); m.carimbar(b, bb, T0 + 20);
  const { estado } = m.mesclar(a, b, { desde: T0, agora: T0 + 100 });
  assert.deepEqual(J(itens(estado, 'sal|2026|0').map(i => i.d).sort()), ['', 'extra', 'novo-a', 'novo-b']);
});
