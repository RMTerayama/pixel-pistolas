const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./public/shared');
const { Supplies, fire, advance } = require('./arsenal');

const player = () => ({ x: 24, y: 24, gun: 0, special: 0, rounds: 0, ammo: G.MAG_SIZE, a: 0, bits: G.B.AIM });
const zone = { x: 200, y: 104 };

test('entregas sem repetir até sair tudo (armas e lâminas), em locais livres, com aviso antes da coleta', () => {
  const supplies = new Supplies(), events = [], items = new Set();
  const total = G.GUNS.length - 1 + G.BLADES.length - 1;
  for (let n = 0; n < total; n++) {
    supplies.update(supplies.timer, 2, zone, events);
    const i = supplies.items.at(-1);
    assert.equal(i.fall, G.DROP_TIME);
    assert(!G.boxHitsWall(i.x, i.y, 7));
    const p = { ...player(), x: i.x, y: i.y };
    supplies.take(p, events);
    assert.equal(p.gun, 0);
    supplies.update(G.DROP_TIME, 2, zone, events);
    supplies.take(p, events);
    if (i.gun < 0) {                       // lâmina: troca a faca e não mexe na arma de fogo
      assert.equal(p.blade, -i.gun);
      assert.equal(p.bladeUses, G.BLADES[-i.gun].uses);
      assert.equal(p.gun, 0);
    } else assert.equal(p.gun, i.gun);
    items.add(i.gun);
    supplies.take(p, events);
    assert.equal(supplies.items.length, 0);
  }
  assert.equal(items.size, total);
  assert.equal(events.filter(e => e.t === 'land').length, total);
});

test('coleta exclusiva, troca e descarte preservam munição restante', () => {
  const s = new Supplies(), p = player(), other = player();
  s.items.push({ x: 24, y: 24, gun: 2, ammo: 13 });
  s.take(p, []); s.take(other, []);
  assert.equal(other.gun, 0);
  fire(p, () => {}, []);
  s.items.push({ x: 24, y: 24, gun: 3, ammo: 5 });
  s.take(p, []); s.take(other, []);
  assert.equal(p.gun, 3);
  assert.equal(other.rounds, 12);
  s.drop(other);
  s.update(10, 2, zone, []);
  assert(!s.items.some(i => i.used));
});

test('cada especial volta à pistola sem consumir o pente dela', () => {
  for (let id = 1; id < G.GUNS.length; id++) {
    const p = { ...player(), special: id, gun: id, rounds: 1 };
    const shots = [];
    fire(p, b => shots.push(b), []);
    assert.equal(shots.length, G.GUNS[id].pellets || 1);
    assert.equal(p.gun, 0);
    assert.equal(p.special, 0);
    assert.equal(p.ammo, G.MAG_SIZE);
    assert.equal(shots[0].gun, id);
  }
});

test('ricochete reflete duas vezes e para na terceira parede', () => {
  const b = { x: 17, y: 24, vx: -360, vy: 0, bounces: 2 };
  assert(advance(b, 0.005, []));
  assert.equal(b.vx, 360);
  b.x = 159;
  assert(advance(b, 0.005, []));
  assert.equal(b.vx, -360);
  b.x = 17;
  assert(!advance(b, 0.005, []));
});
