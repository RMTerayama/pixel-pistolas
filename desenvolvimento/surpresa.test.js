const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

const idx = id => G.SURPRESAS.findIndex(s => s.id === id);

function sala(game, n = 2) {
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
  // termina a partida, todos votam em `map` e espera a próxima começar
  function votarEAvancar(map) {
    match.tick(G.modeOf(game.mode).time + 1, Date.now());
    tick();
    if (map === 'normal') map = seen.state.res.choices.find(i => i >= 0);   // só vale voto em mapa oferecido
    for (const p of ps) match.receive(p, { t: 'vote', map });
    for (let t = 0; t < 30 && seen.state.res; t += 1 / 60) tick();
  }
  return { match, ps, seen, tick, run, votarEAvancar };
}

test('cartão SURPRESA vence: mapa sorteado (outro) e uma surpresa só na próxima partida', () => {
  const { seen, votarEAvancar, tick } = sala({ mode: 'ffa', map: 2 });
  tick();
  votarEAvancar(-1);
  const start = seen.events.filter(e => e.t === 'matchstart').at(-1);
  assert.ok(G.SURPRESAS[start.su], 'matchstart traz a surpresa');
  assert.equal(seen.state.su, start.su);
  assert.notEqual(seen.state.map, 2, 'outro mapa');
  // a seguinte, votando num mapa normal, volta ao normal
  votarEAvancar('normal');
  assert.equal(seen.state.su, undefined);
  assert.equal(seen.state.cl, undefined);
  assert.equal(seen.state.md.mods.length, 0);
});

test('surpresas por modo: a corrida só tem gelo e caos; "Só faca" tira as de arma', () => {
  assert.deepEqual(G.surprisesFor({ mode: 'corrida', mods: [] }).map(i => G.SURPRESAS[i].id), ['gelo', 'caos2']);
  const faca = G.surprisesFor({ mode: 'ffa', mods: ['faca'] }).map(i => G.SURPRESAS[i].id);
  assert.ok(!faca.includes('chinelo') && !faca.includes('granadas') && faca.includes('motosserra'));
  assert.equal(G.surprisesFor({ mode: 'ffa', mods: [] }).length, G.SURPRESAS.length);
});

test('SÓ CHINELO: todos nascem de chinelo infinito e não caem caixas', () => {
  const { match, ps: [a], seen, run } = sala({ mode: 'ffa' });
  match._startMatch(0, idx('chinelo'));
  run(0.1);
  assert.equal(a.gun, 10);
  assert.ok(seen.state.md.mods.includes('semcaixas'));
  a.rounds = 1;
  run(0.1);
  assert.equal(a.rounds, G.GUNS[10].ammo, 'chinelo não acaba');
  run(40);
  assert.equal(seen.state.drops.length, 0, 'sem caixas');
});

test('MOTOSSERRA e LANÇA-GRANADAS PARA TODOS', () => {
  const { match, ps: [a, b], run } = sala({ mode: 'ffa' });
  match._startMatch(0, idx('motosserra'));
  run(0.1);
  for (const p of [a, b]) assert.deepEqual([p.blade, p.bladeUses], [2, G.BLADES[2].uses]);
  match._startMatch(0, idx('granadas'));
  run(0.1);
  for (const p of [a, b]) assert.equal(p.gun, 12);
  assert.equal(a.blade, 0, 'a surpresa anterior acabou');
});

test('GELO vale a partida inteira, mesmo com eventos do caos começando e acabando', () => {
  const { match, seen, run, tick } = sala({ mode: 'ffa', mods: ['caos'] });
  match._startMatch(0, idx('gelo'));
  run(0.1);
  assert.equal(seen.state.cl.slip, 3);
  match._caos.start(G.CAOS.findIndex(e => e.id === 'cafe'));
  run(G.CAOS_WARN + 1);
  assert.deepEqual([seen.state.cl.slip, seen.state.cl.speed], [3, 1.35], 'café por cima do gelo');
  run(G.CAOS_TIME);
  assert.deepEqual([seen.state.cl.slip, seen.state.cl.speed], [3, 1]);
  match._startMatch(1, null);
  tick();
  assert.equal(seen.state.cl, undefined);
});

test('CAOS DOBRADO liga o caos (mesmo sem o modificador) com eventos duas vezes mais frequentes', () => {
  const conta = su => {
    const { match, seen, run } = sala({ mode: 'ffa', mods: su === null ? ['caos'] : [] }, 1);   // treino: sem relógio
    match._startMatch(0, su);
    run(G.CAOS_EVERY * 8);
    return seen.events.filter(e => e.t === 'caos' && e.act === 'go').length;
  };
  const normal = conta(null), dobrado = conta(idx('caos2'));
  assert.ok(dobrado >= normal * 1.4, `normal ${normal}, dobrado ${dobrado}`);
});
