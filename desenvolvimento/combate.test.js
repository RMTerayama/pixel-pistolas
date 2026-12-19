const test = require('node:test');
const assert = require('node:assert/strict');
const { pickSpawn, bearing } = require('./combate');
const createMatch = require('./partida');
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

test('horda (coop): renasce perto de companheiros vivos e longe dos zumbis', () => {
  const ally = { id: 1, alive: true, x: 40, y: 40 };
  const players = new Map([[ally.id, ally]]);
  const zumbis = new Map([[-1, { alive: true, x: 600, y: 40 }], [-2, { alive: true, x: 40, y: 344 }],
    [-3, { alive: true, x: 600, y: 344 }], [-4, { alive: true, x: 440, y: 344 }]]);
  const eu = { id: 2, killerId: -1 };
  players.set(eu.id, eu);
  // coop: (40,40) é o ponto colado no companheiro e o mais longe dos zumbis
  for (let i = 0; i < 80; i++) {
    const s = pickSpawn(eu, players, [], { coop: true, zombies: zumbis });
    assert.deepEqual(s, { x: 40, y: 40 }, 'nasce junto do companheiro vivo');
    for (const z of zumbis.values()) assert.ok(Math.hypot(s.x - z.x, s.y - z.y) >= 85, 'longe dos zumbis');
  }
  // sem coop (todos contra todos): o mesmo companheiro é rival e o nascimento se afasta dele
  for (let i = 0; i < 80; i++) {
    const s = pickSpawn(eu, players, []);
    assert.ok(Math.hypot(s.x - ally.x, s.y - ally.y) >= 85, 'em FFA não nasce colado no rival');
  }
});

test('partida na horda nasce o segundo jogador junto do primeiro (coop)', () => {
  const m = createMatch(() => {}, { mode: 'zombie', map: 0 });
  const a = m.join({ name: 'A' }, {});
  const b = m.join({ name: 'B' }, {});
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) <= 32, `B nasceu perto de A (${a.x},${a.y}) x (${b.x},${b.y})`);
});
