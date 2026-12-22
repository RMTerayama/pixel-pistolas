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

// ---------- completar a sala com bots ----------
const Lobby = require('./lobby');
const { normalize } = require('./modos');
function sala(game, n = 1, opts) {
  const evs = []; let st = null;
  const m = createMatch((s, x) => { if (s.id === 0) { st = JSON.parse(x); evs.push(...st.e); } }, { mode: 'ffa', bots: 4, ...game }, opts);
  const ps = Array.from({ length: n }, (_, i) => m.join({ name: 'J' + i, token: 't' + i }, { id: i }));
  const passo = s => { for (let i = 0; i < Math.round(s * 60); i++) { for (const p of ps) p.cmdAge = 0; m.tick(DT, Date.now()); } };
  m.tick(DT, Date.now());
  return { m, ps, passo, evs, st: () => st, bots: () => m._bots.crew() };
}

test('opção validada: só 4 ou 6, nível conhecido, desligada por padrão', () => {
  assert.equal(normalize({ mode: 'ffa' }).bots, undefined);
  assert.equal(normalize({ mode: 'ffa', bots: 99, level: 'x' }).bots, undefined);
  assert.equal(normalize({ mode: 'ffa', bots: 99, level: 'dificil' }).level, undefined);
  const g = normalize({ mode: 'times', bots: 6, level: '__proto__' });
  assert.equal(g.bots, 6); assert.equal(g.level, 'normal');
});

test('bots completam a sala, saem quando chega gente e voltam 2 s depois que alguém sai, sem reiniciar', () => {
  const s = sala({ bots: 4 }, 1);
  assert.equal(s.st().p.length, 4); assert.equal(s.st().practice, false, 'vale de verdade, não é treino');
  assert.ok(s.bots().every(b => b.name.startsWith('[BOT] ')));
  assert.equal(new Set(s.st().p.map(p => p.n)).size, 4);
  s.ps[0].kills = 3; s.passo(1);
  const novo = s.m.join({ name: 'Nova', token: 'n' }, { id: 9 }); s.passo(0.1);
  assert.equal(s.bots().length, 2); assert.equal(s.st().p.length, 4);
  s.m.leave(novo); s.passo(1); assert.equal(s.bots().length, 2, 'dá tempo de reconectar');
  s.passo(1.5); assert.equal(s.bots().length, 3);
  assert.equal(s.ps[0].kills, 3); assert.ok(!s.evs.some(e => e.t === 'matchstart'));
  for (let i = 0; i < 5; i++) s.m.join({ name: 'G' + i, token: 'g' + i }, { id: 20 + i });
  s.passo(0.1); assert.equal(s.bots().length, 0, 'sala com 6 pessoas: nenhum bot');
});

test('sem ninguém na sala os bots vão embora; vagas limitam os bots', () => {
  const s = sala({ bots: 6 }, 1);
  assert.equal(s.bots().length, 5);
  s.m.leave(s.ps[0]); s.passo(0.1); assert.equal(s.bots().length, 0);
  assert.equal(sala({ bots: 6, capacity: 2 }, 1).bots().length, 1);
});

test('times ficam iguais com bots, também quando uma pessoa entra', () => {
  for (let k = 0; k < 10; k++) {
    const s = sala({ mode: 'times', bots: 4 }, 1);
    const conta = () => [0, 1].map(t => s.st().p.filter(p => p.tm === t).length);
    assert.deepEqual(conta(), [2, 2]);
    s.m.join({ name: 'N', token: 'n' }, { id: 5 }); s.passo(0.1);
    assert.deepEqual(conta(), [2, 2]);
  }
});

