// Paredes, muros e cercas com volume em 5 tons (paredes.js): emendas, desenho puro e preparo aos poucos.
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('./public/paredes');
const G = require('./public/shared');
const { abrir } = require('./navegador-falso');

// todos os desenhos usados nos 8 mapas inteiros
const usados = new Map();
for (const def of G.MAPS) for (const [i, j] of P.lista(def, def.rows)) { const q = P.escolha(def, def.rows, i, j); usados.set(P.chave(def.theme, q), [def, q]); }
const L = P.T + 2 * P.M, em = (g, x, y) => g.px[(y + P.M) * L + x + P.M];

test('paredes: todo tema tem desenho; os objetos com mais de um quadradinho têm o material do que sobra', () => {
  for (const def of G.MAPS) {
    assert.ok(P.tem(def.theme), def.theme);
    for (const [, , w, h, kind] of def.props) if (w * h > 1) assert.ok(P.RESTO[kind], kind + ' sem material');
  }
});

test('paredes: cobrem o bloqueio, não batem na borda da grade e saem sempre iguais', () => {
  for (const [nome, [def, q]] of usados) {
    const g = P.desenha(def.theme, q); let n = 0;
    for (let y = 0; y < P.T; y++) for (let x = 0; x < P.T; x++) if (em(g, x, y)) n++;
    const parte = n / P.T ** 2, minimo = ['west', 'farm'].includes(def.theme) ? 0.28 : def.theme === 'beach' ? 0.6 : 0.85;
    assert.ok(parte > minimo, `${nome}: só ${(parte * 100).toFixed(0)}% aparece`);
    // do lado livre o contorno precisa caber na margem
    for (let k = 0; k < L; k++) for (const [livre, p] of [[!q.N, k], [!q.S, (L - 1) * L + k], [!q.O, k * L], [!q.L, k * L + L - 1]]) assert.ok(!livre || !g.px[p], nome + ' cortado na borda');
  }
  const [def, q] = usados.values().next().value;
  assert.deepEqual(P.desenha(def.theme, q).px, P.desenha(def.theme, q).px);
});

test('paredes: do lado ligado o desenho chega até a beirada (muro sem fresta)', () => {
  for (const [nome, [def, q]] of usados) {
    const g = P.desenha(def.theme, q), algum = f => Array.from({ length: P.T }, (_, k) => f(k)).some(Boolean);
    if (q.L) assert.ok(algum(k => em(g, P.T - 1, k) && em(g, P.T, k)), nome + ' leste');
    if (q.O) assert.ok(algum(k => em(g, 0, k) && em(g, -1, k)), nome + ' oeste');
    if (q.S) assert.ok(algum(k => em(g, k, P.T - 1) && em(g, k, P.T)), nome + ' sul');
    if (q.N) assert.ok(algum(k => em(g, k, 0) && em(g, k, -1)), nome + ' norte');
  }
});

test('paredes: vizinhas concordam se estão ligadas, com o mapa inteiro e com objetos abertos', () => {
  for (const def of G.MAPS) {
    const furado = def.rows.map(r => r);
    for (const [i, j, w, h] of def.props) if (w * h > 1) furado[j] = furado[j].slice(0, i) + '.' + furado[j].slice(i + 1);
    for (const grid of [def.rows, furado]) {
      const lista = P.lista(def, grid), dentro = new Set(lista.map(String));
      for (const [i, j] of lista) {
        const q = P.escolha(def, grid, i, j);
        assert.doesNotThrow(() => P.desenha(def.theme, q));
        if (q.L && dentro.has([i + 1, j].join())) { const v = P.escolha(def, grid, i + 1, j); if (!v.de && !q.de) assert.ok(v.O, `${def.name} ${i},${j}`); }
        if (q.S && dentro.has([i, j + 1].join())) { const v = P.escolha(def, grid, i, j + 1); if (!v.de && !q.de) assert.ok(v.N, `${def.name} ${i},${j}`); }
      }
    }
  }
});

test('paredes: o preparo aos poucos termina e a pintura dos 8 mapas não dá erro', () => {
  const b = abrir();
  const n = b.eval('GAME.MAPS.map(d => { let n = 0; while (Objetos.adianta(d) && n < 500) n++; return n; })');
  assert.ok(n.every(x => x > 5 && x < 200), n.join());
  for (let i = 0; i < G.MAPS.length; i++) b.eval(`Ambiente.preview(document.createElement('canvas'), ${i})`);
  assert.deepEqual(b.errors, []);
});
