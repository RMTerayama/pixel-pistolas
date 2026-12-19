const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const { normalize } = require('./modos');
const G = require('./public/shared');

// Sala com n jogadores humanos (2+ = sem bot). Guarda o último estado e todos os eventos vistos pelo primeiro.
function room(mode, n = 2, mods = []) {
  const seen = { state: null, events: [] };
  const match = createMatch((sock, str) => {
    if (sock.id !== 0) return;
    seen.state = JSON.parse(str);
    seen.events.push(...seen.state.e);
  }, { mode, mods });
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(match.join({ name: 'J' + i }, { id: i }));
  const ready = () => ps.forEach(p => { p.spawnProt = 0; p.idle = false; });
  ready();
  const tick = (dt = 1 / 60) => match.tick(dt, Date.now());
  // a esfaqueia b numa faixa livre do mapa inicial (Velho Oeste)
  function stab(a, b, x = 100) {
    Object.assign(b, { x, y: 40, jump: 0 });
    Object.assign(a, { x: x - 12, y: 40, knife: 0, budget: 1 });
    match.receive(a, { t: 'in', c: [[a.ack + 1, G.B.KNIFE, 0]] });
  }
  // espera todos renascerem (e tira a proteção)
  function respawn() { for (let i = 0; i < 200 && ps.some(p => !p.alive); i++) tick(); ready(); }
  return { match, ps, seen, tick, stab, ready, respawn };
}
const team = (ps, t) => ps.filter(p => p.team === t);

test('modo e modificadores inválidos voltam ao padrão', () => {
  assert.deepEqual(normalize({ mode: 'xyz', mods: ['faca', 'nada'] }), { mode: 'ffa', mods: ['faca'], map: 0 });
  assert.deepEqual(normalize({ mode: 'corrida', mods: ['faca', 'semcaixas', 'umtiro', 'umtiro'], map: 4 }), { mode: 'corrida', mods: ['umtiro'], map: 4 });
  assert.deepEqual(normalize(undefined), { mode: 'ffa', mods: [], map: 0 });
  for (const map of [-1, 99, 1.5, '2', null]) assert.equal(normalize({ map }).map, 0, String(map));
});

test('sozinho na sala de times: treino contra o bot, sem times', () => {
  const { match, ps, seen, tick } = room('times', 1);
  tick();
  assert.equal(seen.state.practice, true);
  assert(seen.state.p.every(p => p.tm === undefined));
  assert.equal(seen.state.md.id, 'ffa');
  const other = match.join({ name: 'Outro' }, { id: 9 });
  tick();
  assert.equal(seen.state.practice, false);
  assert.equal(seen.state.md.id, 'times');
  assert.notEqual(ps[0].team, other.team);
});

test('times: divisão equilibrada, nascimento do próprio lado e sem fogo amigo', () => {
  const { ps, stab, seen, tick } = room('times', 4);
  assert.equal(team(ps, 0).length, 2);
  assert.equal(team(ps, 1).length, 2);
  for (const p of ps) assert.equal(p.x < G.MAP_W * G.TILE / 2 ? 0 : 1, p.team, `${p.name} nasceu do lado errado`);
  const [a, b] = team(ps, 0), [c] = team(ps, 1);
  stab(a, b);
  assert.equal(b.hp, G.MAX_HP, 'aliado não toma facada');
  stab(a, c);
  assert.equal(c.hp, G.MAX_HP - G.KNIFE.damage);
  stab(a, c, 160);
  tick();
  assert.equal(c.alive, false);
  assert.deepEqual(seen.state.md.ts, [1, 0]);
  const kill = seen.events.find(e => e.t === 'kill');
  assert.equal(kill.kc, G.TEAMS[0].color);
});

test('times: o time que chega a 30 abates vence', () => {
  const { ps, stab, seen, tick, respawn } = room('times', 2, ['umtiro']);
  const [a] = team(ps, 0), [b] = team(ps, 1);
  for (let i = 0; i < 30; i++) { stab(a, b); tick(); respawn(); }
  tick();
  assert.equal(seen.state.match[0], 2);
  assert.equal(seen.state.res.win.n, 'TIME VERMELHO');
  assert.deepEqual(seen.state.res.ts, [30, 0]);
});

