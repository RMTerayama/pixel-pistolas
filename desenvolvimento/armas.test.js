const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

// Sala com n humanos (sem bot) num corredor livre do primeiro mapa.
function room(n = 2, mods = []) {
  const seen = { state: null, events: [] };
  const match = createMatch((sock, str) => {
    if (sock.id !== 0) return;
    seen.state = JSON.parse(str);
    seen.events.push(...seen.state.e);
  }, { mode: 'ffa', mods });
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(match.join({ name: 'J' + i }, { id: i }));
  const tick = (dt = 1 / 60) => match.tick(dt, Date.now());
  // corredor horizontal sem parede por 140 px (com folga do raio)
  let lane;
  for (let y = 24; y < G.MAP_H * G.TILE - 24 && !lane; y += 4)
    for (let x = 24; x < G.MAP_W * G.TILE - 170 && !lane; x += 4) {
      let ok = true;
      for (let d = 0; d <= 140 && ok; d += 2) ok = !G.boxHitsWall(x + d, y, G.RADIUS + 1);
      if (ok) lane = { x, y };
    }
  const ready = () => ps.forEach((p, i) => Object.assign(p, { spawnProt: 0, idle: false, jump: 0, budget: 1, x: 600 - i * 30, y: lane.y }));
  ready();
  // posiciona a e b no corredor (b à frente de a, a dx px; dy opcional)
  const place = (a, b, dx, dy = 0) => {
    ready();
    Object.assign(a, { x: lane.x + 10, y: lane.y, a: 0 });
    Object.assign(b, { x: lane.x + 10 + dx, y: lane.y + dy, hp: 100, shield: 0, alive: true });
  };
  const send = (p, bits, a = 0) => { p.budget = 1; match.receive(p, { t: 'in', c: [[p.ack + 1, bits, a]] }); };
  const since = k => seen.events.slice(k);
  return { match, ps, seen, tick, place, send, since, lane };
}

test('chicote alcança longe e estreito; a faca não chega lá', () => {
  const r = room(); const [a, b] = r.ps;
  r.place(a, b, 40);
  r.send(a, G.B.KNIFE); r.tick();
  assert.equal(b.hp, 100, 'faca não alcança 40 px');
  r.tick(1);                                           // passa a recarga
  Object.assign(a, { blade: 1, bladeUses: G.BLADES[1].uses });
  r.place(a, b, 40);
  const k = r.seen.events.length;
  r.send(a, G.B.KNIFE); r.tick();
  assert.equal(b.hp, 100 - G.BLADES[1].damage, 'chicote alcança');
  const hit = r.since(k).find(e => e.t === 'hit' && e.id === b.id);
  assert.equal(hit.bl, 1);
  assert.equal(r.since(k).find(e => e.t === 'slash').w, 1);
  assert.equal(a.bladeUses, G.BLADES[1].uses - 1, 'gastou um uso');
});

test('espada longa pega de lado (arco largo) e acaba voltando para a faca', () => {
  const r = room(); const [a, b] = r.ps;
  const side = (d, ang) => { r.place(a, b, 0); Object.assign(b, { x: a.x + Math.cos(ang) * d, y: a.y + Math.sin(ang) * d }); };
  // 25 px a 80° da mira: fora do arco da faca, dentro do da espada (se não houver parede)
  const ang = 1.4 * (G.isWall(a.x, a.y + 25) ? -1 : 1);
  side(25, ang);
  assert(!G.boxHitsWall(b.x, b.y, G.RADIUS), "espaço livre ao lado no corredor");
  r.send(a, G.B.KNIFE); r.tick();
  assert.equal(b.hp, 100, 'faca não pega de lado');
  r.tick(1);
  Object.assign(a, { blade: 3, bladeUses: 1 });
  side(25, ang);
  const k = r.seen.events.length;
  r.send(a, G.B.KNIFE); r.tick();
  assert.equal(b.hp, 100 - G.BLADES[3].damage);
  assert.equal(a.blade, 0, 'último uso: volta a faca');
  assert(r.since(k).some(e => e.t === 'broke' && e.id === a.id && e.bl === 3));
});

test('motosserra corta sem parar enquanto F fica apertado', () => {
  const r = room(); const [a, b] = r.ps;
  Object.assign(a, { blade: 2, bladeUses: G.BLADES[2].uses });
  r.place(a, b, 14);
  const k = r.seen.events.length;
  for (let i = 0; i < 30; i++) { r.send(a, G.B.KNIFE); r.tick(); }      // meio segundo segurando
  const hits = r.since(k).filter(e => e.t === 'hit' && e.id === b.id && e.bl === 2).length;
  assert(hits >= 4, `cortou ${hits} vezes`);
  assert.equal(b.hp, 100 - hits * G.BLADES[2].damage);
});

