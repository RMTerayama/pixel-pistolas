// Equilíbrio da horda: mesma quantidade de zumbis por jogador, vida +45% por jogador extra, mordida que não
// cresce com a sala; caixa garantida a cada onda; e uma simulação de 1 a 4 jogadores chegando à mesma onda.
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./public/shared');
const createHorde = require('./horda');
const createMatch = require('./partida');

function horda(n, map = 6) {
  const g = G.createGame();
  g.loadMap(map);
  const players = new Map(), events = [], waves = [], bites = [];
  for (let i = 1; i <= n; i++) players.set(i, { id: i, x: 40 + i * 16, y: 40, alive: true, hp: 100, maxHp: 100, jump: 0 });
  const h = createHorde(g, players, p => { p.alive = true; }, (p, proj, amount) => bites.push(amount), e => events.push(e), { onWave: w => waves.push(w) });
  for (let i = 0; i < 300 && !h.state().wave; i++) h.tick(1 / 60);
  return { g, h, players, events, waves, bites };
}

test('cada jogador traz a sua parte de zumbis; vida +45% por jogador extra', () => {
  const solo = horda(1), duo = horda(2), quad = horda(4);
  assert.deepEqual([1, 2, 4].map(n => solo.h.difficulty(n)), [1, 2, 4]);
  assert.deepEqual([1, 2, 4].map(n => solo.h.toughness(n)), [1, 1.45, 2.35]);
  // onda 1: 5 infectados por jogador
  assert.deepEqual([solo, duo, quad].map(x => x.h.state().left), [5, 10, 20]);
  assert.deepEqual([solo, duo, quad].map(x => x.h.state().boost), [0, 45, 135]);
  assert.match(duo.events.at(-1).text, /10 infectados • \+45% de vida/);
  assert.doesNotMatch(solo.events.at(-1).text, /de vida/);
  const first = h => { for (let i = 0; i < 120 && !h.mobs.size; i++) h.tick(1 / 60); return [...h.mobs.values()][0]; };
  const a = first(solo.h), b = first(duo.h);
  assert.equal(b.max, Math.round(a.max * 1.45));
});

test('a mordida não cresce com a quantidade de jogadores', () => {
  const mordida = n => {
    const x = horda(n);
    // um zumbi colado no jogador 1
    for (let i = 0; i < 200 && !x.h.mobs.size; i++) x.h.tick(1 / 60);
    const z = [...x.h.mobs.values()][0], p = x.players.get(1);
    Object.assign(z, { x: p.x + 8, y: p.y, cd: 0 });
    for (let i = 0; i < 30 && !x.bites.length; i++) { Object.assign(z, { x: p.x + 8, y: p.y }); x.h.tick(1 / 60); }
    return x.bites[0];
  };
  const um = mordida(1);
  assert.ok(um > 0);
  assert.equal(mordida(4), um);
});

test('onWave: cada onda avisa a partida (10 ondas até a vitória)', () => {
  const x = horda(1);
  assert.deepEqual(x.waves, [1]);
  let res;
  for (let i = 0; i < 60 * 600 && !res; i++) {
    for (const z of x.h.mobs.values()) z.alive = false;        // equipe perfeita: cada zumbi cai na hora
    res = x.h.tick(1 / 60);
  }
  assert.equal(res, 'victory');
  assert.deepEqual(x.waves, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('partida de horda: caixa garantida (que machuca) perto da equipe no começo de cada onda', () => {
  for (let k = 0; k < 6; k++) {
    const incoming = [];
    const match = createMatch((sock, str) => {
      for (const e of JSON.parse(str).e || []) if (e.t === 'incoming') incoming.push(e.gun);
    }, { mode: 'zombie', map: 1 });
    const p = match.join({ name: 'A' }, { id: 0 });
    match.tick(1 / 60, Date.now());
    // o relógio normal de caixas começa em 1 s; a onda 1 começa em 4 s: conta as entregas no instante da onda
    let antes = 0;
    for (let i = 0; i < 60 * 3.9; i++) match.tick(1 / 60, Date.now());
    antes = incoming.length;
    for (let i = 0; i < 30; i++) { p.hp = 100; match.tick(1 / 60, Date.now()); }
    assert.ok(incoming.length > antes, 'chegou caixa com a onda 1');
    const nova = incoming.at(-1);
    assert.ok(nova < 0 || G.GUNS[nova].damage > 0 || G.GUNS[nova].explode, `caixa da onda machuca (${nova})`);
  }
});

test('sem caixas (modificador) a onda não entrega nada', () => {
  const incoming = [];
  const match = createMatch((sock, str) => {
    for (const e of JSON.parse(str).e || []) if (e.t === 'incoming') incoming.push(e.gun);
  }, { mode: 'zombie', map: 1, mods: ['semcaixas'] });
  match.join({ name: 'A' }, { id: 0 });
  for (let i = 0; i < 60 * 6; i++) match.tick(1 / 60, Date.now());
  assert.equal(incoming.length, 0);
});

// ---------- simulação ----------
// Jogadores parados atirando no zumbi mais perto (dano por segundo fixo); a horda de verdade anda, morde e
// manda ondas. Mede a onda alcançada. Com a regra atual, de 1 a 4 jogadores chegam perto da mesma onda.
function simular(n, dps, map = 1) {
  const g = G.createGame();
  g.loadMap(map);
  const spots = [];
  for (let y = 8; y < 16 && spots.length < n; y++) for (let x = 14; x < 26 && spots.length < n; x++) {
    const px = x * 16 + 8, py = y * 16 + 8;
    if (!g.boxHitsWall(px, py, 8) && spots.every(s => Math.hypot(s.x - px, s.y - py) > 30)) spots.push({ x: px, y: py });
  }
  const players = new Map();
  spots.forEach((s, i) => players.set(i + 1, { id: i + 1, ...s, home: s, alive: true, hp: 100, maxHp: 100, jump: 0 }));
  const spawn = p => Object.assign(p, { alive: true, hp: 100, x: p.home.x, y: p.home.y });
  const damage = (p, proj, amount) => { if (p.alive && (p.hp -= amount) <= 0) p.alive = false; };
  const h = createHorde(g, players, spawn, damage, () => {});
  for (let t = 0; t < 1500; t += 1 / 60) {
    if (h.tick(1 / 60)) break;
    for (const p of players.values()) {
      if (!p.alive) continue;
      let alvo = null, perto = 170;
      for (const z of h.mobs.values()) { const d = Math.hypot(z.x - p.x, z.y - p.y); if (z.alive && d < perto) { perto = d; alvo = z; } }
      if (alvo && (alvo.hp -= dps / 60) <= 0) alvo.alive = false;
    }
  }
  return h.state().wave;
}

test('simulação: de 1 a 4 jogadores chegam, em média, à mesma onda (poder de fogo fraco, médio e forte)', t => {
  for (const dps of [40, 80, 120]) {
    const media = [1, 2, 3, 4].map(n => { let s = 0; for (let k = 0; k < 8; k++) s += simular(n, dps); return s / 8; });
    t.diagnostic(`dps ${dps}: ${media.map((m, i) => `${i + 1}j onda ${m.toFixed(1)}`).join(' · ')}`);
    const spread = Math.max(...media) - Math.min(...media);
    assert.ok(spread <= 1.6, `dps ${dps}: diferença de ${spread.toFixed(1)} ondas entre 1 e 4 jogadores (${media.map(m => m.toFixed(1))})`);
  }
});
