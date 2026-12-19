function forGame(G) {

  class Supplies {
    constructor() {
      this.items = [];
      this.timer = 1;
      this.bag = [];
      this.lastSite = null;
    }

    update(dt, count, zone, events) {
      for (const item of this.items) {
        item.life -= dt;
        if (item.fall > 0) {
          item.fall = Math.max(0, item.fall - dt);
          if (!item.fall) events.push({ t: 'land', x: item.x, y: item.y, gun: item.gun });
        }
      }
      this.items = this.items.filter(i => i.life > 0);
      this.timer -= dt;
      if (this.timer > 0) return;
      if (!this.deliver(events, zone)) { this.timer = 1; return; }
      this.timer = Math.max(7, 16 - count);
    }

    // entrega uma caixa num ponto livre do mapa. near (opcional): escolhe entre os 3 pontos mais perto dele.
    // useful: só arma que machuca (a caixa garantida da horda nunca é bexiga)
    deliver(events, zone, near, useful = false) {
      let free = G.SITES.filter(([tx, ty]) => {   // pontos de entrega do mapa atual
        const x = tx * G.TILE + 8, y = ty * G.TILE + 8;
        return !G.boxHitsWall(x, y, 7) && [zone, this.lastSite, ...this.items].every(i => !i || Math.hypot(x - i.x, y - i.y) > 52);
      });
      if (!free.length) return false;
      if (near) free = free.map(s => [s, Math.hypot(s[0] * G.TILE + 8 - near.x, s[1] * G.TILE + 8 - near.y)])
        .sort((a, b) => a[1] - b[1]).slice(0, 3).map(([s]) => s);
      const [tx, ty] = free[Math.floor(Math.random() * free.length)];
      const x = tx * G.TILE + 8, y = ty * G.TILE + 8;
      this.lastSite = { x, y };
      // saco: todas as armas especiais e as lâminas (índice negativo) antes de repetir alguma
      if (!this.bag.length) this.bag = [...G.GUNS.map((_, i) => i).slice(1), ...G.BLADES.map((_, i) => -i).slice(1)];
      const hurts = g => g < 0 || G.GUNS[g].damage > 0 || G.GUNS[g].explode;
      const pool = this.bag.map((g, i) => i).filter(i => !useful || hurts(this.bag[i]));
      const gun = pool.length ? this.bag.splice(pool[Math.floor(Math.random() * pool.length)], 1)[0]
        : G.GUNS.map((_, i) => i).slice(1).filter(hurts)[0];
      this.items.push({ x, y, gun, ammo: gun < 0 ? G.BLADES[-gun].uses : G.GUNS[gun].ammo, fall: G.DROP_TIME, life: 25 + G.DROP_TIME });
      events.push({ t: 'incoming', gun });
      return true;
    }

    // ao morrer cai tudo: a arma especial e a lâmina
    drop(p) { this.dropGun(p); this.dropBlade(p); }
    dropGun(p) {
      if (!p.special) return;
      this.items.push({ x: p.x, y: p.y, gun: p.special, ammo: p.rounds, fall: 0, life: 10, used: true });
      p.special = p.gun = p.rounds = 0;
    }
    dropBlade(p) {
      if (!p.blade) return;
      this.items.push({ x: p.x, y: p.y, gun: -p.blade, ammo: p.bladeUses, fall: 0, life: 10, used: true });
      p.blade = p.bladeUses = 0;
    }

    take(p, events) {
      let distance = G.TAKE_RADIUS, chosen;
      for (const i of this.items) {
        const d = Math.hypot(i.x - p.x, i.y - p.y);
        if (i.fall || d > distance) continue;
        if (G.isWall((p.x + i.x) / 2, (p.y + i.y) / 2)) continue;
        chosen = i; distance = d;
      }
      if (!chosen) return;
      this.items.splice(this.items.indexOf(chosen), 1);
      if (chosen.gun < 0) {                       // lâmina: troca a faca, a arma de fogo fica como está
        const blade = -chosen.gun;
        if (p.blade === blade) p.bladeUses = Math.min(G.BLADES[blade].uses, p.bladeUses + chosen.ammo);
        else { this.dropBlade(p); p.blade = blade; p.bladeUses = chosen.ammo; }
        events.push({ t: 'equip', id: p.id, x: p.x, y: p.y, gun: chosen.gun });
        return;
      }
      if (p.special === chosen.gun) p.rounds = Math.min(G.GUNS[p.special].ammo, p.rounds + chosen.ammo);
      else {
        this.dropGun(p);
        p.special = chosen.gun;
        p.rounds = chosen.ammo;
      }
      p.gun = p.special;
      events.push({ t: 'equip', id: p.id, x: p.x, y: p.y, gun: p.gun });
    }
  }

  function fire(p, emit, events) {
    const id = p.gun, gun = G.GUNS[id], aimed = p.bits & G.B.AIM;
    p.cool = gun.delay * (p.boost ? 0.55 : 1);
    p.spawnProt = 0;
    if (id) {
      if (--p.rounds === 0) p.gun = p.special = 0;
    } else if (--p.ammo === 0) p.reload = G.RELOAD_TIME;
    const x = p.x + Math.cos(p.a) * 9, y = p.y + Math.sin(p.a) * 9;
    events.push({ t: 'shot', id: p.id, x: Math.round(x), y: Math.round(y), gun: id });
    if (G.isWall(x, y)) {
      // cano dentro da parede: bala some, mas a granada explode (e a bexiga estoura) ali mesmo
      if (gun.explode || gun.splash) emit({ owner: p.id, gun: id, x: p.x, y: p.y, vx: Math.cos(p.a) * gun.speed, vy: Math.sin(p.a) * gun.speed, life: 0.1, bounces: 0 });
      return;
    }
    for (let i = 0; i < (gun.pellets || 1); i++) {
      const spread = gun.pellets ? (i / (gun.pellets - 1) - 0.5) * (aimed ? 0.72 : 1)
        : (Math.random() - 0.5) * (aimed ? (gun.aimSpread ?? (id === 2 ? 0.3 : 0)) : 1);
      const angle = p.a + spread * gun.spread;
      emit({ owner: p.id, gun: id, x, y, vx: Math.cos(angle) * gun.speed, vy: Math.sin(angle) * gun.speed,
        life: gun.life, bounces: gun.bounces || 0 });
    }
  }

  function advance(b, dt, events) {
    const x = b.x + b.vx * dt, y = b.y + b.vy * dt;
    if (!G.isWall(x, y)) { b.x = x; b.y = y; return true; }
    const gun = G.GUNS[b.gun] || G.GUNS[0];
    if (!gun.flame && !gun.splash) events.push({ t: 'spark', x: Math.round(x), y: Math.round(y), slap: gun.slap ? 1 : undefined });
    if (!b.bounces) return false;
    b.bounces--;
    const wallX = G.isWall(x, b.y), wallY = G.isWall(b.x, y);
    if (wallX || !wallY) b.vx *= -1;
    if (wallY || !wallX) b.vy *= -1;
    return true;
  }

  return { Supplies, fire, advance };
}
module.exports = forGame(require('./public/shared'));
module.exports.forGame = forGame;
