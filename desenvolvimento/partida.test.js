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

const createMatch = require('./partida');
const half = G.MAP_W * G.TILE / 2;
const center = ([x, y]) => ({ x: x * G.TILE + 8, y: y * G.TILE + 8 });

test('todos os mapas: bases, nascimentos por lado, itens e faixas válidos', t => {
  t.after(() => G.loadMap(0));
  assert(G.MAPS.length >= 6);
  G.MAPS.forEach((def, i) => {
    G.loadMap(i);
    const name = def.name;
    assert.equal(def.bases.length, 2, name);
    const [red, blue] = G.BASES.map(center);
    assert(red.x < half && blue.x > half, `${name}: bases fora do lado do time`);
    for (const b of [red, blue]) assert(!G.boxHitsWall(b.x, b.y, G.RADIUS), `${name}: base encostada na parede`);
    let left = 0, right = 0;
    def.rows.forEach(row => [...row].forEach((c, x) => { if (c === 'S') x < G.MAP_W / 2 ? left++ : right++; }));
    assert(left >= 4 && right >= 4, `${name}: nascimentos ${left}/${right}`);
    assert.equal(def.zones.length, 4, name);
    assert.equal(def.pickups.length, 5, `${name}: 4 curas + raio por último`);
    assert(def.sites.length >= 8, name);
    for (const [x, y] of [...def.zones, ...def.pickups, ...def.sites, ...def.bases])
      assert(x > 0 && y > 0 && x < G.MAP_W - 1 && y < G.MAP_H - 1, `${name}: ${x},${y} fora do mapa`);
    for (const s of G.SITES.map(center)) assert(!G.boxHitsWall(s.x, s.y, 7), `${name}: entrega encostada ${s.x},${s.y}`);
    for (const [a, b] of [...G.LANES.rows, ...G.LANES.cols]) assert(Number.isInteger(a) && b >= a, name);
  });
});

test('sala criada no mapa escolhido; mapa inválido volta para o primeiro (Velho Oeste)', () => {
  const open = game => createMatch(() => {}, game).info();
  assert.equal(open({ map: 4 }).map, 'Porto');
  assert.equal(open({ map: 5, mode: 'bandeira' }).map, 'Parque');
  assert.equal(open({ map: 42 }).map, 'Velho Oeste');
  assert.equal(open(undefined).map, 'Velho Oeste');
});

test('treino solo respeita o mapa escolhido', () => {
  let state;
  const match = createMatch((sock, s) => { state = JSON.parse(s); }, { map: 5, mode: 'times', mods: ['vidabaixa'] });
  match.join({ name: 'Solo' }, {});
  match.tick(1 / 60, Date.now());
  assert.equal(state.practice, true);
  assert.equal(state.map, 5);
  assert.equal(state.md.id, 'ffa');
  assert.equal(state.md.hp, 50);
});

test('fim de partida oferece até 6 outros mapas (nunca o atual) e o cartão SURPRESA na votação', () => {
  const vistos = new Set();
  for (let k = 0; k < 30; k++) {
    let state;
    const match = createMatch((sock, s) => { if (sock.id === 0) state = JSON.parse(s); }, { map: 2 });
    match.join({ name: 'A' }, { id: 0 }); match.join({ name: 'B' }, { id: 1 });
    match.tick(1 / 60, Date.now());
    match.tick(G.MODES[0].time + 1, Date.now());
    assert.equal(state.match[0], 2);
    const maps = state.res.choices.filter(i => i >= 0);
    assert.equal(maps.length, Math.min(6, G.MAPS.length - 1));
    assert.ok(!maps.includes(2), 'o mapa atual não entra');
    assert.equal(new Set(maps).size, maps.length);
    assert.deepEqual(maps, [...maps].sort((a, b) => a - b), 'em ordem, para os cartões não pularem de lugar');
    assert.equal(state.res.choices.at(-1), -1);
    maps.forEach(i => vistos.add(i));
  }
  assert.equal(vistos.size, G.MAPS.length - 1, 'o sorteio passa por todos os outros mapas');
});

test('votação: os mapas jogados há pouco ficam de fora quando há outros', () => {
  let state;
  const match = createMatch((sock, s) => { if (sock.id === 0) state = JSON.parse(s); }, { map: 0 });
  match.join({ name: 'A' }, { id: 0 }); match.join({ name: 'B' }, { id: 1 });
  match.tick(1 / 60, Date.now());
  match._startMatch(1); match._startMatch(2); match._startMatch(3);     // jogou 0, 1 e 2; agora está no 3
  match.tick(G.MODES[0].time + 1, Date.now());
  const maps = state.res.choices.filter(i => i >= 0);
  assert.ok(!maps.includes(3));
  if (G.MAPS.length - 1 - 3 >= 6) for (const i of [0, 1, 2]) assert.ok(!maps.includes(i), `mapa ${i} saiu há pouco`);
  else assert.ok(G.MAPS.map((_, i) => i).filter(i => i > 3).every(i => maps.includes(i)), 'os não jogados entram primeiro');
});

test('bandeira e eliminação em cada mapa: bandeiras nas bases e cada time do seu lado', () => {
  for (let i = 0; i < G.MAPS.length; i++) for (const mode of ['bandeira', 'eliminacao']) {
    let state;
    const match = createMatch((sock, s) => { if (sock.id === 0) state = JSON.parse(s); }, { map: i, mode });
    const ps = [0, 1, 2, 3].map(id => match.join({ name: 'J' + id }, { id }));
    match.tick(1 / 60, Date.now());
    const where = `${G.MAPS[i].name}/${mode}`;
    for (const p of ps) assert.equal(p.x < half ? 0 : 1, p.team, `${where}: ${p.name} nasceu no lado errado`);
    if (mode === 'bandeira') {
      G.loadMap(i);
      state.md.fl.forEach(([x, y, carrier, home], team) => {
        const base = center(G.BASES[team]);
        assert.deepEqual([x, y, carrier, home], [base.x, base.y, 0, 1], where);
      });
      G.loadMap(0);
    }
  }
});
