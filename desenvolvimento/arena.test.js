const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./public/shared');
const Walls = require('./paredes');
const { B, STEP } = G;

test('dash bloqueado não consome carga e a recarga termina no passo 180', () => {
  const p = { x: 24, y: 24 };
  G.step(p, B.DASH | B.L, STEP);
  assert.equal(p.dc, 0);
  G.step(p, B.DASH | B.R, STEP);
  assert.equal(p.dc, 3);
  for (let i = 1; i < 180; i++) {
    p.dc = Math.round(p.dc * 100) / 100;
    G.step(p, 0, STEP);
    assert(p.dc > 0);
  }
  const before = p.x;
  G.step(p, B.DASH | B.R, STEP);
  assert(p.x > before + 44);
});

test('destruição altera a colisão, respeita a borda e reconstrói aos poucos', t => {
  const walls = new Walls();
  t.after(() => walls.reset());
  const original = G.MAP.slice();
  const tick = dt => walls.update(dt, new Map(), [], []);
  const p = { x: 88, y: 40 };
  G.step(p, B.DASH | B.D, STEP);
  assert.equal(p.dc, 0);
  walls.blast(88, 40);
  const count = walls.open.size;
  assert(count > 1);
  assert(G.isWall(88, 8));
  assert(!G.isWall(88, 56));
  G.step(p, B.DASH | B.D, STEP);
  assert(p.y > 80);
  tick(14.99);
  assert.equal(walls.open.size, count);
  tick(0.01);
  assert.equal(walls.open.size, count - 1);
  tick(6);
  assert.deepEqual(G.MAP, original);
});

test('segunda explosão reinicia prazo e parede ocupada só volta quando livre', t => {
  const walls = new Walls();
  t.after(() => walls.reset());
  const players = new Map([[1, { x: 88, y: 56, alive: true }]]);
  walls.blast(88, 40);
  walls.update(14, players, [], []);
  walls.blast(88, 40);
  const count = walls.open.size;
  walls.update(14, players, [], []);
  assert.equal(walls.open.size, count);
  walls.update(10, players, [], []);
  assert.equal(walls.open.size, 1);
  assert(!G.isWall(88, 56));
  players.clear();
  walls.update(STEP, players, [{ x: 88, y: 56 }], []);
  assert(!G.isWall(88, 56));
  walls.update(STEP, players, [], []);
  assert(G.isWall(88, 56));
});
