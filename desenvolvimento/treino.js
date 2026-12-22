function forGame(G) {
  const { B, TILE, MAP_W, MAP_H } = G;
  const cell = p => Math.floor(p.y / TILE) * MAP_W + Math.floor(p.x / TILE);
  const center = i => ({ x: (i % MAP_W + 0.5) * TILE, y: (Math.floor(i / MAP_W) + 0.5) * TILE });

  // Busca do alvo até o bot. Cada célula visitada aponta para o próximo passo.
  // Com dois caminhos do mesmo tamanho, dois bots trocavam de lado ao mesmo tempo e ficavam num vaivém
  // espelhado para sempre. Quem percebe que está indo e voltando escolhe um caminho e segue nele (bot.rota).
  function waypoint(bot, target) {
    const start = cell(bot), goal = cell(target);
    if (start === goal) { bot.rota = null; return target; }
    if (bot.rota) {
      const i = bot.rota.indexOf(start);
      if (i >= 0 && i < bot.rota.length - 1 && !G.isWall(center(bot.rota[i + 1]).x, center(bot.rota[i + 1]).y)) return center(bot.rota[i + 1]);
      bot.rota = null;
    }
    const trilha = bot.trilha = [...(bot.trilha || []).slice(-7), start];
    const preso = trilha.length === 8 && new Set(trilha).size <= 3 && Math.random() < 0.5;
    const next = new Int16Array(MAP_W * MAP_H).fill(-1);
    next[goal] = goal;
    const queue = [goal];
    for (const i of queue) {
      for (const j of [i - 1, i + 1, i - MAP_W, i + MAP_W]) {
        if (next[j] !== -1) continue;
        const pos = center(j);
        if (G.isWall(pos.x, pos.y)) continue;
        if (j === start) {
          if (preso) {
            const rota = [start];
            for (let c = i, n = 8 + Math.random() * 16; rota.length < n; c = next[c]) { rota.push(c); if (c === goal) break; }
            bot.rota = rota; bot.trilha = [];
          }
          return center(i);
        }
        next[j] = i;
        queue.push(j);
      }
    }
    return center(start);
  }

  const FLAME = G.GUNS.findIndex(g => g.flame), LAUNCHER = G.GUNS.findIndex(g => g.explode);
  const SAW = G.BLADES.findIndex(b => b.name === 'MOTOSSERRA');
  const range = g => g.speed * g.life;
  // caixa que vale a caminhada (a bexiga não machuca); lâmina "parece" mais perto: a Faísca prefere
  const crateCost = (bot, item) => {
    if (item.fall || item.used || (item.gun >= 0 && G.GUNS[item.gun].splash)) return Infinity;
    const d = Math.hypot(item.x - bot.x, item.y - bot.y);
    return d > 260 ? Infinity : item.gun < 0 ? d * 0.6 : d;
  };
  // primeiro passo que realmente sai do lugar (testa numa cópia, sem mexer na Faísca)
  function firstThatMoves(bot, options) {
    for (const bits of options) {
      const probe = { ...bot };
      G.step(probe, bits, G.STEP);
      if (Math.hypot(probe.x - bot.x, probe.y - bot.y) > 0.3) return bits;
    }
    return options[0];
  }

  // world (opcional): { items: caixas no chão, hat: chapéu {x, y, holder} }
  return function train(bot, target, dt, world = {}) {
    bot.bits = 0;
    if (!bot.alive || !target.alive) { bot.reaction = 0; return; }
    const dx = target.x - bot.x, dy = target.y - bot.y, distance = Math.hypot(dx, dy);
    let visible = distance < 215;
    for (let d = 2; visible && d < distance; d += 2)
      visible = !G.isWall(bot.x + dx * d / distance, bot.y + dy * d / distance);
    bot.a = Math.atan2(dy, dx);
    bot.reaction = visible ? (bot.reaction || 0) + dt : 0;
    if (visible) bot.rota = null;         // achou o alvo: larga o caminho decorado
    bot.shotWait = Math.max(0, (bot.shotWait || 0) - dt);
    const canHit = !bot.calm && target.spawnProt <= 0 && !target.idle;   // calm: tutorial aberto, não ataca
    // lança-granadas de perto explode na própria cara: troca para a pistola e volta quando abrir distância
    if (bot.special === LAUNCHER && visible) {
      if (bot.gun === LAUNCHER && distance < G.BLAST + 12) bot.gun = 0;
      else if (!bot.gun && distance > G.BLAST + 35) bot.gun = LAUNCHER;
    }
    const gun = bot.gun || 0, def = G.GUNS[gun], blade = bot.blade || 0, reach = G.BLADES[blade].reach;
    let shoot = bot.reaction > 0.45 && !bot.shotWait && !bot.reload;
    if (gun === LAUNCHER) shoot = shoot && distance > G.BLAST + 10 && distance < range(def) + 20;
    else if (gun === FLAME) shoot = shoot && distance < range(def) + 5;
    if (canHit && shoot) {
      bot.bits = B.FIRE;
      bot.shotWait = gun === FLAME ? 0.05 : 0.48;
    }
    // ao alcance da lâmina (faca, ou a que pegou na caixa): golpeia
    if (!bot.calm && visible && distance < reach && target.spawnProt <= 0 && !target.idle) bot.bits |= B.KNIFE;

    // perigo de perto: lança-chamas ou motosserra na mão do outro -> recua atirando
    const danger = target.gun === FLAME ? range(G.GUNS[FLAME]) + 28 : target.blade === SAW ? G.BLADES[SAW].reach + 32 : 0;
    const kite = !bot.calm && visible && danger && distance < danger;
    // distância que ela gosta de manter, conforme o que tem na mão
    let keep = blade ? reach * 0.8 : gun === FLAME ? range(def) * 0.6 : gun === LAUNCHER ? 130 : 125;
    let goal = target;
    const hat = world.hat;
    if (hat && hat.holder === target.id) keep = Math.min(keep, 70);       // quem está de chapéu apanha mais
    // sem arma especial: vai à melhor caixa por perto
    let crate = null;
    if (!bot.special && !blade && world.items) {
      let best = Infinity;
      for (const item of world.items) { const c = crateCost(bot, item); if (c < best) { best = c; crate = item; } }
    }
    if (crate && (!visible || distance > 90 || bot.calm)) goal = crate;
    else if (hat && !hat.holder && (!visible || distance > 90 || bot.calm)) goal = hat;   // chapéu no chão
    const key = goal === target ? 't' : `${Math.round(goal.x)},${Math.round(goal.y)}`;
    if (bot.goalKey !== key) { bot.goalKey = key; bot.dest = bot.rota = null; }

    bot.acc = (bot.acc || 0) + dt;
    while (bot.acc >= G.STEP) {
      bot.acc -= G.STEP;
      if (kite) {
        bot.dest = null;
        // para longe na diagonal; se a parede travar, só um eixo; encurralada, de lado
        const ax = dx > 0 ? B.L : B.R, ay = dy > 0 ? B.U : B.D, wide = Math.abs(dx) > Math.abs(dy);
        const [main, other] = wide ? [ax, ay] : [ay, ax];
        const side = wide ? (dy > 0 ? B.D : B.U) : (dx > 0 ? B.R : B.L);
        const flip = side === B.U ? B.D : side === B.D ? B.U : side === B.L ? B.R : B.L;
        bot.bits |= firstThatMoves(bot, [ax | ay, main, other, side, flip]);
      } else if (goal !== target || !visible || distance > keep) {
        if (!bot.dest || G.isWall(bot.dest.x, bot.dest.y) || Math.hypot(bot.dest.x - bot.x, bot.dest.y - bot.y) < 2)
          bot.dest = waypoint(bot, goal);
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