test('abate em bot não dá conquista nem entra nas estatísticas; partida de uma pessoa só contra bots não é gravada', () => {
  const gravado = [];
  const stats = { get: () => null, add: (n, d) => gravado.push([n, d]), flush() {} };
  const s = sala({ bots: 4, mods: ['umtiro', 'semcaixas'] }, 1, { stats }), [a] = s.ps, [b] = s.bots();
  Object.assign(a, { spawnProt: 0, idle: false, jump: 0, x: 100, y: 40, a: 0 });
  Object.assign(b, { spawnProt: 0, jump: 0, x: 112, y: 40, alive: true });
  s.m.receive(a, { t: 'in', c: [[a.ack + 1, shared.B.KNIFE, 0]] }); s.passo(0.05);
  assert.equal(a.kills, 1); assert.equal(a.botKills, 1);
  assert.ok(!s.evs.some(e => e.t === 'conquista'));
  s.m.tick(1000, Date.now()); s.m.tick(DT, Date.now());
  assert.ok(s.st().res.rows.length === 4, 'os bots aparecem na tabela');
  assert.deepEqual(gravado, []);
});

test('com duas pessoas grava só o que foi entre pessoas, e nunca um bot', () => {
  const gravado = new Map();
  const stats = { get: () => null, add: (n, d) => { if (d.partidas) gravado.set(n, d); }, flush() {} };
  const s = sala({ bots: 4 }, 2, { stats }), [a, b] = s.ps;
  Object.assign(a, { idle: false, kills: 7, botKills: 5, deaths: 4, botDeaths: 1, best: 6, cleanBest: 2 }); b.idle = false;
  s.m.tick(1000, Date.now());
  assert.deepEqual([...gravado.keys()].sort(), ['J0', 'J1']);
  const d = gravado.get('J0');
  assert.deepEqual([d.abates, d.mortes, d.melhorSequencia], [2, 3, 2]);
});

test('em todo modo os bots jogam: andam, acertam e ninguém fica preso', () => {
  for (const { id } of shared.MODES) for (const mods of [[], ['faca']]) {
    const s = sala({ mode: id, bots: 6, mods, map: 1 }, 1);
    let acertos = 0, andou = 0;
    for (let i = 0; i < 45; i++) {
      const antes = s.bots().map(b => [b, b.x, b.y]);
      s.passo(1); s.ps[0].idle = false;
      andou += antes.some(([b, x, y]) => Math.hypot(b.x - x, b.y - y) > 10);
    }
    acertos = s.evs.filter(e => e.t === 'hit' && e.owner > 0).length;
    assert.ok(andou > 20 && acertos >= 3, `${id} ${mods}: ${andou} s andando, ${acertos} acertos`);
  }
});

test('níveis: contra um alvo parado, cada nível acerta bem mais que o anterior', () => {
  const acertos = level => {
    const s = sala({ bots: 4, capacity: 2, level, mods: ['semcaixas'] }, 1), [a] = s.ps, [b] = s.bots();
    for (let i = 0; i < 60 * 60; i++) {
      Object.assign(a, { x: 160, y: 40, hp: 100, spawnProt: 0, idle: false, jump: 0 });
      Object.assign(b, { x: 100, y: 40, spawnProt: 0 });   // 60 px, faixa sem parede
      s.passo(DT);
    }
    return s.evs.filter(e => e.t === 'hit' && e.id === a.id).length;
  };
  const [f, n, d] = shared.BOT_LEVELS.map(l => acertos(l.id));
  assert.ok(n > f * 1.3 && d > n * 1.3, `fácil ${f}, normal ${n}, difícil ${d}`); if (process.env.VER) console.log('NIVEIS', f, n, d);
});

test('lobby: a opção vale na sala; uma pessoa caiu e a outra segue com os bots, sem pausa', () => {
  const lobby = new Lobby((sock, msg) => { sock.state = JSON.parse(msg); });
  const a = lobby.join({ name: 'A', token: 'a', room: { mode: 'create', name: 'Teste', game: { mode: 'ffa', bots: 4 } } }, {});
  const b = lobby.join({ name: 'B', token: 'b', room: { mode: 'join', id: a.room.id } }, {});
  lobby.receive(a, { t: 'start' });
  lobby.tick(a.room, DT, Date.now(), true);
  assert.equal(a.player.sock.state.p.length, 4);
  assert.equal(lobby.list()[0].count, 2, 'a lista conta só pessoas');
  lobby.leave(b, true);
  assert.ok(!a.room.until);
});
