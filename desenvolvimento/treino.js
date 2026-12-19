function forGame(G) {
  const { B, TILE, MAP_W, MAP_H } = G;
  const cell = p => Math.floor(p.y / TILE) * MAP_W + Math.floor(p.x / TILE);
  const center = i => ({ x: (i % MAP_W + 0.5) * TILE, y: (Math.floor(i / MAP_W) + 0.5) * TILE });

  // Busca do alvo até o bot. Cada célula visitada aponta para o próximo passo.
  function waypoint(bot, target) {
    const start = cell(bot), goal = cell(target);
    if (start === goal) return target;
    const next = new Int16Array(MAP_W * MAP_H).fill(-1);
    next[goal] = goal;
    const queue = [goal];
    for (const i of queue) {
      for (const j of [i - 1, i + 1, i - MAP_W, i + MAP_W]) {
        if (next[j] !== -1) continue;
        const pos = center(j);
        if (G.isWall(pos.x, pos.y)) continue;
        if (j === start) return center(i);
        next[j] = i;
        queue.push(j);
      }
    }
    return center(start);
  }

  return function train(bot, target, dt) {
    bot.bits = 0;
    if (!bot.alive || !target.alive) { bot.reaction = 0; return; }
    const dx = target.x - bot.x, dy = target.y - bot.y, distance = Math.hypot(dx, dy);
    let visible = distance < 215;
    for (let d = 2; visible && d < distance; d += 2)
      visible = !G.isWall(bot.x + dx * d / distance, bot.y + dy * d / distance);
    bot.a = Math.atan2(dy, dx);
    bot.reaction = visible ? (bot.reaction || 0) + dt : 0;
    bot.shotWait = Math.max(0, (bot.shotWait || 0) - dt);
    // calm: durante o tutorial do treino a Faísca anda e serve de alvo, mas não ataca
    if (!bot.calm && bot.reaction > 0.45 && !bot.shotWait && !bot.reload && target.spawnProt <= 0 && !target.idle) {
      bot.bits = B.FIRE;
      bot.shotWait = 0.48;
    }
    // ao alcance da lâmina (faca, ou a que pegou na caixa): golpeia
    if (!bot.calm && visible && distance < G.BLADES[bot.blade || 0].reach && target.spawnProt <= 0 && !target.idle) bot.bits |= B.KNIFE;
    bot.acc = (bot.acc || 0) + dt;
    while (bot.acc >= G.STEP) {
      bot.acc -= G.STEP;
      if (!visible || distance > 125) {
        if (!bot.dest || G.isWall(bot.dest.x, bot.dest.y) || Math.hypot(bot.dest.x - bot.x, bot.dest.y - bot.y) < 2)
          bot.dest = waypoint(bot, target);
        const x = bot.dest.x - bot.x, y = bot.dest.y - bot.y;
        // Alinha primeiro o eixo perpendicular ao corredor.
        if (Math.abs(x) > 1 && (Math.abs(y) <= 1 || Math.abs(x) < Math.abs(y)))
          bot.bits |= x > 0 ? B.R : B.L;
        else bot.bits |= y > 0 ? B.D : B.U;
      } else if (bot.reaction > 0.45) {
        bot.dest = null;
        const side = Math.floor(bot.reaction * 1.4) % 2;
        bot.bits |= Math.abs(dx) > Math.abs(dy) ? (side ? B.U : B.D) : (side ? B.L : B.R);
      }
      G.step(bot, bot.bits, G.STEP);
      bot.bits &= B.FIRE | B.KNIFE;
    }
  };
}
module.exports = forGame(require('./public/shared'));
module.exports.forGame = forGame;
