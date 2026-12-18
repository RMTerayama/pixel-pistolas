const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

function duel() {
  const sent = [];
  const match = createMatch((sock, msg) => sent.push(JSON.parse(msg)));
  const a = match.join({ name: 'Ana' }, { id: 'a' });
  const b = match.join({ name: 'Beto' }, { id: 'b' });
  const c = match.join({ name: 'Caio' }, { id: 'c' });   // 3 jogadores: sem bot de treino
  for (const p of [a, b, c]) { p.spawnProt = 0; p.idle = false; }
  // arena: chão livre em volta de (40, 40); Caio longe
  Object.assign(a, { x: 40, y: 40, a: 0 });
  Object.assign(b, { x: 55, y: 40 });
  Object.assign(c, { x: 300, y: 200 });
  let seq = 0;
  const stab = (angle = 0) => match.receive(a, { t: 'in', c: [[++seq, G.B.KNIFE, angle]] });
  return { match, a, b, sent, stab };
}

test('facada acerta de perto, à frente, e respeita a recarga', () => {
  const { match, a, b, sent, stab } = duel();
  stab();
  assert.equal(b.hp, G.MAX_HP - G.KNIFE.damage);
  stab();                                   // ainda em recarga
  assert.equal(b.hp, G.MAX_HP - G.KNIFE.damage);
  match.tick(G.KNIFE.cd + 0.01, Date.now());
  Object.assign(a, { x: 40, y: 40 }); Object.assign(b, { x: 55, y: 40 });
  stab();
  assert.equal(b.alive, false);
  match.tick(0.01, Date.now());
  const events = sent.flatMap(m => m.e || []);
  assert(events.some(e => e.t === 'slash' && e.hit));
  assert(events.some(e => e.t === 'kill' && e.knife && e.killer === 'Ana'));
  assert.equal(a.hits || 0, 0, 'facada não conta na precisão dos tiros');
});

test('facada erra atrás, longe e em quem está pulando', () => {
  const { b, stab, a, match } = duel();
  stab(Math.PI);                            // virado para o outro lado
  assert.equal(b.hp, G.MAX_HP);
  match.tick(G.KNIFE.cd + 0.01, Date.now());
  Object.assign(a, { x: 40, y: 40 }); Object.assign(b, { x: 40 + G.KNIFE.reach + G.RADIUS + 3, y: 40 });
  stab();
  assert.equal(b.hp, G.MAX_HP);
  match.tick(G.KNIFE.cd + 0.01, Date.now());
  Object.assign(a, { x: 40, y: 40 }); Object.assign(b, { x: 55, y: 40, jump: G.JUMP_TIME });
  stab();
  assert.equal(b.hp, G.MAX_HP);
});
