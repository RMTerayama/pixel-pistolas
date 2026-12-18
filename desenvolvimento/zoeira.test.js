const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

// Sala com n humanos (sem bot), "um tiro mata" para abater numa facada só.
function room(n = 3, mods = ['umtiro']) {
  const seen = { state: null, events: [] };
  const match = createMatch((sock, str) => {
    if (sock.id !== 0) return;
    seen.state = JSON.parse(str);
    seen.events.push(...seen.state.e);
  }, { mode: 'ffa', mods });
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(match.join({ name: 'J' + i }, { id: i }));
  const tick = (dt = 1 / 60) => match.tick(dt, Date.now());
  // a abate b numa faixa livre do mapa inicial (Velho Oeste) (renasce os dois e tira a proteção)
  function kill(a, b) {
    for (const p of [a, b]) if (!p.alive) { p.respawn = 0; tick(); }
    ps.forEach((p, i) => { p.spawnProt = 0; p.idle = false; if (p !== a && p !== b) Object.assign(p, { x: 400 + i * 40, y: 40 }); });
    Object.assign(b, { x: 100, y: 40, jump: 0 });
    Object.assign(a, { x: 88, y: 40, knife: 0, budget: 1 });
    match.receive(a, { t: 'in', c: [[a.ack + 1, G.B.KNIFE, 0]] });
    tick();
    return seen.events.filter(e => e.t === 'kill').at(-1);
  }
  return { match, ps, seen, tick, kill };
}

test('vingança: abater quem te abateu; dupla na mesma vida; sem troco repetido', () => {
  const { ps: [a, b, c], kill } = room();
  assert.equal(kill(b, a).revenge, undefined);
  kill(c, a);
  assert.equal(kill(a, b).revenge, 1);
  assert.equal(kill(a, c).revenge, 2, 'VINGANÇA DUPLA');
  assert.equal(kill(a, b).revenge, undefined, 'troco já dado');
});

test('derrubou o rei: só quando a vítima era líder isolado', () => {
  const { ps: [a, b, c], kill } = room();
  kill(a, c); kill(a, c);
  assert.equal(kill(b, a).king, true);
  kill(b, c);                                   // b empata com a em 2 abates
  assert.equal(kill(c, a).king, undefined);
});

test('sequência perdida a partir de 3 abates seguidos', () => {
  const { ps: [a, b, c], kill } = room();
  kill(a, b); kill(a, c);
  assert.equal(kill(b, a).lost, undefined, 'sequência de 2 não conta');
  kill(a, b); kill(a, c); kill(a, b);
  assert.equal(kill(c, a).lost, 3);
});

test('escudo absorvendo tiro avisa quanto segurou (TONG)', () => {
  const { ps: [a, b], kill, seen } = room(2, []);
  b.shield = G.SHIELD;
  kill(a, b);
  const hit = seen.events.find(e => e.t === 'hit');
  assert.equal(hit.sh, G.SHIELD);
  assert.equal(b.shield, 0);
});

test('prêmios do vexame: maiores marcas, empates juntos e nada para estatística zerada', () => {
  const { ps: [a, b, c], seen, tick } = room(3, []);
  Object.assign(a, { deaths: 5, shots: 20, hits: 2, shieldsGot: 3, gkills: 0, kkills: 1 });
  Object.assign(b, { deaths: 5, shots: 20, hits: 10, shieldsGot: 0, gkills: 0, kkills: 1 });
  Object.assign(c, { deaths: 1, shots: 4, hits: 0, shieldsGot: 0, gkills: 0, kkills: 0 });
  tick(G.MODES[0].time + 1);
  const awards = Object.fromEntries(seen.state.res.awards.map(x => [x.t, x]));
  const names = award => awards[award].n.split(', ').sort().join(', ');
  assert.equal(names('PENEIRA DE CHUMBO'), 'J0, J1');
  assert.equal(awards['PENEIRA DE CHUMBO'].d, '5 mortes');
  assert.equal(awards['MÃO DE ALFACE'].n, 'J0', 'c deu poucos tiros e fica de fora');
  assert.equal(awards['MÃO DE ALFACE'].d, '10% de acerto');
  assert.equal(awards['TATU DO ESCUDO'].n, 'J0');
  assert.equal(names('FACA DE PAU'), 'J0, J1');
  assert.equal(awards['COVEIRO'], undefined, 'ninguém matou de granada');
});

