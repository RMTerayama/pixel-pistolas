// Faísca mais esperta: vai às caixas boas (prefere lâmina, ignora a bexiga), recua de lança-chamas e
// motosserra, usa o lança-granadas só de meia distância, encosta quando tem lâmina e busca o chapéu.
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./public/shared');
const train = require('./treino');

// área aberta de 10x5 células num mapa qualquer: ARENA.x ± 80 px e ARENA.y ± 40 px sem parede
function aberto() {
  for (let m = 0; m < G.MAPS.length; m++) {
    G.loadMap(m);
    for (let cy = 3; cy < G.MAP_H - 3; cy++) for (let cx = 6; cx < G.MAP_W - 5; cx++) {
      let ok = true;
      for (let y = cy - 2; y <= cy + 2 && ok; y++) for (let x = cx - 5; x <= cx + 4 && ok; x++) ok = !G.isWall(x * G.TILE + 8, y * G.TILE + 8);
      if (ok) return { m, x: cx * G.TILE, y: cy * G.TILE + 8 };
    }
  }
  throw new Error('nenhum mapa com área aberta');
}
const ARENA = aberto();
test.after(() => G.loadMap(0));

const novo = (x, y, extra = {}) => ({ x, y, a: 0, alive: true, hp: 100, spawnProt: 0, idle: false, gun: 0, special: 0, blade: 0, dc: 0, jump: 0, hv: 0, vx: 0, vy: 0, kx: 0, ky: 0, ...extra });
const longe = () => novo(ARENA.x + 900, ARENA.y);          // fora de vista (mais de 215 px)
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function rodar(bot, target, world, s, cada) {
  const out = { bits: 0 };
  for (let i = 0; i < Math.round(s * 60); i++) {
    train(bot, target, 1 / 60, world);
    out.bits |= bot.bits;
    if (cada) cada(i);
  }
  return out;
}

test('sem arma especial vai até a caixa (e prefere a lâmina a uma arma um pouco mais perto)', () => {
  G.loadMap(ARENA.m);
  const bot = novo(ARENA.x - 60, ARENA.y);
  const arma = { x: ARENA.x, y: ARENA.y - 16, gun: 3, fall: 0 }, faca = { x: ARENA.x + 16, y: ARENA.y + 16, gun: -3, fall: 0 };
  let perto = Infinity;
  rodar(bot, longe(), { items: [arma, faca] }, 3, () => { perto = Math.min(perto, dist(bot, faca)); });
  assert.ok(perto < G.TAKE_RADIUS, `chegou na espada (${perto.toFixed(1)})`);
});

test('caixa caindo ou de bexiga não atrai; com arma especial ela não busca caixa', () => {
  G.loadMap(ARENA.m);
  const items = [{ x: ARENA.x + 40, y: ARENA.y, gun: 13, fall: 0 }, { x: ARENA.x - 40, y: ARENA.y, gun: 3, fall: 1.5 }];
  const bot = novo(ARENA.x, ARENA.y + 16);
  rodar(bot, longe(), { items }, 0.05);
  assert.equal(bot.goalKey, 't', 'segue o alvo');
  const armado = novo(ARENA.x, ARENA.y + 16, { gun: 5, special: 5 });
  rodar(armado, longe(), { items: [{ x: ARENA.x + 40, y: ARENA.y, gun: 3, fall: 0 }] }, 0.05);
  assert.equal(armado.goalKey, 't');
});

test('recua de quem está com lança-chamas ou motosserra; de pistola ela não foge', () => {
  for (const [arma, foge] of [[{ gun: 11, special: 11 }, true], [{ blade: 2 }, true], [{}, false]]) {
    G.loadMap(ARENA.m);
    const alvo = novo(ARENA.x, ARENA.y, arma), bot = novo(ARENA.x + 30, ARENA.y);
    rodar(bot, alvo, {}, 0.6);
    const d = dist(bot, alvo);
    if (foge) assert.ok(d > 60, `${JSON.stringify(arma)}: abriu distância (${d.toFixed(0)})`);
    else assert.ok(d < 60, `pistola: não fugiu (${d.toFixed(0)})`);
  }
});

test('lança-granadas: de perto troca para a pistola, de meia distância volta e atira', () => {
  G.loadMap(ARENA.m);
  const alvo = novo(ARENA.x - 70, ARENA.y);
  const bot = novo(ARENA.x - 40, ARENA.y, { gun: 12, special: 12, rounds: 4 });
  train(bot, alvo, 1 / 60, {});
  assert.equal(bot.gun, 0, 'colado: pistola');
  const bot2 = novo(ARENA.x + 50, ARENA.y, { gun: 0, special: 12, rounds: 4 });
  const alvo2 = novo(ARENA.x - 70, ARENA.y);
  let atirou = false;
  for (let i = 0; i < 60; i++) {
    Object.assign(bot2, { x: ARENA.x + 50, y: ARENA.y });          // segura a distância (120 px)
    train(bot2, alvo2, 1 / 60, {});
    if (bot2.bits & G.B.FIRE) { atirou = true; assert.equal(bot2.gun, 12); }
  }
  assert.ok(atirou, 'atirou granada de meia distância');
});

test('com lâmina encosta e golpeia', () => {
  G.loadMap(ARENA.m);
  const alvo = novo(ARENA.x - 60, ARENA.y);
  const bot = novo(ARENA.x + 60, ARENA.y, { blade: 3 });
  const r = rodar(bot, alvo, {}, 2.5);
  assert.ok(dist(bot, alvo) < G.BLADES[3].reach + 4, `encostou (${dist(bot, alvo).toFixed(0)})`);
  assert.ok(r.bits & G.B.KNIFE, 'golpeou');
});

test('vai buscar o chapéu no chão; com tutorial aberto passeia sem atacar', () => {
  G.loadMap(ARENA.m);
  const hat = { x: ARENA.x + 60, y: ARENA.y + 16, holder: 0 };
  const bot = novo(ARENA.x - 60, ARENA.y);
  let perto = Infinity;
  rodar(bot, longe(), { hat }, 3, () => { perto = Math.min(perto, dist(bot, hat)); });
  assert.ok(perto < G.HAT.reach, `chegou no chapéu (${perto.toFixed(1)})`);
  const calma = novo(ARENA.x + 20, ARENA.y, { calm: true });
  const r = rodar(calma, novo(ARENA.x - 20, ARENA.y), {}, 2);
  assert.equal(r.bits & (G.B.FIRE | G.B.KNIFE), 0);
});
