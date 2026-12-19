const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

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
  return { match, ps, seen, tick, run };
}
const caosEv = seen => seen.events.filter(e => e.t === 'caos');
// ponto no meio de um corredor horizontal livre de pelo menos 260 px (para medir deslocamento)
function pista() {
  for (let y = G.TILE / 2; y < G.MAP_H * G.TILE; y += G.TILE)
    for (let x0 = G.TILE; x0 < G.MAP_W * G.TILE - 260; x0 += G.TILE / 2) {
      let ok = true;
      for (let x = x0 - 130; x <= x0 + 130 && ok; x += 2) if (G.boxHitsWall(x, y, G.RADIUS + 1)) ok = false;
      if (ok) return { x: x0, y, jump: 0, jcd: 0, dc: 0 };
    }
  throw new Error('mapa sem corredor');
}

test('eventos do caos: desligados por padrão, opção disponível em todos os modos', () => {
  const { seen, run } = sala({ mode: 'ffa' });
  run(120);
  assert.equal(caosEv(seen).length, 0);
  assert.equal(seen.state.cx, undefined);
  assert.equal(seen.state.cl, undefined);
  for (const m of G.MODES) assert.ok(G.modsFor(m.id).includes('caos'), m.id);
});

test('ciclo do caos: aviso de 3 s, evento de 12 s, fim; clima só durante o evento', () => {
  const { match, seen, run, tick } = sala({ mode: 'ffa', mods: ['caos'] });
  const warn = () => caosEv(seen).find(e => e.act === 'warn');
  let t = 0;
  while (!warn() && t < G.CAOS_EVERY) { tick(); t += 1 / 60; }   // o primeiro chega antes do intervalo normal
  assert.ok(warn(), 'nenhum aviso');
  assert.deepEqual(seen.state.cx, [warn().i, 0, G.CAOS_WARN]);
  assert.equal(seen.state.cl, undefined, 'clima normal durante o aviso');
  const go = () => caosEv(seen).find(e => e.act === 'go');
  let w = 0;
  while (!go()) { tick(); w += 1 / 60; }
  assert.ok(Math.abs(w - G.CAOS_WARN) < 0.05, `aviso de ${w} s`);
  const ev = G.CAOS[go().i];
  assert.deepEqual(seen.state.cx.slice(0, 2), [go().i, 1]);
  if (ev.clima) assert.deepEqual(seen.state.cl, { ...G.CLIMA, ...ev.clima });
  run(G.CAOS_TIME + 0.1);
  assert.ok(caosEv(seen).some(e => e.act === 'end'));
  assert.equal(seen.state.cl, undefined, 'clima volta ao normal');
  assert.equal(match.info().count, 2);
});

test('todos os eventos acontecem e nunca o mesmo duas vezes seguidas', () => {
  const { seen, run } = sala({ mode: 'ffa', mods: ['caos'] }, 1);   // treino: sem relógio
  run(G.CAOS_EVERY * 20);
  const gos = caosEv(seen).filter(e => e.act === 'go').map(e => e.i);
  assert.ok(gos.length >= 12, `só ${gos.length} eventos`);
  for (let i = 0; i + G.CAOS.length <= gos.length; i += G.CAOS.length)
    assert.deepEqual(gos.slice(i, i + G.CAOS.length).sort(), G.CAOS.map((_, i) => i), 'cada rodada tem todos');
  for (let i = 1; i < gos.length; i++) assert.notEqual(gos[i], gos[i - 1]);
});

test('fim de partida encerra o evento e devolve o clima normal', () => {
  const { match, seen, run, tick } = sala({ mode: 'ffa', mods: ['caos'] });
  run(G.CAOS_EVERY * 1.3);
  while (!seen.state.cl) tick();
  match.tick(G.MODES[0].time + 1, Date.now());
  tick();
  assert.equal(seen.state.cl, undefined);
  assert.equal(seen.state.cx, undefined);
});

