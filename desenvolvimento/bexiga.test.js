const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

const BEXIGA = G.GUNS.findIndex(g => g.splash);

// Sala com n humanos num corredor livre; a atira a bexiga para a direita
function sala(n = 2) {
  const seen = { state: null, events: [] };
  const match = createMatch((sock, str) => {
    if (sock.id !== 0) return;
    seen.state = JSON.parse(str);
    seen.events.push(...seen.state.e);
  }, { mode: 'ffa' });
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(match.join({ name: 'J' + i }, { id: i }));
  const tick = (dt = 1 / 60) => match.tick(dt, Date.now());
  let lane;
  for (let y = 24; y < G.MAP_H * G.TILE - 24 && !lane; y += 4)
    for (let x = 24; x < G.MAP_W * G.TILE - 200 && !lane; x += 4) {
      let ok = true;
      for (let d = -10; d <= 170 && ok; d += 2) ok = !G.boxHitsWall(x + d, y, G.RADIUS + 2);
      if (ok) lane = { x, y };
    }
  const send = (p, bits, a = 0) => match.receive(p, { t: 'in', c: [[p.ack + 1, bits, a]] });
  function jogar(a, angle = 0) {
    Object.assign(a, { gun: BEXIGA, special: BEXIGA, rounds: G.GUNS[BEXIGA].ammo, cool: 0 });
    send(a, G.B.FIRE | G.B.AIM, angle); tick();
    send(a, 0, angle);
  }
  function prontos() {
    ps.forEach((p, i) => Object.assign(p, { spawnProt: 0, idle: false, jump: 0, x: 600 - i * 30, y: lane.y }));
    tick();
  }
  const ev = t => seen.events.filter(e => e.t === t);
  return { match, ps, seen, tick, lane, send, jogar, prontos, ev };
}

test('bexiga vem nas caixas, não machuca e empurra quem acertou', () => {
  const { ps: [a, b], tick, lane, jogar, prontos, ev, seen, send } = sala();
  assert.ok(BEXIGA > 0 && !G.GUNS[BEXIGA].damage);
  prontos();
  Object.assign(a, { x: lane.x, y: lane.y }); Object.assign(b, { x: lane.x + 50, y: lane.y });
  jogar(a);
  for (let i = 0; i < 20 && !ev('splash').length; i++) tick();
  const sp = ev('splash')[0];
  assert.ok(sp, 'estourou');
  assert.ok(sp.ids.includes(b.id));
  const x0 = b.x;
  for (let i = 0; i < 30; i++) { send(b, 0); tick(); }   // o cliente manda comando todo quadro, mesmo parado
  assert.ok(b.x - x0 > 15, `empurrou ${b.x - x0} px`);
  assert.equal(b.hp, 100);
  assert.equal(ev('hit').length, 0, 'sem dano');
  assert.equal(ev('spark').length, 0);
  assert.equal(seen.state.pd.length, 1, 'deixou poça');
});

test('poça escorrega quem pisa e seca depois de alguns segundos', () => {
  const { ps: [a, b], tick, lane, jogar, prontos, seen, send } = sala();
  prontos();
  Object.assign(a, { x: lane.x, y: lane.y }); Object.assign(b, { x: 900, y: 900, alive: false });
  jogar(a, Math.PI);                             // para trás: estoura na parede ou no fim do alcance
  for (let i = 0; i < 60; i++) tick();
  const [px, py, r] = seen.state.pd[0];
  assert.ok(r > 0);
  // anda dentro da poça e solta: continua deslizando
  Object.assign(a, { x: px + 8, y: py, vx: 0, vy: 0, kx: 0, ky: 0 });     // fora da parede, dentro da poça
  for (let i = 0; i < 12; i++) { send(a, G.B.R); tick(); }
  const x1 = a.x;
  assert.ok(a.x - px < r, 'ainda dentro da poça');
  for (let i = 0; i < 8; i++) { send(a, 0); tick(); }
  assert.ok(a.x - x1 > 1.5, `deslizou ${a.x - x1}`);
  // e seca
  for (let t = 0; t < G.SPLASH.life + 0.5; t += 1 / 60) tick();
  assert.equal(seen.state.pd, undefined);
});

test('quem joga encostado leva o próprio banho (empurrão para trás)', () => {
  const { ps: [a], tick, jogar, prontos, ev, send } = sala();
  prontos();
  let spot = null;
  for (let y = 12; y < G.MAP_H * G.TILE && !spot; y += 2)
    for (let x = 20; x < G.MAP_W * G.TILE - 20 && !spot; x += 2)
      if (!G.boxHitsWall(x, y, G.RADIUS) && !G.boxHitsWall(x, y + 30, G.RADIUS) && G.isWall(x, y - 9)) spot = { x, y };
  Object.assign(a, spot);
  jogar(a, -Math.PI / 2);
  for (let i = 0; i < 30; i++) { send(a, 0, -Math.PI / 2); tick(); }
  assert.ok(ev('splash')[0].ids.includes(a.id));
  assert.ok(a.y > spot.y + 5, 'foi empurrado para longe da parede');
  assert.equal(a.hp, 100);
});

test('predição: kx/ky e as poças do estado reproduzem o servidor', () => {
  const { ps: [a, b], tick, lane, jogar, prontos, seen, send } = sala();
  prontos();
  Object.assign(a, { x: lane.x, y: lane.y }); Object.assign(b, { x: lane.x + 40, y: lane.y });
  jogar(a);
  for (let i = 0; i < 12; i++) tick();
  const sp = seen.state.p.find(p => p.id === b.id);
  assert.ok(sp.kx > 0, 'manda o empurrão');
  const C = G.createGame();
  C.loadMap(seen.state.map);
  C.setPuddles(seen.state.pd.map(d => d.slice(0, 3)));
  const base = { x: sp.x, y: sp.y, jump: sp.j, jcd: sp.jc, dc: sp.dc, vx: sp.vx || 0, vy: sp.vy || 0, kx: sp.kx, ky: sp.ky || 0 };
  for (const bits of [G.B.U, G.B.U, 0, G.B.L, 0, 0, G.B.D, 0]) { send(b, bits); tick(); C.step(base, bits, G.STEP); }
  assert.ok(Math.hypot(base.x - b.x, base.y - b.y) < 0.3, `diferença ${base.x - b.x}, ${base.y - b.y}`);
});