test('times: entrada nova vai para o time menor e quem sobra é rebalanceado ao renascer', () => {
  const { match, ps, stab, tick, respawn } = room('times', 3, ['umtiro']);
  const c = [team(ps, 0).length, team(ps, 1).length];
  const d = match.join({ name: 'Novo' }, { id: 7 });
  assert.equal(d.team, c[0] < c[1] ? 0 : 1);
  // saem dois do mesmo time: o time maior fica com 2 a mais e alguém troca ao morrer
  const big = d.team;
  for (const p of team([...ps, d], 1 - big).slice(0, 2)) match.leave(p);
  const victim = team([...ps, d], big)[0];
  const killer = team([...ps, d], big)[1];
  victim.team = 1 - big;                       // força um inimigo para poder abater
  stab(killer, victim); tick();
  victim.team = big;
  respawn();
  assert.equal(victim.team, 1 - big);
});

test('domínio: só quem está sozinho na zona pontua', () => {
  const { ps, seen, tick } = room('dominio', 2);
  tick();
  const [zx, zy] = seen.state.zone;
  const [a, b] = ps;
  Object.assign(a, { x: zx, y: zy });
  for (let i = 0; i < 120; i++) tick();
  assert(a.score >= 1.9 && a.score <= 2.1, String(a.score));
  Object.assign(b, { x: zx + 4, y: zy });
  for (let i = 0; i < 60; i++) tick();
  assert(a.score < 2.2, 'zona disputada não pontua');
  assert.equal(seen.state.zone[6], 1);
  assert.equal(seen.state.p.find(p => p.id === a.id).sc, 2);
});

test('domínio em times: aliados juntos pontuam para o time', () => {
  const { ps, seen, tick } = room('dominio-times', 4);
  tick();
  const [zx, zy] = seen.state.zone;
  const [a, b] = team(ps, 1);
  Object.assign(a, { x: zx, y: zy }); Object.assign(b, { x: zx + 3, y: zy });
  for (let i = 0; i < 61; i++) tick();
  assert.deepEqual(seen.state.md.ts, [0, 1]);
  assert.equal(seen.state.zone[5], G.TEAMS[1].color);
});

test('corrida: cada abate troca de arma, facada rebaixa e a faca final vence', () => {
  const { match, ps, stab, seen, tick, respawn } = room('corrida', 2, ['umtiro']);
  const [a, b] = ps;
  assert.equal(a.gun, 0);
  for (let level = 1; level <= G.LADDER.length; level++) {
    stab(a, b); tick(); respawn();
    assert.equal(a.level, level);
    if (level < G.LADDER.length) assert.equal(a.gun, G.LADDER[level]);
  }
  tick();
  assert.equal(seen.state.p.find(p => p.id === a.id).kf, 1, 'chegou à faca');
  // na faca, o tiro não sai
  a.cool = 0; a.bits = G.B.FIRE; tick();
  assert.equal(seen.events.filter(e => e.t === 'shot').length, 0);
  // b abate a com a faca: b sobe e a desce
  b.level = 2; stab(b, a); tick(); respawn();
  assert.equal(a.level, G.LADDER.length - 1);
  assert.equal(b.level, 3);
  // de volta à faca e abate final
  a.level = G.LADDER.length; stab(a, b); tick(); tick();
  assert.equal(seen.state.match[0], 2);
  assert.equal(seen.state.res.win.n, 'J0');
  assert.equal(match.info().mode, 'Corrida armamentista');
});

test('eliminação: sem renascer na rodada, vitória por eliminação e partida em 4 rodadas', () => {
  const { ps, stab, seen, tick, ready } = room('eliminacao', 2, ['umtiro']);
  const [a] = team(ps, 0), [b] = team(ps, 1);
  // preparação: ninguém ataca
  stab(a, b);
  assert.equal(b.hp, G.MAX_HP);
  for (let round = 1; round <= 4; round++) {
    for (let i = 0; i < 3.2 * 60; i++) tick();              // preparação termina
    ready();
    stab(a, b); tick();
    assert.equal(b.alive, false);
    for (let i = 0; i < 4 * 60; i++) tick();
    if (round < 4) assert.equal(b.alive, true, 'renasce só na rodada seguinte');
    assert.equal(seen.state.md.ts[0], round);
  }
  tick();
  assert.equal(seen.state.match[0], 2);
  assert.equal(seen.state.res.win.n, 'TIME VERMELHO');
  assert(seen.events.some(e => e.t === 'round' && e.act === 'end' && e.team === 0));
});