test('chuva de granadas: caem do céu em lugar aberto, com aviso, e o abate é do CÉU', () => {
  const { match, seen, ps, tick } = sala({ mode: 'ffa', mods: ['caos'] });
  const chuva = G.CAOS.findIndex(e => e.id === 'granadas');
  // força o evento da chuva
  const caos = match._caos;
  caos.start(chuva);
  const sky = [];
  for (let t = 0; t < G.CAOS_WARN + G.CAOS_TIME; t += 1 / 60) {
    for (const p of ps) { p.spawnProt = 0; p.idle = false; }
    tick();
    for (const g of seen.state.g) {
      if (g[3] !== 1 || sky.some(s => s[0] === g[0] && s[1] === g[1])) continue;
      sky.push(g);
      // parede quebrada por outra granada também é lugar aberto
      const broken = seen.state.walls.map(r => r[0]);
      for (const id of broken) G.setBroken(id, true);
      const wall = G.boxHitsWall(g[0], g[1], 4);
      for (const id of broken) G.setBroken(id, false);
      assert.ok(!wall, `granada na parede em ${g[0]},${g[1]}`);
      assert.ok(g[2] > G.FUSE, 'chega com tempo de queda + pavio');
    }
  }
  assert.ok(sky.length >= 10, `só ${sky.length} granadas`);
  const kills = seen.events.filter(e => e.t === 'kill');
  for (const k of kills) assert.equal(k.killer, 'O CÉU');
  for (const k of kills) assert.equal(k.kid, 0, 'granada do céu não tem id de matador');
  for (const k of kills) assert.ok(k.vid > 0, 'vítima da granada do céu é um jogador');
});

test('piso escorregadio: o boneco continua deslizando depois de soltar a tecla', () => {
  const s = pista(), sx = s.x;
  G.setClima({ slip: 3 });
  for (let i = 0; i < 60; i++) G.step(s, G.B.R, G.STEP);
  assert.ok(s.x - sx > 20 && s.x - sx < G.SPEED * 0.8, `acelera devagar (${s.x - sx})`);
  const x0 = s.x;
  for (let i = 0; i < 30; i++) G.step(s, 0, G.STEP);
  assert.ok(s.x - x0 > 10, 'desliza sem tecla');
  G.setClima();
  const n = pista(), nx = n.x;
  for (let i = 0; i < 60; i++) G.step(n, G.B.R, G.STEP);
  assert.ok(Math.abs(n.x - nx - G.SPEED) < 1, 'sem caos: velocidade cheia na hora');
  const n0 = n.x;
  G.step(n, 0, G.STEP);
  assert.equal(n.x, n0, 'sem caos: para na hora');
});

test('pulo de mola e hora do café', () => {
  const s = pista();
  G.setClima({ jump: 1.7 });
  G.step(s, G.B.JUMP, G.STEP);
  assert.ok(Math.abs(s.jump - G.JUMP_TIME * 1.7) < 1e-9);
  assert.ok(G.jumpHeight(s.jump / 2) > 10, 'pula mais alto');
  G.setClima({ speed: 1.35 });
  const c = pista(), cx = c.x;
  for (let i = 0; i < 60; i++) G.step(c, G.B.R, G.STEP);
  assert.ok(Math.abs(c.x - cx - G.SPEED * 1.35) < 1);
  G.setClima();
});

test('predição no gelo: o estado da rede (vx, vy, cl) reproduz o servidor', () => {
  const { match, seen, ps: [a], tick } = sala({ mode: 'ffa', mods: ['caos'] }, 1);
  match._caos.start(G.CAOS.findIndex(e => e.id === 'gelo'));
  for (let t = 0; t < G.CAOS_WARN + 0.5; t += 1 / 60) tick();
  // aqui o servidor anda; o "cliente" pega o estado e prevê os mesmos comandos
  for (let i = 0; i < 20; i++) { match.receive(a, { t: 'in', c: [[a.ack + 1, G.B.R | G.B.D, 0]] }); tick(); }
  const sp = seen.state.p.find(p => p.id === a.id);
  assert.ok(sp.vx > 0 && sp.vy > 0, 'manda a velocidade');
  const C = G.createGame();
  C.loadMap(seen.state.map);
  C.setClima(seen.state.cl);
  const base = { x: sp.x, y: sp.y, jump: sp.j, jcd: sp.jc, dc: sp.dc, vx: sp.vx, vy: sp.vy };
  const bits = [G.B.R, G.B.R, 0, 0, G.B.U, G.B.U, G.B.L, 0, 0, 0];
  for (const b of bits) { match.receive(a, { t: 'in', c: [[a.ack + 1, b, 0]] }); tick(); C.step(base, b, G.STEP); }
  assert.ok(Math.hypot(base.x - a.x, base.y - a.y) < 0.2, `diferença ${base.x - a.x}, ${base.y - a.y}`);
});
