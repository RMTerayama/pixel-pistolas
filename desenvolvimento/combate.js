function forGame(G) {
  // pontos de nascimento do mapa ATUAL (recalculados quando o mapa troca)
  let spawnCache = null, spawnVersion = -1;
  function currentSpawns() {
    if (spawnVersion === G.mapVersion && spawnCache) return spawnCache;
    spawnCache = []; spawnVersion = G.mapVersion;
    G.MAP.forEach((row, y) => [...row].forEach((tile, x) => {
      if (tile === 'S') spawnCache.push({ x: (x + 0.5) * G.TILE, y: (y + 0.5) * G.TILE });
    }));
    return spawnCache;
  }
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function pickSpawn(player, players, grenades) {
    const killer = players.get(player.killerId);
    const rivals = [...players.values()].filter(p => p !== player && p.alive);
    const ranked = currentSpawns().map(s => {
      const nearest = Math.min(350, ...rivals.map(p => distance(p, s)));
      const danger = grenades.some(g => distance(g, s) < G.BLAST + 18);
      const away = killer ? distance(killer, s) : 0;
      const safe = !danger && nearest >= 85 && (!killer || away >= 260);
      return { s, score: (safe ? 1500 : 0) - (danger ? 2500 : 0) + nearest * 2 + away + Math.random() * 28 };
    });
    return ranked.sort((a, b) => b.score - a.score)[0].s;
  }

  function bearing(projectile, target, blast) {
    const dx = blast ? projectile.x - target.x : -projectile.vx;
    const dy = blast ? projectile.y - target.y : -projectile.vy;
    return dx || dy ? Math.atan2(dy, dx) : null;
  }
  return { pickSpawn, bearing };
}
module.exports = forGame(require('./public/shared'));
module.exports.forGame = forGame;