test('eliminação: quem entra no meio da rodada espera a próxima', () => {
  const { match, tick } = room('eliminacao', 2);
  for (let i = 0; i < 3.2 * 60; i++) tick();
  const late = match.join({ name: 'Atraso' }, { id: 5 });
  tick();
  assert.equal(late.alive, false);
  for (let i = 0; i < 60; i++) tick();
  assert.equal(late.alive, false);
});

test('bandeira: pegar, levar até a base, cair ao morrer e voltar', () => {
  const { ps, stab, seen, tick } = room('bandeira', 2, ['umtiro']);
  const [a] = team(ps, 0), [b] = team(ps, 1);
  const base = G.BASES.map(([x, y]) => ({ x: x * G.TILE + 8, y: y * G.TILE + 8 }));
  // vermelho pega a bandeira azul
  Object.assign(a, base[1]); tick();
  assert.equal(a.hv, 1);
  assert(seen.events.some(e => e.t === 'flag' && e.act === 'take' && e.team === 1));
  // leva até a própria base
  Object.assign(a, base[0]); tick();
  assert.equal(a.hv, 0);
  assert.deepEqual(seen.state.md.ts, [1, 0]);
  // pega de novo e morre no caminho: a bandeira cai e um azul a devolve
  Object.assign(a, base[1]); tick();
  stab(b, a, 200); tick();
  const flag = seen.state.md.fl[1];
  assert.equal(flag[3], 0, 'caída fora da base');
  assert.equal(flag[2], 0);
  Object.assign(b, { x: flag[0], y: flag[1] }); tick();
  assert.equal(seen.state.md.fl[1][3], 1, 'devolvida');
  // largada sem ninguém por perto volta sozinha em 10 s
  Object.assign(a, base[1]); a.alive = true; a.spawnProt = 0; tick();
  assert.equal(a.hv, 1);
  Object.assign(b, { x: 300, y: 40 });
  stab(b, a, 200); tick();
  Object.assign(b, { x: 300, y: 300 });
  assert.equal(seen.state.md.fl[1][3], 0);
  for (let i = 0; i < (G.FLAG.back + 0.2) * 60; i++) tick();
  assert.equal(seen.state.md.fl[1][3], 1);
  assert(seen.events.some(e => e.t === 'flag' && e.act === 'return' && !e.name));
});

test('bandeira: quem carrega anda mais devagar e não usa arrancada', () => {
  const slow = { x: 100, y: 40, jump: 0, jcd: 0, dc: 0, hv: 1 }, fast = { ...slow, hv: 0 };
  for (let i = 0; i < 30; i++) { G.step(slow, G.B.R, G.STEP); G.step(fast, G.B.R, G.STEP); }
  assert(Math.abs((slow.x - 100) / (fast.x - 100) - G.FLAG.slow) < 0.01);
  const dash = { x: 100, y: 40, jump: 0, jcd: 0, dc: 0, hv: 1 };
  G.step(dash, G.B.R | G.B.DASH, G.STEP);
  assert.equal(dash.dc, 0);
});

test('modificadores: só faca, vida baixa e sem caixas', () => {
  const { ps, seen, tick } = room('ffa', 2, ['faca', 'vidabaixa']);
  const [a] = ps;
  assert.equal(a.hp, 50);
  a.cool = 0; a.bits = G.B.FIRE;
  for (let i = 0; i < 1200; i++) tick();
  assert.equal(seen.events.filter(e => e.t === 'shot').length, 0);
  assert.equal(seen.state.drops.length, 0, 'sem caixas com só faca');
  assert.equal(seen.state.md.hp, 50);
  assert.deepEqual(seen.state.md.mods, ['faca', 'vidabaixa']);
});
