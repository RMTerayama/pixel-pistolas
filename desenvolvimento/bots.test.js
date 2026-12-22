// Bots: quem é bot, o encontro de dois bots e (bots.js) o preenchimento da sala.
const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const treino = require('./treino');
const shared = require('./public/shared');
const DT = 1 / 60;

test('só a Faísca é marcada como bot; quem joga, não', () => {
  const m = createMatch(() => {}, { mode: 'ffa' });
  const a = m.join({ name: 'A' }, {}); m.tick(DT, Date.now());
  assert.equal(a.bot, false);
  assert.equal(m.info().count, 1, 'a Faísca não conta como pessoa');
  assert.deepEqual(m.realPlayers().map(p => p.name), ['A']);
});

test('dois bots com dois caminhos do mesmo tamanho entre eles se encontram (sem vaivém espelhado)', () => {
  const G = shared.createGame(), train = treino.forGame(G);
  G.loadMap(4);                                         // Porto: nestes pontos eles nunca se achavam
  for (const [ax, ay, bx, by] of [[585, 186.5, 55, 197.5], [55, 186.5, 425, 197.5], [585, 186.5, 215, 197.5]]) {
    const novo = (x, y) => ({ x, y, a: 0, alive: true, hp: 100, spawnProt: 0, idle: false, gun: 0, special: 0, blade: 0, dc: 0, jump: 0, jcd: 0, hv: 0, vx: 0, vy: 0, kx: 0, ky: 0 });
    const a = novo(ax, ay), b = novo(bx, by);
    let s = 0;
    for (; s < 60 && !(a.reaction > 0.3); s += DT) { train(a, b, DT); train(b, a, DT); }
    assert.ok(s < 60, `de ${ax},${ay} e ${bx},${by} não se acharam em 60 s`);
  }
});

test('horda: ninguém da equipe machuca ninguém', () => {
  const { createRules } = require('./modos'), players = new Map();
  const r = createRules({ mode: 'zombie' }, { players, emit() {}, spawn() {}, clear() {} });
  const gente = { id: 1, bot: false }, bot = { id: 2, bot: true }, zumbi = { id: -1 };
  assert.ok(r.friendly(gente, bot)); assert.ok(r.friendly(bot, gente));
  assert.ok(!r.friendly(gente, zumbi)); assert.ok(!r.friendly(zumbi, bot)); assert.ok(!r.friendly(gente, gente));
});
