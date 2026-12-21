// Regressões da revisão completa: entradas maliciosas, pulo congelado, reconexão, votos de quem saiu,
// lança-granadas nas estatísticas, nomes que poluiriam Object.prototype e configure em rajada.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const G = require('./public/shared');
const createMatch = require('./partida');
const Lobby = require('./lobby');
const { createStats } = require('./estatisticas');

const quieto = { error() {} };
function lugar(dx = 14) {
  for (let y = 2; y < G.MAP_H - 2; y++) for (let x = 2; x < G.MAP_W - 3; x++) {
    const px = x * G.TILE + 8, py = y * G.TILE + 8;
    if (!G.boxHitsWall(px, py, 9) && !G.boxHitsWall(px + dx, py, 9)) return [px, py];
  }
}

test('nome "__proto__" ou "constructor" não polui Object.prototype nem as estatísticas dos outros', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-rev-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = createStats(path.join(dir, 'e.json'), quieto);
  for (const n of ['__proto__', 'constructor', 'Constructor', 'prototype', 'toString']) s.add(n, { abates: 50, armas: { BAZUCA: 9 } });
  s.add('Maria', { partidas: 1, armas: { FACA: 1 } });
  await s.flush();
  assert.equal(({}).abates, undefined);
  assert.equal(Object.abates, undefined);
  assert.deepEqual(s.get('Maria'), { partidas: 1, armas: { FACA: 1 }, n: 'Maria' });
  assert.equal(s.get('constructor'), null);
  assert.equal(s.get('__proto__'), null);
  assert.doesNotThrow(() => s.hall());
});

test('join com visual e nome estranhos não deixa jogador fantasma nem lança erro', () => {
  const m = createMatch(() => {}, {});
  const p = m.join({ name: { toString: 1 }, skin: [{ toString: 1 }, 3, 'x', 99, -5, NaN], token: 'abc' }, { id: 1 });
  assert.equal(p.name, 'Jogador');
  assert.deepEqual(p.skin, [0, 3, 0, 31, 0, 0]);
  assert.equal(m.realPlayers().length, 1);
  // acentos decompostos (NFD) viram o nome certo
  assert.equal(m.join({ name: 'Jose\u0301' }, { id: 2 }).name, 'José');
});

test('mensagens malformadas são ignoradas sem lançar erro', () => {
  const m = createMatch(() => {}, {});
  const p = m.join({ name: 'A' }, { id: 1 });
  m.tick(1 / 60, Date.now());
  const bad = { toString: 1, valueOf: 1 };
  for (const msg of [
    { t: 'in', c: [[bad, bad, bad], ['0x10', 1, 0], [1e999, 1, 0], [true, 1, 0], [5, 'x', 1e308]] },
    { t: 'vote', map: bad }, { t: 'vote', map: '1' }, { t: 'emote', i: bad }, { t: 'emote', i: 1.5 },
    { t: 'err', msg: bad }, { t: 'err', msg: '\x1b[31mvermelho\x07' }, { t: 'tutorial', on: bad },
  ]) assert.doesNotThrow(() => m.receive(p, msg), JSON.stringify(msg));
  assert.equal(p.ack, 5, 'só o seq inteiro valeu');
  assert.ok(Math.abs(p.a) <= Math.PI, 'mira dentro de [-π, π]');
});

test('cliente que para de mandar comandos no ar: o pulo acaba e o gatilho solta (sem invulnerabilidade)', () => {
  const m = createMatch(() => {}, { map: 0 });
  const a = m.join({ name: 'A' }, { id: 1 }), b = m.join({ name: 'B' }, { id: 2 });
  m.tick(1 / 60, Date.now());
  m.receive(a, { t: 'in', c: [[a.ack + 1, G.B.JUMP | G.B.FIRE, 0]] });
  assert.ok(a.jump > 0);
  for (let i = 0; i < 60; i++) m.tick(1 / 60, Date.now());   // 1 s sem comandos
  assert.equal(a.jump, 0, 'desceu');
  assert.equal(a.bits, 0, 'soltou o gatilho');
  void b;
});

