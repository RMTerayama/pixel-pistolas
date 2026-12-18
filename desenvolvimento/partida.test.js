const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./public/shared');
const Walls = require('./paredes');
const { pickSpawn } = require('./combate');

function connected(rows) {
  const floor = new Set();
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c !== '#') floor.add(x + ',' + y); }));
  const [start] = floor, seen = new Set([start]), stack = [start];
  while (stack.length) {
    const [x, y] = stack.pop().split(',').map(Number);
    for (const n of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].map(p => p.join(',')))
      if (floor.has(n) && !seen.has(n)) { seen.add(n); stack.push(n); }
  }
  return seen.size === floor.size;
}

test('todos os mapas: 40x24, borda fechada, chão conectado e nascimentos suficientes', t => {
  t.after(() => G.loadMap(0));
  assert(G.MAPS.length >= 4);
  G.MAPS.forEach((def, i) => {
    assert.equal(def.rows.length, 24, def.name);
    assert(def.rows.every(r => r.length === 40), def.name);
    assert(/^#+$/.test(def.rows[0]) && /^#+$/.test(def.rows[23]), def.name);
    assert(def.rows.every(r => r[0] === '#' && r[39] === '#'), def.name);
    assert(connected(def.rows), def.name + ' tem área inalcançável');
    assert(def.rows.join('').split('S').length - 1 >= 8, def.name + ' com poucos nascimentos');
    G.loadMap(i);
    for (const [x, y] of [...G.ZONES, ...G.PICKUPS, ...G.SITES]) assert.notEqual(G.MAP[y][x], '#', `${def.name}: item em parede ${x},${y}`);
  });
});

test('trocar de mapa mantém o mesmo array e volta exatamente ao original', t => {
  t.after(() => G.loadMap(0));
  const ref = G.MAP, arena = G.MAPS[0].rows.slice();
  G.loadMap(2);
  assert.equal(G.MAP, ref);
  assert.equal(G.mapName, G.MAPS[2].name);
  assert.deepEqual(G.MAP, G.MAPS[2].rows);
  G.loadMap(0);
  assert.deepEqual(G.MAP, arena);
});

test('parede quebrada é devolvida antes da troca de mapa (sem buracos no mapa seguinte)', t => {
  t.after(() => G.loadMap(0));
  const walls = new Walls();
  G.loadMap(0);
  walls.blast(56, 40);
  assert(walls.open.size > 0);
  walls.reset();
  G.loadMap(1);
  assert.deepEqual(G.MAP, G.MAPS[1].rows);
  G.loadMap(0);
  assert.deepEqual(G.MAP, G.MAPS[0].rows);
});

test('nascimento usa os pontos do mapa atual', t => {
  t.after(() => G.loadMap(0));
  for (let i = 0; i < G.MAPS.length; i++) {
    G.loadMap(i);
    const p = { id: 1, sock: {}, alive: false };
    const s = pickSpawn(p, new Map(), []);
    assert.equal(G.MAP[Math.floor(s.y / G.TILE)][Math.floor(s.x / G.TILE)], 'S', G.mapName);
  }
});