test('Faísca falante: provoca no abate, reclama ao morrer e acorda quem fica parado', () => {
  const seen = [];
  const match = createMatch((sock, s) => seen.push(...JSON.parse(s).e), {});
  const me = match.join({ name: 'Solo' }, {});
  const tick = (dt = 1 / 60) => match.tick(dt, Date.now());
  tick();
  const says = () => seen.filter(e => e.t === 'say');
  for (let i = 0; i < 6 * 60; i++) tick();
  assert(says().length >= 1, 'provocou quem ficou parado');
  const bot = [...seen].reverse().find(e => e.t === 'say');
  assert(bot.text.length > 0);
  // abater o bot faz ele reclamar (o golpe sai no receive, antes de o bot agir no tick)
  const state = [];
  const m2 = createMatch((sock, s) => state.push(JSON.parse(s)), { mods: ['umtiro'] });
  const p = m2.join({ name: 'Solo' }, {});
  for (let i = 0; i < Math.ceil((G.PROTECTION + 0.3) * 60); i++) m2.tick(1 / 60, Date.now());
  const botP = state.at(-1).p.find(q => q.n.startsWith('[BOT]'));
  const side = [[-12, 0, 0], [12, 0, Math.PI], [0, -12, Math.PI / 2], [0, 12, -Math.PI / 2]]
    .find(([dx, dy]) => !G.boxHitsWall(botP.x + dx, botP.y + dy, G.RADIUS) && !G.isWall(botP.x + dx / 2, botP.y + dy / 2));
  Object.assign(p, { spawnProt: 0, idle: false, x: botP.x + side[0], y: botP.y + side[1], knife: 0, budget: 1 });
  m2.receive(p, { t: 'in', c: [[p.ack + 1, G.B.KNIFE, side[2]]] });
  m2.tick(1 / 60, Date.now());
  const events = state.flatMap(s => s.e);
  assert(events.some(e => e.t === 'kill' && e.victim.startsWith('[BOT]')), 'bot abatido');
  assert(events.some(e => e.t === 'say' && e.id === botP.id && ['VOLTO JÁ', 'FOI SORTE!', 'LAG!', 'AI AI AI', 'ME ESPERA...'].includes(e.text)));
  void me;
});

test('dorminhoco: parado sem nenhuma ação vira zz e o abate avisa que dormiu no ponto', () => {
  const { ps, seen, tick, kill, match } = room(2);
  const [a, b] = ps;
  for (const p of ps) { p.spawnProt = 0; p.idle = false; }
  const steps = Math.ceil(G.SLEEP * 60) + 2;
  for (let i = 0; i < steps; i++) {
    a.budget = 1;
    match.receive(a, { t: 'in', c: [[a.ack + 1, i % 2 ? G.B.U : G.B.D, 0]] });   // a anda; b fica parado
    tick();
  }
  const zz = id => seen.state.p.find(p => p.id === id).zz;
  assert.equal(zz(b.id), 1, 'b dormiu');
  assert.equal(zz(a.id), 0, 'a está acordado');
  // girar a mira acorda
  b.budget = 1; match.receive(b, { t: 'in', c: [[b.ack + 1, 0, 1.5]] }); tick();
  assert.equal(zz(b.id), 0, 'mexer a mira acorda');
  for (let i = 0; i < steps; i++) tick();
  assert.equal(kill(a, b).slept, true, 'abatido dormindo');
  assert.equal(kill(b, a).slept, undefined, 'a acabou de agir');
});

test('horda: monstros não geram vingança nem rei, e o resultado tem prêmios', () => {
  let state; const kills = [];
  const m = createMatch((_, msg) => { state = JSON.parse(msg); kills.push(...state.e.filter(e => e.t === 'kill')); }, { mode: 'zombie', map: 6 });
  const a = m.join({ name: 'A' }, {});
  Object.assign(a, { x: 40, y: 24, bits: G.B.FIRE | G.B.AIM });
  for (let i = 0; i < 6000 && !state?.res; i++) m.tick(1 / 60, i, i % 10 === 0);
  assert(state.res, 'a partida terminou');
  assert(kills.some(e => e.victim === 'A'), 'a horda abateu o jogador');
  assert(kills.every(e => !e.revenge), 'sem vingança envolvendo monstros');
  assert(kills.filter(e => e.victim !== 'A').every(e => !e.king), 'monstro nunca é rei');
  assert(Array.isArray(state.res.awards));
});
