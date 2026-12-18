const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./public/shared');
const Temas = require('./public/temas');

// contexto 2D de mentira: só conta os retângulos pintados
function fakeCanvas() {
  const g = { rects: 0, texts: 0, fillStyle: '', font: '', textAlign: '', textBaseline: '' };
  g.fillRect = (x, y, w, h) => { assert(Number.isFinite(x + y + w + h)); g.rects++; };
  g.fillText = () => { g.texts++; };
  g.save = g.restore = g.translate = () => {};
  return g;
}

test('todo mapa é um lugar temático e todo objeto tem desenho', () => {
  const names = new Set();
  for (const def of G.MAPS) {
    assert(def.theme, `${def.name} sem tema`);
    names.add(def.name);
    const kinds = Temas.kinds(def.theme);
    if (!kinds) { assert(['farm', 'city'].includes(def.theme), def.name); continue; }
    for (const [x, y, w, h, kind] of def.props) assert(kinds.includes(kind), `${def.name}: objeto ${kind} em ${x},${y} sem desenho`);
    assert(Temas.fauna[def.theme], `${def.name} sem bichos`);
  }
  assert.equal(names.size, G.MAPS.length, 'nomes de mapa repetidos');
});

test('a pintura de cada tema cobre o mapa inteiro, também com parede quebrada', () => {
  for (const def of G.MAPS) {
    if (!Temas.kinds(def.theme)) continue;
    const g = fakeCanvas();
    assert.equal(Temas.paint(g, def, def.rows), true);
    assert(g.rects >= 40 * 24, def.name);
    // granada abriu um objeto: ele não é desenhado e o mapa continua pintável
    const [x, y] = def.props[0];
    const broken = def.rows.map((r, j) => j === y ? r.slice(0, x) + '.' + r.slice(x + 1) : r);
    assert.equal(Temas.paint(fakeCanvas(), def, broken), true);
  }
});
