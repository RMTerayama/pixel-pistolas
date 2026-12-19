// Conquistas: cada regra desbloqueia com a jogada certa, uma vez por nome (gravada nas estatísticas),
// nunca no treino com a Faísca, e o aviso vai só para quem ganhou.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const G = require('./public/shared');
const createMatch = require('./partida');
const { createStats } = require('./estatisticas');

const quieto = { error() {} };
// partida com N jogadores; guarda as conquistas que chegaram em cada socket
function sala(n, game = { map: 0, mode: 'ffa' }, opts = {}) {
  const got = new Map();
  const match = createMatch((sock, str) => {
    const m = JSON.parse(str);
    for (const e of m.e || []) if (e.t === 'conquista' && e.id === sock.pid) {
      if (!got.has(sock.pid)) got.set(sock.pid, []);
      got.get(sock.pid).push(e.k);
    }
  }, game, opts);
  const ps = [];
  for (let i = 0; i < n; i++) {
    const sock = { id: i };
    const p = match.join({ name: 'J' + i }, sock);
    sock.pid = p.id; ps.push(p);
  }
  match.tick(1 / 60, Date.now());
  const of = p => got.get(p.id) || [];
  return { match, ps, of, tick: (k = 1) => { for (let i = 0; i < k; i++) match.tick(1 / 60, Date.now()); } };
}
// lugar aberto para dois jogadores lado a lado
function lugar() {
  for (let y = 2; y < G.MAP_H - 2; y++) for (let x = 2; x < G.MAP_W - 3; x++) {
    const px = x * G.TILE + 8, py = y * G.TILE + 8;
    if (!G.boxHitsWall(px, py, 9) && !G.boxHitsWall(px + 14, py, 9)) return [px, py];
  }
}
// facada fatal de "a" em "b"
function facada(s, a, b) {
  const [x, y] = lugar();
  Object.assign(a, { x, y, a: 0, spawnProt: 0, idle: false, knife: 0, alive: true });
  Object.assign(b, { x: x + 14, y, spawnProt: 0, idle: false, hp: 1, alive: true });
  s.match.receive(a, { t: 'in', c: [[a.ack + 1, G.B.KNIFE, 0]] });
  s.tick();
  assert.equal(b.alive, false, `${a.name} abateu ${b.name}`);
}
function arquivo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-conq-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'estatisticas.json');
}

test('lista: ids únicos, nome e descrição', () => {
  assert.ok(G.CONQUISTAS.length >= 15);
  assert.equal(new Set(G.CONQUISTAS.map(c => c.id)).size, G.CONQUISTAS.length);
  for (const c of G.CONQUISTAS) assert.ok(c.id && c.n && c.d, JSON.stringify(c));
});

test('primeiro sangue só para o primeiro abate; troco e regicida para quem se vinga do líder; o aviso vai só para quem ganhou', () => {
  const s = sala(2);
  const [a, b] = s.ps;
  facada(s, a, b);
  s.tick();
  assert.deepEqual(s.of(a), ['primeiro-sangue']);
  assert.deepEqual(s.of(b), []);
  Object.assign(b, { alive: true, hp: 100 });
  facada(s, b, a);                             // b se vinga
  s.tick();
  // a liderava sozinho com 1 abate: o troco também derruba o rei
  assert.deepEqual(s.of(b).sort(), ['regicida', 'troco'], 'segundo abate não é primeiro sangue');
});

test('soneca, imparável, chinelada e tiro no pé', () => {
  const s = sala(3);
  const [a, b, c] = s.ps;
  b.sleepT = 99;                               // b dormindo no ponto
  a.streak = 4;
  facada(s, a, b);
  s.tick();
  assert.ok(s.of(b).includes('soneca'));
  assert.ok(s.of(a).includes('imparavel'));
  // chinelo na cara de c
  const [x, y] = lugar();
  Object.assign(a, { x, y, a: 0, gun: 10, special: 10, rounds: 20, cool: 0, alive: true, spawnProt: 0 });
  Object.assign(c, { x: x + 14, y, hp: 1, spawnProt: 0, idle: false, alive: true });
  for (let i = 0; i < 30 && c.alive; i++) { s.match.receive(a, { t: 'in', c: [[a.ack + 1, G.B.FIRE, 0]] }); s.tick(); }
  assert.equal(c.alive, false, 'o chinelo abateu');
  s.tick();
  assert.ok(s.of(a).includes('chinelada'));
  // granada nos próprios pés com 1 de vida
  Object.assign(c, { alive: true, hp: 1, spawnProt: 0, idle: false, grenade: 0, x, y });
  s.match.receive(c, { t: 'in', c: [[c.ack + 1, G.B.THROW, 0, 0]] });
  for (let i = 0; i < 60 * 3 && c.alive; i++) s.tick();
  assert.equal(c.alive, false);
  s.tick();
  assert.ok(s.of(c).includes('tiro-no-pe'));
});

