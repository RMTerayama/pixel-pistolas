const test = require('node:test');
const assert = require('node:assert/strict');
const { pickSpawn, bearing } = require('./combate');
const G = require('./public/shared');

test('renascimento distante do agressor e fora do alcance de granada', () => {
  const killer = { alive: true, x: 24, y: 24 };
  const grenade = { x: 616, y: 360 };
  for (let i = 0; i < 100; i++) {
    const s = pickSpawn({ killerId: 2 }, new Map([[2, killer]]), [grenade]);
    assert(Math.hypot(s.x - killer.x, s.y - killer.y) > 500);
    assert(Math.hypot(s.x - grenade.x, s.y - grenade.y) > G.BLAST);
  }
});

test('a direção usa a trajetória final e o centro da explosão', () => {
  const p = { x: 50, y: 80 };
  assert.equal(Math.abs(bearing({ vx: 100, vy: 0 }, p, false)), Math.PI);
  assert.equal(bearing({ vx: 0, vy: -100 }, p, false), Math.PI / 2);
  assert.equal(bearing({ x: 50, y: 55 }, p, true), -Math.PI / 2);
  assert.equal(bearing(p, p, true), null);
});
