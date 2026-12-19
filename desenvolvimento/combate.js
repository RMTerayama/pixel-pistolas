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

  // Times: vermelho (0) nasce na metade esquerda, azul (1) na direita.
  // strict = nunca nascer do lado inimigo (eliminação e bandeira); senão é só preferência.
  // coop = todos os jogadores são aliados (horda): nasce perto dos vivos e longe dos zumbis (zombies).
  const sideOf = s => s.x < G.MAP_W * G.TILE / 2 ? 0 : 1;
  function pickSpawn(player, players, grenades, { teams = false, strict = false, coop = false, zombies = null } = {}) {
    const killer = players.get(player.killerId);
    const team = teams && player.team !== undefined;
    const rivals = [...players.values()].filter(p => p !== player && p.alive && !coop && (!team || p.team !== player.team));
    const allies = coop ? [...players.values()].filter(p => p !== player && p.alive)
      : team ? [...players.values()].filter(p => p !== player && p.alive && p.team === player.team) : [];
    const threats = coop && zombies ? [...zombies.values()].filter(z => z.alive) : rivals;
    const ranked = currentSpawns().map(s => {
      const nearest = threats.length ? Math.min(350, ...threats.map(p => distance(p, s))) : 350;
      const danger = grenades.some(g => distance(g, s) < G.BLAST + 18);
      const away = killer ? distance(killer, s) : 0;
      const safe = !danger && nearest >= 85 && (!killer || away >= 260);
      const home = team ? (sideOf(s) === player.team ? (strict ? 9000 : 2000) : 0) : 0;
      const friend = allies.length ? Math.max(0, 200 - Math.min(...allies.map(p => distance(p, s)))) : 0;
      return { s, score: home + (safe ? 1500 : 0) - (danger ? 2500 : 0) + nearest * 2 + away + friend + Math.random() * 28 };
    });
    return ranked.sort((a, b) => b.score - a.score)[0].s;
  }

  function bearing(projectile, target, blast) {
    const dx = blast ? projectile.x - target.x : -projectile.vx;
    const dy = blast ? projectile.y - target.y : -projectile.vy;
    return dx || dy ? Math.atan2(dy, dx) : null;
  }
  return { pickSpawn, bearing, sideOf };
}
module.exports = forGame(require('./public/shared'));
module.exports.forGame = forGame;