test('coral para todo mundo do coro; chapeleiro para quem rouba o chapéu', () => {
  const s = sala(2, { map: 0, mode: 'ffa', mods: ['chapeu'] });
  const [a, b] = s.ps;
  s.match.receive(a, { t: 'emote', i: 0 });
  s.match.receive(b, { t: 'emote', i: 0 });
  s.tick();
  assert.ok(s.of(a).includes('coral') && s.of(b).includes('coral'));
  for (let i = 0; i < 60 * (G.HAT.first + 1) && !s.match._chapeu.hat; i++) s.tick();
  assert.ok(s.match._chapeu.hat, 'o chapéu apareceu');
  s.match._chapeu.hat.holder = b.id;
  facada(s, a, b);
  s.tick();
  assert.ok(s.of(a).includes('chapeleiro'));
});

test('fim de partida: queijo suíço, pacifista e lanterninha', () => {
  const s = sala(3);
  const [a, b, c] = s.ps;
  Object.assign(a, { kills: 3, shots: 10, idle: false });
  Object.assign(b, { kills: 1, shots: 5, deaths: 12, idle: false });
  Object.assign(c, { shots: 0, stabs: 0, throws: 0, deaths: 2, idle: false });
  s.match.tick(G.MODES[0].time + 1, Date.now());
  s.tick();
  assert.ok(s.of(b).includes('queijo'));
  assert.ok(s.of(c).includes('pacifista'));
  assert.ok(!s.of(a).includes('pacifista') && !s.of(b).includes('pacifista'));
  assert.ok(s.of(c).includes('lanterna'), 'c ficou em último');
});

test('treino com a Faísca não dá conquista (nem abatendo ela dormindo, nem no coro)', () => {
  let faisca = null, conq = 0;
  const m = createMatch((sock, str) => {
    const st = JSON.parse(str);
    faisca = st.p.find(p => p.n.startsWith('[BOT]')) || faisca;
    for (const e of st.e || []) if (e.t === 'conquista') conq++;
  }, { map: 0, mode: 'ffa' });
  const eu = m.join({ name: 'Solo' }, { id: 0 });
  m.tick(1 / 60, Date.now());
  assert.ok(faisca, 'a Faísca entrou');
  for (let i = 0; i < 60 * 4; i++) m.tick(1 / 60, Date.now());   // passa a proteção de quem nasceu
  m.receive(eu, { t: 'emote', i: 0 });
  // colado na Faísca, facada a cada quadro até ela cair
  for (let i = 0; i < 60 * 10 && !eu.practiceKills; i++) {
    Object.assign(eu, { x: faisca.x, y: faisca.y, spawnProt: 0, idle: false, alive: true, hp: 100, streak: 9 });
    m.receive(eu, { t: 'in', c: [[eu.ack + 1, G.B.KNIFE, 0]] });
    m.tick(1 / 60, Date.now());
  }
  assert.ok(eu.practiceKills > 0, 'abateu a Faísca');
  assert.equal(conq, 0);
});

test('uma vez por nome: gravada nas estatísticas e lembrada numa sala nova; veterano com 10 partidas', async t => {
  const file = arquivo(t);
  const stats = createStats(file, quieto);
  stats.add('J0', { partidas: 9 }); await stats.flush();
  const s1 = sala(2, { map: 0, mode: 'ffa' }, { stats });
  facada(s1, s1.ps[0], s1.ps[1]);
  s1.tick();
  assert.deepEqual(s1.of(s1.ps[0]), ['primeiro-sangue']);
  await stats.flush();                        // partida agenda a gravação assíncrona; confirma que concluiu
  assert.ok(createStats(file, quieto).get('J0').conquistas['primeiro-sangue'] > 0, 'gravou na hora, sem esperar o fim');
  s1.match.tick(G.MODES[0].time + 1, Date.now());
  s1.tick();
  assert.ok(s1.of(s1.ps[0]).includes('veterano'), '9 + esta = 10 partidas');
  assert.ok(!s1.of(s1.ps[1]).includes('veterano'));
  await stats.flush();
  // sala nova, mesmo nome: primeiro sangue de novo não avisa
  const s2 = sala(2, { map: 0, mode: 'ffa' }, { stats: createStats(file, quieto) });
  facada(s2, s2.ps[0], s2.ps[1]);
  s2.tick();
  assert.deepEqual(s2.of(s2.ps[0]), []);
  const r = createStats(file, quieto).get('J0');
  assert.equal(r.partidas, 10);
  assert.ok(r.conquistas.veterano > 0);
});