test('lâmina cai no chão quando o dono morre e outro pode pegar', () => {
  const r = room(2, ['umtiro']); const [a, b] = r.ps;
  Object.assign(b, { blade: 1, bladeUses: 7 });
  r.place(a, b, 14);
  r.send(a, G.B.KNIFE); r.tick();
  assert.equal(b.alive, false);
  assert.equal(b.blade, 0);
  const drop = r.seen.state.drops.find(d => d[2] === -1);
  assert(drop, 'chicote no chão');
  assert.equal(drop[3], 7, 'com os usos que sobraram');
  a.x = drop[0]; a.y = drop[1];
  r.send(a, G.B.TAKE); r.tick();
  assert.equal(a.blade, 1);
  assert.equal(a.bladeUses, 7);
  assert.equal(a.gun, 0, 'a arma de fogo não muda');
});

function shoot(r, p, gun, a = 0) {
  Object.assign(p, { special: gun, gun, rounds: G.GUNS[gun].ammo, cool: 0 });
  r.send(p, G.B.FIRE | G.B.AIM, a); r.tick();
  r.send(p, 0, a);
}

test('lança-granadas explode em quem acerta (dano de explosão reduzido)', () => {
  const r = room(); const [a, b] = r.ps;
  r.place(a, b, 60);
  const k = r.seen.events.length;
  shoot(r, a, 12);
  for (let i = 0; i < 30; i++) r.tick();
  const ev = r.since(k);
  assert(ev.some(e => e.t === 'blast'), 'explodiu');
  const hit = ev.find(e => e.t === 'hit' && e.id === b.id);
  assert(hit && hit.blast, 'dano de explosão');
  assert(hit.amount <= Math.round(100 * G.GUNS[12].power) && hit.amount > 40);
});

test('lança-granadas explode no fim do alcance mesmo sem acertar ninguém', () => {
  const r = room(); const [a, b] = r.ps;
  r.place(a, b, 0, 0); b.x = 900; b.y = 900; b.alive = false;
  const k = r.seen.events.length;
  shoot(r, a, 12, Math.PI);                          // para trás: parede ou fim do alcance
  for (let i = 0; i < 70; i++) r.tick();
  assert.equal(r.since(k).filter(e => e.t === 'blast').length, 1);
});

test('lança-granadas encostado na parede explode ali (e machuca quem atirou)', () => {
  const r = room(); const [a, b] = r.ps;
  r.place(a, b, 0, 0); b.x = 600;
  // parede logo acima: o cano fica dentro dela
  let spot = null;
  for (let y = 12; y < G.MAP_H * G.TILE && !spot; y += 2)
    for (let x = 20; x < G.MAP_W * G.TILE - 20 && !spot; x += 2)
      if (!G.boxHitsWall(x, y, G.RADIUS) && G.isWall(x, y - 9)) spot = { x, y };
  Object.assign(a, spot, { hp: 100 });
  const k = r.seen.events.length;
  shoot(r, a, 12, -Math.PI / 2);
  for (let i = 0; i < 10; i++) r.tick();
  const ev = r.since(k);
  assert.equal(ev.filter(e => e.t === 'blast').length, 1, 'explodiu na parede');
  assert(ev.some(e => e.t === 'hit' && e.id === a.id && e.blast), 'atirador levou a explosão');
});

test('lança-chamas atravessa alvos e não solta faísca na parede', () => {
  const r = room(3); const [a, b, c] = r.ps;
  r.place(a, b, 20); Object.assign(c, { x: a.x + 30, y: a.y, hp: 100, alive: true });
  const k = r.seen.events.length;
  for (let i = 0; i < 6; i++) { shoot(r, a, 11); for (let j = 0; j < 4; j++) r.tick(); }
  const ev = r.since(k);
  assert(ev.some(e => e.t === 'hit' && e.id === b.id && e.w === 11), 'queimou o primeiro');
  assert(ev.some(e => e.t === 'hit' && e.id === c.id && e.w === 11), 'e o de trás');
  assert(!ev.some(e => e.t === 'spark'), 'chama não faz faísca');
});

test('chinelo quica fazendo "tlec" e marca o acerto', () => {
  const r = room(); const [a, b] = r.ps;
  r.place(a, b, 50);
  let k = r.seen.events.length;
  shoot(r, a, 10);
  for (let i = 0; i < 20; i++) r.tick();
  const hit = r.since(k).find(e => e.t === 'hit' && e.id === b.id);
  assert.equal(hit.w, 10);
  assert.equal(hit.amount, G.GUNS[10].damage);
  // contra a parede: faísca com "slap"
  r.place(a, b, 0); b.alive = false; b.x = b.y = 900;
  k = r.seen.events.length;
  shoot(r, a, 10, Math.PI);
  for (let i = 0; i < 90; i++) r.tick();
  assert(r.since(k).some(e => e.t === 'spark' && e.slap), 'tlec na parede');
});

test('itemOf: índice negativo é lâmina; estado manda a lâmina e os usos', () => {
  assert.equal(G.itemOf(-3).name, 'ESPADA LONGA');
  assert.equal(G.itemOf(10).name, 'CHINELO');
  assert.equal(G.KNIFE, G.BLADES[0]);
  const r = room(); const [a] = r.ps;
  Object.assign(a, { blade: 2, bladeUses: 50 }); r.tick();
  const me = r.seen.state.p.find(p => p.id === a.id);
  assert.equal(me.bl, 2); assert.equal(me.bu, 50);
});
