// Balanço: tempo para abater (TTK) medido no servidor de verdade, atirando parado num alvo parado.
// As faixas são largas de propósito: pegam número errado (dano 0, arma que mata de um tiro,
// lâmina que nunca mata), não ajuste fino. Mudou o balanço de propósito? Ajuste a faixa aqui.
const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

// armas que não machucam de propósito (bexiga d'água) ficam fora das faixas
const letais = G.GUNS.map((gun, i) => ({ gun, i })).filter(({ gun }) => !gun.splash);

// arma: { gun } ou { blade }; devolve segundos do primeiro disparo até o abate (Infinity = não matou em 6 s)
function ttk(arma, dist) {
  const events = [];
  const match = createMatch((s, str) => { if (s.id === 0) events.push(...JSON.parse(str).e); }, { mode: 'ffa' });
  const a = match.join({ name: 'A' }, { id: 0 }), b = match.join({ name: 'B' }, { id: 1 });
  const tick = () => match.tick(1 / 60, Date.now());
  tick();
  for (const p of [a, b]) Object.assign(p, { spawnProt: 0, idle: false, jump: 0, shield: 0 });
  if ('gun' in arma) Object.assign(a, { gun: arma.gun, ammo: G.GUNS[arma.gun].ammo, special: 0 });
  else Object.assign(a, { blade: arma.blade, bladeUses: G.BLADES[arma.blade].uses || 0 });
  const bits = 'gun' in arma ? G.B.FIRE | G.B.AIM : G.B.KNIFE;
  let t = 0, first = null;
  while (t < 6) {
    // faixa livre no topo do mapa inicial; os dois ficam parados (sem empurrão nem esquiva)
    Object.assign(a, { x: 100, y: 40 });
    Object.assign(b, { x: 100 + dist, y: 40, vx: 0, vy: 0 });
    match.receive(a, { t: 'in', c: [[a.ack + 1, bits, 0]] });
    tick(); t += 1 / 60;
    if (first === null && events.some(e => e.t === 'shot' || e.t === 'slash')) first = t;
    if (events.some(e => e.t === 'kill')) return t - first;
  }
  return Infinity;
}

test('armas de fogo: TTK de perto entre 0,4 e 1,6 s (só a escopeta mata num tiro encostado)', () => {
  letais.forEach(({ gun, i }) => {
    const s = ttk({ gun: i }, 24);
    if (gun.pellets >= 6) assert.ok(s < 0.1, `${gun.name}: ${s}`);
    else assert.ok(s >= 0.4 && s <= 1.6, `${gun.name}: TTK ${s.toFixed(2)} s fora da faixa`);
  });
});

test('meia distância: todas ainda matam; escopeta já não mata num tiro', () => {
  letais.forEach(({ gun, i }) => {
    const s = ttk({ gun: i }, 60);
    assert.ok(s >= 0.3 && s <= 1.8, `${gun.name}: TTK ${s.toFixed(2)} s a 60 px`);
  });
});

test('lança-chamas é de curto alcance: não mata a 120 px', () => {
  const fogo = G.GUNS.findIndex(g => g.flame);
  assert.equal(ttk({ gun: fogo }, 120), Infinity);
});

test('lança-chamas: encostado mata antes da pistola; a meia distância, depois', () => {
  const fogo = G.GUNS.findIndex(g => g.flame), media = (gun, d) => [1, 2, 3, 4, 5].reduce((s) => s + ttk({ gun }, d), 0) / 5;
  assert.ok(media(fogo, 20) <= media(0, 20) + 0.02, `${media(fogo, 20)} x ${media(0, 20)}`);
  assert.ok(media(fogo, 60) > media(0, 60));
});

test('lâminas: todas matam em até 1,6 s; a faca em até 0,7 s', () => {
  G.BLADES.forEach((bl, i) => {
    const s = ttk({ blade: i }, 14);
    assert.ok(s <= (i ? 1.6 : 0.7), `${bl.name}: TTK ${s.toFixed(2)} s`);
  });
});

test('um pente cheio abate alguém; lâmina especial abate pelo menos dois antes de quebrar', () => {
  for (const { gun } of letais) {
    const perShot = gun.explode ? 100 * gun.power : gun.damage * (gun.pellets || 1);
    assert.ok(gun.ammo * perShot >= G.MAX_HP, `${gun.name}: pente só tira ${gun.ammo * perShot}`);
  }
  for (const bl of G.BLADES.slice(1)) assert.ok(bl.uses * bl.damage >= 2 * G.MAX_HP, `${bl.name}: ${bl.uses} usos de ${bl.damage}`);
});
