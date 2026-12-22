// Lança-chamas: queimadura (duração, não acumula, água apaga, quem leva o abate) e o combinado do balanço.
const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');
const FOGO = G.GUNS.findIndex(g => g.flame), DT = 1 / 60;

function sala(map = 0, n = 2, game = {}) {
  const evs = []; let estado = null;
  const m = createMatch((s, x) => { if (s.id === 0) { estado = JSON.parse(x); evs.push(...estado.e); } }, { mode: 'ffa', map, mods: ['semcaixas'], ...game });
  const ps = Array.from({ length: n }, (_, i) => m.join({ name: 'J' + i }, { id: i }));
  const passo = (k = 1) => { for (let i = 0; i < k; i++) m.tick(DT, Date.now()); };
  passo();
  ps.forEach((p, i) => Object.assign(p, { spawnProt: 0, idle: false, jump: 0, x: 100 + i * 25, y: 40, a: 0 }));
  const chama = (a, k = 1) => { for (let i = 0; i < k; i++) { Object.assign(a, { gun: FOGO, special: FOGO, rounds: 60, cool: 0, bits: G.B.FIRE | G.B.AIM, cmdAge: 0 }); m.tick(DT, Date.now()); a.bits = 0; } };
  return { m, ps, passo, chama, evs, estado: () => estado };
}
const queimas = (r, id) => r.evs.filter(e => e.t === 'hit' && e.id === id && e.bn);

test('queimadura: continua ~1,5 s depois da última chama, em passos de 0,25 s, e depois para', () => {
  const r = sala(), [a, b] = r.ps;
  r.chama(a); for (let i = 0; i < 30 && !b.burn; i++) r.passo();
  assert.ok(b.burn, 'pegou fogo');
  r.passo();
  assert.equal(r.estado().p.find(p => p.id === b.id).qm, 1, 'o cliente fica sabendo');
  const hp = b.hp; r.passo(120);
  assert.equal(b.burn, null);
  assert.equal(hp - b.hp, G.BURN.damage * Math.round(G.BURN.time / G.BURN.every));
  const depois = b.hp; r.passo(60); assert.equal(b.hp, depois);
  assert.equal(r.estado().p.find(p => p.id === b.id).qm, undefined);
});

test('queimadura não acumula: várias chamas seguidas queimam no mesmo ritmo e não contam como tiro certeiro', () => {
  const r = sala(), [a, b] = r.ps;
  b.hp = b.maxHp = 1000;
  r.chama(a, 12); r.passo(30);
  const antes = queimas(r, b.id).length, hits = a.hits;
  r.passo(30);
  assert.ok(queimas(r, b.id).length - antes <= 2, 'no máximo uma a cada 0,25 s');
  assert.equal(a.hits, hits);
  assert.ok(queimas(r, b.id).every(e => e.amount === G.BURN.damage && e.angle === undefined));
});

test('água apaga: mar da Praia e poça; pulando por cima, não', () => {
  const praia = G.MAPS.findIndex(m => m.sea !== undefined);
  const r = sala(praia), [a, b] = r.ps;
  const g = G.createGame(); g.loadMap(praia);
  const seco = { x: 0, y: 0 }, mar = { x: 0, y: 0 }, fundo = (g.MAPS[praia].sea + 1) * g.TILE;
  for (let y = 12; y < 370; y += 4) for (let x = 200; x < 440; x += 4) if (!g.boxHitsWall(x, y, 8)) Object.assign(y < fundo - 8 ? mar : y > fundo + 8 ? seco : {}, { x, y });
  const acende = onde => { Object.assign(b, onde, { hp: 100, jump: 0, burn: { owner: a.id, gun: FOGO, left: 1.5, next: 0.25 } }); r.evs.length = 0; r.passo(); };
  acende(seco); assert.ok(b.burn, 'na areia continua');
  acende(mar); assert.equal(b.burn, null); assert.ok(r.evs.some(e => e.t === 'apagou' && e.id === b.id));
  acende({ ...mar }); r.passo(60); assert.equal(b.hp, 100, 'apagado não tira mais vida');
  Object.assign(b, mar, { jump: 0.4, burn: { owner: a.id, gun: FOGO, left: 1.5, next: 0.25 } }); r.passo(); assert.ok(b.burn, 'no ar não encosta na água');
});

test('quem acendeu leva o abate pela queimadura, mesmo já sem o lança-chamas; renascer apaga', () => {
  const r = sala(), [a, b] = r.ps;
  Object.assign(b, { hp: 2, burn: { owner: a.id, gun: FOGO, left: 1.5, next: 0.25 } });
  r.passo(20);
  const k = r.evs.find(e => e.t === 'kill');
  assert.equal(k.kid, a.id); assert.equal(k.w, FOGO); assert.equal(a.kills, 1);
  r.passo(60 * 4);
  assert.ok(b.alive); assert.equal(b.burn, null); assert.equal(b.hp, 100);
});

test('quem acendeu saiu da sala: a queimadura não quebra a partida', () => {
  const r = sala(0, 3), [a, b, c] = r.ps;
  Object.assign(c, { hp: 2, burn: { owner: b.id, gun: FOGO, left: 1.5, next: 0.25 } });
  r.m.leave(b); r.passo(30);
  assert.equal(c.alive, false);
});

test('na horda o zumbi pega fogo, com o dano menor contra zumbis', () => {
  const r = sala(0, 1, { mode: 'zombie' }), [a] = r.ps;
  for (let i = 0; i < 600 && !(r.estado().horde?.list.length); i++) { a.hp = 100; r.passo(); }
  const z = r.estado().horde.list[0];
  r.evs.length = 0;
  for (let i = 0; i < 60 * 40 && !r.evs.some(e => e.t === 'hit' && e.id < 0 && e.bn); i++) {
    const alvo = r.estado().horde.list.map(q => [Math.hypot(q[1] - a.x, q[2] - a.y), q]).sort((p, q) => p[0] - q[0])[0];
    a.hp = 100; if (alvo) a.a = Math.atan2(alvo[1][2] - a.y, alvo[1][1] - a.x);
    r.chama(a);
  }
  const direto = r.evs.find(e => e.t === 'hit' && e.id < 0 && !e.bn && !e.knife);
  assert.ok(z && direto); assert.equal(direto.amount, G.GUNS[FOGO].mob);
  assert.ok(r.evs.some(e => e.t === 'hit' && e.id < 0 && e.bn));
});
