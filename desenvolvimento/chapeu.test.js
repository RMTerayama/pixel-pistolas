const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

function sala(game, n = 3) {
  const seen = { state: null, events: [] };
  const match = createMatch((sock, str) => {
    if (sock.id !== 0) return;
    seen.state = JSON.parse(str);
    seen.events.push(...seen.state.e);
  }, game);
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(match.join({ name: 'J' + i }, { id: i }));
  const tick = (dt = 1 / 60) => match.tick(dt, Date.now());
  const run = s => { for (let t = 0; t < s; t += 1 / 60) tick(); };
  const awake = () => { for (const p of ps) { p.spawnProt = 0; p.idle = false; } };
  // espera o chapéu aparecer e coloca p em cima dele
  function pegar(p) {
    let t = 0;
    while (!match._chapeu.hat && t < 20) { tick(); t += 1 / 60; }
    const h = match._chapeu.hat;
    awake();
    Object.assign(p, { x: h.x, y: h.y });
    tick();
    return h;
  }
  // a abate b com a faca (um tiro mata)
  function abater(a, b) {
    awake();
    for (const p of ps) if (p !== a && p !== b) Object.assign(p, { x: 400 + p.id * 40, y: 40 });
    Object.assign(b, { x: 100, y: 40, jump: 0 });
    Object.assign(a, { x: 88, y: 40, knife: 0, budget: 1 });
    match.receive(a, { t: 'in', c: [[a.ack + 1, G.B.KNIFE, 0]] });
    tick();
  }
  const hatEv = act => seen.events.filter(e => e.t === 'hat' && e.act === act);
  return { match, ps, seen, tick, run, pegar, abater, hatEv, awake };
}

test('chapéu: desligado por padrão e só nos modos que contam pontos', () => {
  const { seen, run } = sala({ mode: 'ffa' });
  run(15);
  assert.equal(seen.state.hat, undefined);
  for (const m of ['corrida', 'eliminacao', 'bandeira', 'zombie']) assert.ok(!G.modsFor(m).includes('chapeu'), m);
  for (const m of G.HAT_MODES) assert.ok(G.modsFor(m).includes('chapeu'), m);
});

test('chapéu aparece em lugar aberto; quem encosta pega; +1 ponto a cada 30 s', () => {
  const { match, ps: [a], seen, run, pegar, hatEv } = sala({ mode: 'ffa', mods: ['chapeu'] });
  run(G.HAT.first - 1);
  assert.equal(seen.state.hat, undefined, 'ainda não apareceu');
  run(1.1);
  const [x, y, holder] = seen.state.hat;
  assert.equal(holder, 0);
  assert.ok(!G.boxHitsWall(x, y, 7));
  assert.equal(hatEv('spawn').length, 1);
  pegar(a);
  assert.equal(seen.state.hat[2], a.id);
  assert.equal(hatEv('take')[0].id, a.id);
  run(G.HAT.every - 0.5);
  assert.equal(a.bonus, 0);
  run(1);
  assert.equal(a.bonus, 1);
  assert.equal(seen.state.p.find(p => p.id === a.id).sc, 1, 'placar mostra abates + pontos do chapéu');
  run(G.HAT.every);
  assert.equal(a.bonus, 2);
  assert.equal(hatEv('point').length, 2);
  assert.ok(a.hatTime > 2 * G.HAT.every);
  assert.equal(match.info().count, 3);
});

test('quem abate o dono rouba o chapéu na hora e o relógio do ponto recomeça', () => {
  const { ps: [a, b], seen, run, pegar, abater, hatEv } = sala({ mode: 'ffa', mods: ['chapeu', 'umtiro'] });
  pegar(a);
  run(20);
  abater(b, a);
  assert.equal(seen.state.hat[2], b.id);
  const steal = hatEv('steal')[0];
  assert.deepEqual([steal.id, steal.from], [b.id, a.id]);
  assert.equal(seen.state.hat[3], G.HAT.every);
  run(G.HAT.every - 1);
  assert.equal(b.bonus, 0);
  assert.equal(a.bonus, 0, 'a perdeu antes de completar 30 s');
});

test('dono que morre sozinho ou sai da sala derruba o chapéu; outro pega do chão', () => {
  const { match, ps: [a, b, c], seen, tick, pegar, hatEv, awake } = sala({ mode: 'ffa', mods: ['chapeu'] });
  pegar(a);
  // lança-granadas na parede encostada: explode na própria cara
  awake();
  const lancador = G.GUNS.findIndex(g => g.explode);
  Object.assign(a, { x: 100, y: 24, hp: 1, gun: lancador, ammo: 4, special: 0, cool: 0 });
  Object.assign(b, { x: 400, y: 40 }); Object.assign(c, { x: 440, y: 40 });
  for (let t = 0; t < 1 && a.alive; t += 1 / 60) {
    Object.assign(a, { x: 100, y: 24 });
    match.receive(a, { t: 'in', c: [[a.ack + 1, G.B.FIRE | G.B.AIM, -Math.PI / 2]] });
    tick();
  }
  assert.ok(!a.alive);
  assert.equal(hatEv('drop').length, 1);
  assert.equal(seen.state.hat[2], 0);
  const [x, y] = seen.state.hat;
  awake();
  Object.assign(b, { x, y });
  tick();
  assert.equal(seen.state.hat[2], b.id);
  match.leave(b);
  tick();
  assert.equal(seen.state.hat[2], 0);
  assert.equal(hatEv('drop').length, 2);
});

test('times: o ponto do chapéu vai para o placar do time', () => {
  const { ps, seen, run, pegar } = sala({ mode: 'times', mods: ['chapeu'] }, 4);
  const a = ps[0];
  pegar(a);
  run(G.HAT.every + 0.5);
  assert.equal(seen.state.md.ts[a.team], 1);
  assert.equal(seen.state.md.ts[1 - a.team], 0);
});

test('pontos do chapéu fecham a partida no limite e dão o prêmio REI DO CHAPÉU', () => {
  const { ps: [a], seen, tick, pegar } = sala({ mode: 'ffa', mods: ['chapeu'] });
  pegar(a);
  a.kills = 14;
  for (let t = 0; t < G.HAT.every + 1 && !seen.state.res; t += 1 / 60) tick();
  assert.ok(seen.state.res, 'acabou com 14 abates + 1 ponto do chapéu');
  assert.equal(seen.state.res.win.n, a.name);
  const rei = seen.state.res.awards.find(x => x.t === 'REI DO CHAPÉU');
  assert.equal(rei.n, a.name);
  assert.equal(seen.state.hat, undefined, 'chapéu some no resultado');
});
