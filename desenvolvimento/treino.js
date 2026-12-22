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

  const clear = (x, y, t) => {
    const d = Math.hypot(t.x - x, t.y - y);
    for (let i = 2; i < d; i += 3) if (G.isWall(x + (t.x - x) * i / d, y + (t.y - y) * i / d)) return false;
    return true;
  };
  // alvo à vista: anda reto até ele. Pelas casas do mapa, dois bots no mesmo corredor ficavam trocando de linha
  // para se alinhar um com o outro. Devolve 0 se nenhum passo aproxima (quina no caminho): aí vale a busca.
  function straight(bot, t) {
    const dx = t.x - bot.x, dy = t.y - bot.y, d = Math.hypot(dx, dy);
    const h = Math.abs(dx) > 2 ? (dx > 0 ? B.R : B.L) : 0, v = Math.abs(dy) > 2 ? (dy > 0 ? B.D : B.U) : 0;
    for (const bits of Math.abs(dx) > Math.abs(dy) ? [h | v, h, v] : [h | v, v, h]) {
      if (!bits) continue;
      const probe = { ...bot };
      G.step(probe, bits, G.STEP);
      if (d - Math.hypot(t.x - probe.x, t.y - probe.y) > 0.4) return bits;
    }
    return 0;
  }
  // passo de lado dos bots das salas: troca de lado de vez em quando, sem perder o alvo de vista nem bater na parede
  function sidestep(bot, target, wide) {
    const sides = wide ? [[B.U, 0, -1], [B.D, 0, 1]] : [[B.L, -1, 0], [B.R, 1, 0]];
    if (Math.floor(bot.reaction * 1.4) % 2) sides.reverse();
    const ok = sides.find(([, x, y]) => !G.boxHitsWall(bot.x + x * 6, bot.y + y * 6, G.RADIUS) && clear(bot.x + x * 8, bot.y + y * 8, target));
    return ok ? ok[0] : 0;
  }
  // mira dos bots das salas: erra um pouco (sorteia o desvio a cada 0,35 s) e olha para onde anda quando não vê ninguém
  function aim(bot, level, visible, dt) {
    if ((bot.missT = (bot.missT || 0) - dt) <= 0) { bot.missT = 0.35; bot.miss = (Math.random() * 2 - 1) * level.erro; }
    if (visible) bot.a += bot.miss;
    else if (bot.dest) bot.a = Math.atan2(bot.dest.y - bot.y, bot.dest.x - bot.x);
  }

  // world (opcional): { items: caixas no chão, hat: chapéu {x, y, holder} }. Só para os bots das salas (bots.js):
  //   level: nível (C.BOT_LEVELS); goal: {x, y, near, first} lugar aonde ir (first: mesmo com inimigo à vista);
  //   melee: só lâmina vale; danger: distância de que foge do alvo (zumbis)
  return function train(bot, target, dt, world = {}) {
    bot.bits = 0;
    if (!bot.alive || !target.alive) { bot.reaction = 0; return; }
    const dx = target.x - bot.x, dy = target.y - bot.y, distance = Math.hypot(dx, dy);
    let visible = distance < 215;
    for (let d = 2; visible && d < distance; d += 2)
      visible = !G.isWall(bot.x + dx * d / distance, bot.y + dy * d / distance);
    bot.a = Math.atan2(dy, dx);
    const level = world.level, place = world.goal;
    if (level) aim(bot, level, visible, dt);
    // bot de sala não esquece o alvo num piscar (na quina de uma parede ele some e aparece a cada passo)
    bot.reaction = visible ? (bot.reaction || 0) + dt : world.level ? Math.max(0, (bot.reaction || 0) - 2 * dt) : 0;
    if (visible) bot.rota = null;         // achou o alvo: larga o caminho decorado
    bot.shotWait = Math.max(0, (bot.shotWait || 0) - dt);
    const canHit = !bot.calm && target.spawnProt <= 0 && !target.idle;   // calm: tutorial aberto, não ataca
    // lança-granadas de perto explode na própria cara: troca para a pistola e volta quando abrir distância
    if (bot.special === LAUNCHER && visible) {
      if (bot.gun === LAUNCHER && distance < G.BLAST + 12) bot.gun = 0;
      else if (!bot.gun && distance > G.BLAST + 35) bot.gun = LAUNCHER;
    }
    const gun = bot.gun || 0, def = G.GUNS[gun], blade = bot.blade || 0, reach = G.BLADES[blade].reach;
    let shoot = visible && bot.reaction > (level ? level.reacao : 0.45) && !bot.shotWait && !bot.reload && !world.melee;
    if (gun === LAUNCHER) shoot = shoot && distance > G.BLAST + 10 && distance < range(def) + 20;
    else if (gun === FLAME) shoot = shoot && distance < range(def) + 5;
    if (canHit && shoot) {
      bot.bits = B.FIRE;
      bot.shotWait = level ? def.delay * level.ritmo : gun === FLAME ? 0.05 : 0.48;
    }
    // ao alcance da lâmina (faca, ou a que pegou na caixa): golpeia
    if (!bot.calm && visible && distance < reach && target.spawnProt <= 0 && !target.idle) bot.bits |= B.KNIFE;

    // perigo de perto: lança-chamas ou motosserra na mão do outro -> recua atirando
    const danger = target.gun === FLAME ? range(G.GUNS[FLAME]) + 28 : target.blade === SAW ? G.BLADES[SAW].reach + 32 : blade ? 0 : world.danger || 0;
    const kite = !bot.calm && visible && danger && distance < danger && !world.melee;
    // distância que ela gosta de manter, conforme o que tem na mão
    let keep = blade || world.melee ? reach * 0.8 : gun === FLAME ? range(def) * 0.6 : gun === LAUNCHER ? 130 : 125;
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
    else if (place && (place.first || !visible)) goal = place;
    const there = goal === place && place && Math.hypot(place.x - bot.x, place.y - bot.y) <= place.near;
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
      } else if (there ? false : goal !== target || !visible || distance > keep || (level && bot.reaction < level.reacao)) {
        const direct = level && visible && goal === target ? straight(bot, target) : 0;
        if (direct) { bot.dest = null; bot.bits |= direct; G.step(bot, bot.bits, G.STEP); bot.bits &= B.FIRE | B.KNIFE; continue; }
        if (!bot.dest || G.isWall(bot.dest.x, bot.dest.y) || Math.hypot(bot.dest.x - bot.x, bot.dest.y - bot.y) < 2)
          bot.dest = waypoint(bot, goal);
        const x = bot.dest.x - bot.x, y = bot.dest.y - bot.y;
        // Alinha primeiro o eixo perpendicular ao corredor.
        if (Math.abs(x) > 1 && (Math.abs(y) <= 1 || Math.abs(x) < Math.abs(y)))
          bot.bits |= x > 0 ? B.R : B.L;
        else bot.bits |= y > 0 ? B.D : B.U;
      } else if (bot.reaction > 0.45 && !there && level) {
        bot.dest = null;
        bot.bits |= sidestep(bot, target, Math.abs(dx) > Math.abs(dy));
      } else if (bot.reaction > 0.45 && !there) {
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