test('reconectar: volta com a vida e o lugar de antes e guarda faca, armas e vinganças', () => {
  const m = createMatch(() => {}, { map: 0 });
  const a = m.join({ name: 'A', token: 'tok-a' }, { id: 1 }), b = m.join({ name: 'B' }, { id: 2 });
  m.tick(1 / 60, Date.now());
  const [x, y] = lugar();
  Object.assign(a, { x, y, a: 0, spawnProt: 0, idle: false, knife: 0 });
  Object.assign(b, { x: x + 14, y, spawnProt: 0, idle: false, hp: 1 });
  m.receive(a, { t: 'in', c: [[a.ack + 1, G.B.KNIFE, 0]] });
  m.tick(1 / 60, Date.now());
  assert.equal(b.alive, false);
  Object.assign(a, { hp: 7, x: x + 3, y });
  m.leave(a);
  const volta = m.join({ name: 'A', token: 'tok-a' }, { id: 3 });
  assert.equal(volta.hp, 7, 'sem cura de graça');
  assert.deepEqual([volta.x, volta.y], [x + 3, y], 'no mesmo lugar');
  assert.equal(volta.idle, false, 'sem a proteção de quem acabou de entrar');
  assert.deepEqual([volta.kills, volta.kkills, volta.stabs], [1, 1, 1]);
  assert.deepEqual(volta.armas, { FACA: 1 });
  assert.ok(volta.nemeses instanceof Set);
});

test('a mesma aba reconectando: a conexão antiga recebe "replaced" e é fechada', () => {
  const sent = [];
  const m = createMatch((sock, str) => sent.push([sock.id, JSON.parse(str).t]), { map: 0 });
  let destroyed = false;
  const velho = { id: 1, destroy() { destroyed = true; } };
  m.join({ name: 'A', token: 'tok' }, velho);
  m.join({ name: 'A', token: 'tok' }, { id: 2 });
  assert.ok(sent.some(([id, t]) => id === 1 && t === 'replaced'));
  assert.ok(destroyed);
  assert.equal(m.realPlayers().length, 1);
});

test('votos de quem saiu (sem voltar) não contam', () => {
  let state;
  const m = createMatch((s, str) => { if (s.id === 1) state = JSON.parse(str); }, { map: 2 });
  const a = m.join({ name: 'A' }, { id: 1 }), b = m.join({ name: 'B' }, { id: 2 }), c = m.join({ name: 'C' }, { id: 3 });
  m.tick(1 / 60, Date.now());
  m.tick(G.MODES[0].time + 1, Date.now());
  const [x, y] = state.res.choices;
  m.receive(b, { t: 'vote', map: x }); m.receive(c, { t: 'vote', map: x }); m.receive(a, { t: 'vote', map: y });
  m.leave(b); m.leave(c);                          // sem token: não voltam
  m.tick(16, Date.now());                         // acaba a contagem
  assert.equal(state.map, y, 'venceu o voto de quem ficou');
});

test('abate de lança-granadas conta como LANÇA-GRANADAS, não como granada de mão', () => {
  const m = createMatch(() => {}, { map: 0 });
  const a = m.join({ name: 'A' }, { id: 1 }), b = m.join({ name: 'B' }, { id: 2 });
  m.tick(1 / 60, Date.now());
  const [x, y] = lugar(90);
  Object.assign(a, { x, y, a: 0, spawnProt: 0, idle: false, gun: 12, special: 12, rounds: 4, cool: 0 });
  Object.assign(b, { x: x + 80, y, spawnProt: 0, idle: false, hp: 1 });
  for (let i = 0; i < 90 && b.alive; i++) { m.receive(a, { t: 'in', c: [[a.ack + 1, i === 0 ? G.B.FIRE : 0, 0]] }); m.tick(1 / 60, Date.now()); }
  assert.equal(b.alive, false, 'a granada do lançador abateu');
  assert.deepEqual(a.armas, { 'LANÇA-GRANADAS': 1 });
  assert.equal(a.gkills || 0, 0);
});

test('lobby: configure em rajada não recria a partida a cada mensagem e a última escolha vale', async () => {
  const lobby = new Lobby(() => {});
  const admin = lobby.join({ name: 'A', room: { mode: 'create', name: 'Rajada', game: { mode: 'ffa' } } }, { id: 1 });
  let criadas = 0, atual = admin.room.match;
  for (let i = 0; i < 50; i++) {
    lobby.receive(admin, { t: 'configure', game: { mode: i === 49 ? 'times' : 'ffa' } });
    if (admin.room.match !== atual) { criadas++; atual = admin.room.match; }
  }
  assert.ok(criadas <= 1, `recriou ${criadas} vezes`);
  await new Promise(r => setTimeout(r, 200));
  assert.equal(admin.room.match.game.mode, 'times', 'a última escolha foi aplicada');
});

test('prévia solo: as trocas de texto da página continuam valendo (subtítulo, dica do lobby, botão)', () => {
  const html = require('./previa')();
  assert.match(html, /Prévia solo · Hordas e treino com bot/);
  assert.match(html, /treina contra a Faísca/);
  assert.match(html, /JOGAR OFFLINE/);
  assert.doesNotMatch(html, /Arena LAN ·/);
  assert.doesNotMatch(html, /<script src=/, 'todos os scripts embutidos');
  assert.match(html, /window\.PP_ARTE=\{"manifesto"/, 'arte dos personagens embutida');
});
