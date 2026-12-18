function forGame(G) {
  const { TILE, MAP_W, BLAST } = G;

  class Walls {
    constructor() {
      this.open = new Map();
      this.clock = 0;
    }

    blast(x, y) {
      const affected = [];
      for (let ty = Math.floor((y - BLAST) / TILE); ty <= (y + BLAST) / TILE; ty++) {
        for (let tx = Math.floor((x - BLAST) / TILE); tx <= (x + BLAST) / TILE; tx++) {
          if (!G.canBreak(tx, ty)) continue;
          const distance = Math.hypot((tx + 0.5) * TILE - x, (ty + 0.5) * TILE - y);
          if (distance <= BLAST) affected.push({ id: ty * MAP_W + tx, distance });
        }
      }
      // Fecha primeiro as bordas, deixando o centro da passagem livre por mais tempo.
      affected.sort((a, b) => b.distance - a.distance);
      affected.forEach(({ id }, index) => {
        G.setBroken(id, true);
        this.open.set(id, this.clock + 15 + index * 0.32);
      });
    }

    update(dt, players, grenades, items) {
      this.clock += dt;
      for (const [id, at] of this.open) {
        if (this.clock + 1e-8 < at) continue;
        const x = (id % MAP_W + 0.5) * TILE, y = (Math.floor(id / MAP_W) + 0.5) * TILE;
        const touches = (p, radius) => Math.abs(p.x - x) <= TILE / 2 + radius && Math.abs(p.y - y) <= TILE / 2 + radius;
        if ([...players.values()].some(p => p.alive && touches(p, G.RADIUS)) ||
            grenades.some(g => touches(g, 3)) || items.some(i => touches(i, 0))) continue;
        G.setBroken(id, false);
        this.open.delete(id);
      }
    }

    snapshot() {
      return Array.from(this.open, ([id, at]) => [id, Math.max(0, Math.ceil((at - this.clock) * 10))]);
    }

    reset() {
      for (const id of this.open.keys()) G.setBroken(id, false);
      this.open.clear();
    }
  }

  return Walls;
}
module.exports = forGame(require('./public/shared'));
module.exports.forGame = forGame;
