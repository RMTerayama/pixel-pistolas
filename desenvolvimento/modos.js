// Regras dos modos de jogo. A partida (partida.js) chama estes ganchos em vez de
// ter fixas as regras de "todos contra todos". Os dados dos modos ficam em shared.js.
function forGame(G) {
  const PREP = 3, ROUND = 90, POST = 3.5;            // eliminação: preparação, rodada e intervalo (s)
  const FINAL = G.LADDER.length;                     // corrida: nível da faca

  // Valida o que veio do navegador: modo conhecido, só modificadores permitidos nele
  // e mapa inicial existente (salas antigas ou retomadas sem mapa começam no primeiro mapa).
  function normalize(game) {
    const mode = G.modeOf(game && game.mode).id;
    const allowed = G.modsFor(mode);
    const mods = Array.isArray(game && game.mods) ? [...new Set(game.mods)].filter(m => allowed.includes(m)) : [];
    const map = Number.isInteger(game && game.map) && game.map >= 0 && game.map < G.MAPS.length ? game.map : 0;
    const config = { mode, mods, map };
    const def = G.modeOf(mode);
    if (def.time && [180,300,420,600].includes(game?.time)) config.time=game.time;
    if (!['corrida','zombie'].includes(mode) && [0.5,2].includes(game?.goal)) config.goal=game.goal;
    if (mode !== 'corrida' && !mods.includes('faca') && Number.isInteger(game?.gun) && game.gun>0 && game.gun<G.GUNS.length)
      config.gun=game.gun;
    if ([2,4,6,8,12,16].includes(game?.capacity)) config.capacity=game.capacity;
    if (G.BOT_TOTALS.includes(game?.bots)) {
      config.bots=game.bots;
      config.level=G.BOT_LEVELS.some(l => l.id === game.level) ? game.level : 'normal';
    }
    return config;
  }

  // ctx = { players: Map, emit(evento), spawn(jogador), clear() }
  // practice = treino com o bot: sempre "todos contra todos", mas mantém os modificadores.
  function createRules(game, ctx, practice = false) {
    game = normalize(game);
    const def = { ...(practice ? G.MODES[0] : G.modeOf(game.mode)) };
    if (!practice) {
      def.time=game.time || def.time;
      def.limit=Math.ceil(def.limit*(game.goal || 1));
    }
    const id = def.id, teams = def.teams;
    const mods = new Set(game.mods);
    const knifeOnly = mods.has('faca');
    const corrida = id === 'corrida', rounds = id === 'eliminacao', flagMode = id === 'bandeira';
    const score = [0, 0];                            // placar dos times (abates, pontos, rodadas ou capturas)
    let flags = [], round = null, champion = null, done = false;

    const all = () => [...ctx.players.values()];
    const count = t => all().filter(p => p.team === t).length;
    const colorOf = p => (teams && (p.team === 0 || p.team === 1) ? G.TEAMS[p.team].color : p.color);
    const frozen = () => rounds && round && round.phase !== 'live';
    const friendly = (a, b) => id === 'zombie' ? !!(a?.id > 0 && b?.id > 0 && a !== b) : teams && !!a && !!b && a !== b && a.team === b.team;

    // ---------- times ----------
    function assign(p, wanted) {
      p.team = undefined;
      const c = [count(0), count(1)];
      p.team = (wanted === 0 || wanted === 1) && c[wanted] <= c[1 - wanted] ? wanted
        : c[0] !== c[1] ? (c[0] < c[1] ? 0 : 1)
        : score[0] !== score[1] ? (score[0] < score[1] ? 0 : 1)
        : Math.random() < 0.5 ? 0 : 1;
    }
    function switchTeam(p) {
      dropFlag(p);
      p.team = 1 - p.team;
      ctx.emit({ t: 'msg', text: `${p.name} foi para o time ${G.TEAMS[p.team].name}` });
    }
    // Nenhum time fica com 2 ou mais jogadores a mais; quem entrou por último troca.
    function balance() {
      for (const p of all()) if (p.team !== 0 && p.team !== 1) assign(p);
      for (;;) {
        const big = count(0) > count(1) ? 0 : 1;
        if (count(big) - count(1 - big) < 2) return;
        switchTeam(all().filter(p => p.team === big).sort((a, b) => b.id - a.id)[0]);
      }
    }

    // ---------- bandeira ----------
    function home(f) { Object.assign(f, { x: f.hx, y: f.hy, carrier: 0, home: true, back: 0 }); return f; }
    function dropFlag(p) {
      if (!p) return;
      p.hv = 0;
      const f = flags.find(f => f.carrier === p.id);
      if (!f) return;
      Object.assign(f, { carrier: 0, home: false, back: G.FLAG.back, x: p.x, y: p.y });
      ctx.emit({ t: 'flag', act: 'drop', team: f.team, name: p.name, x: Math.round(f.x), y: Math.round(f.y) });
    }
    function updateFlags(dt) {
      for (const f of flags) {
        if (f.carrier) {
          const c = ctx.players.get(f.carrier);
          if (!c || !c.alive) { dropFlag(c || { id: f.carrier, name: '?', x: f.x, y: f.y }); continue; }
          f.x = c.x; f.y = c.y;
          const own = flags[c.team];
          if (own.home && Math.hypot(c.x - own.hx, c.y - own.hy) <= G.FLAG.capture) {
            score[c.team]++; c.score++; c.hv = 0; home(f);
            ctx.emit({ t: 'flag', act: 'capture', team: f.team, by: c.team, name: c.name, x: Math.round(c.x), y: Math.round(c.y) });
          }
          continue;
        }
        if (!f.home && (f.back -= dt) <= 0) {
          home(f);
          ctx.emit({ t: 'flag', act: 'return', team: f.team, x: f.hx, y: f.hy });
          continue;
        }
        for (const p of all()) {
          if (!p.alive || p.idle || Math.hypot(p.x - f.x, p.y - f.y) > G.FLAG.take) continue;
          if (p.team !== f.team) {
            if (flags.some(o => o.carrier === p.id)) continue;
            Object.assign(f, { carrier: p.id, home: false, back: 0 });
            p.hv = 1; p.spawnProt = 0;
            ctx.emit({ t: 'flag', act: 'take', team: f.team, name: p.name, x: Math.round(f.x), y: Math.round(f.y) });
            break;
          }
          if (!f.home) {                             // aliado encostou: a bandeira volta para a base
            const x = Math.round(f.x), y = Math.round(f.y);
            home(f); p.score++;
            ctx.emit({ t: 'flag', act: 'return', team: f.team, name: p.name, x, y });
            break;
          }
        }
      }
    }

    // ---------- eliminação ----------
    function updateRound(dt) {
      if (!round || done) return;
      round.t -= dt;
      if (round.phase === 'prep') {
        if (round.t > 0) return;
        round.phase = 'live'; round.t = ROUND;
        ctx.emit({ t: 'round', act: 'go', n: round.n });
        return;
      }
      if (round.phase === 'live') {
        const alive = [0, 1].map(t => all().filter(p => p.team === t && p.alive));
        const timeUp = round.t <= 0;
        if (alive[0].length && alive[1].length && !timeUp) return;
        let win = -1;
        if (alive[0].length && !alive[1].length) win = 0;
        else if (alive[1].length && !alive[0].length) win = 1;
        else if (alive[0].length) {                  // tempo esgotado: vence quem tem mais vida somada
          const hp = alive.map(list => list.reduce((s, p) => s + p.hp + p.shield, 0));
          win = hp[0] === hp[1] ? -1 : hp[0] > hp[1] ? 0 : 1;
        }
        if (win >= 0) score[win]++;
        round.phase = 'post'; round.t = POST; round.last = win;
        ctx.emit({ t: 'round', act: 'end', n: round.n, team: win, timeUp });
        return;
      }
      if (round.t > 0) return;
      if (score.some(s => s >= def.limit)) { done = true; return; }
      round.n++; round.phase = 'prep'; round.t = PREP;
      balance();
      ctx.clear();
      for (const p of all()) ctx.spawn(p);
      ctx.emit({ t: 'round', act: 'prep', n: round.n });
    }

    // ---------- corrida ----------
    function equip(p) {
      if (!corrida) return;
      const gun = G.LADDER[Math.min(p.level, FINAL)] || 0;
      p.gun = p.special = gun;
      p.rounds = gun ? G.GUNS[gun].ammo : 0;
      p.ammo = G.MAG_SIZE; p.reload = 0;
    }

    const rules = {
      def, id, teams, practice, mods: [...mods],
      flags: () => flags,                            // bandeira: os bots leem daqui
      hp: mods.has('vidabaixa') ? 50 : G.MAX_HP,
      lethal: mods.has('umtiro'),
      supplies: !knifeOnly && !mods.has('semcaixas') && !corrida,
      infinite: corrida,
      strictSides: rounds || flagMode,
      zonePoints: !!def.zone,
      zoneTime: def.zone ? 25 : 20,
      zoneGap: def.zone ? 3 : 10,
      colorOf, friendly,

      start() {
        score[0] = score[1] = 0; champion = null; done = false;
        for (const p of all()) { p.score = 0; p.level = 0; p.hv = 0; if (!teams) p.team = undefined; }
        if (teams) balance();
        flags = flagMode ? G.BASES.map(([tx, ty], team) =>
          home({ team, hx: tx * G.TILE + 8, hy: ty * G.TILE + 8 })) : [];
        round = rounds ? { n: 1, phase: 'prep', t: PREP, last: -1 } : null;
      },
      // antes de nascer pela primeira vez (ghost = placar guardado de quem reconectou)
      join(p, ghost) {
        p.score = ghost?.score || 0; p.level = ghost?.level || 0; p.hv = 0;
        if (teams) assign(p, ghost?.team);
        else p.team = undefined;
      },
      // depois de entrar: na eliminação, quem chega no meio da rodada espera a próxima
      joined(p) {
        if (rounds && round && round.phase !== 'prep') { p.alive = false; p.respawn = 0; }
      },
      leave(p) { dropFlag(p); },
      beforeSpawn(p) {
        if (teams && !rounds && count(p.team) - count(1 - p.team) >= 2) switchTeam(p);
      },
      spawned(p) {
        equip(p);
        if (round && round.phase === 'prep') p.spawnProt = Math.max(p.spawnProt, round.t);
      },
      canRespawn: () => !rounds && id !== 'zombie',
      canFire: p => !knifeOnly && !(corrida && p.level >= FINAL) && !frozen(),
      canMelee: () => !frozen(),
      canThrow: () => !knifeOnly && !frozen(),
      canSwap: () => !corrida,
      knifeHand: p => knifeOnly || (corrida && p.level >= FINAL),

      // chamado depois que a vítima morre (killer pode ser ela mesma ou ninguém)
      onKill(k, v, how) {
        dropFlag(v);
        if (!k || k === v) return;
        if (id === 'times') score[k.team]++;
        if (!corrida) return;
        if (k.level >= FINAL) { if (how.knife) champion = k; return; }
        if (how.blast) return;                       // granada não conta na corrida
        k.level++;
        equip(k);
        if (k.level >= FINAL) ctx.emit({ t: 'msg', text: `${k.name} chegou à FACA!` });
        else ctx.emit({ t: 'equip', id: k.id, x: Math.round(k.x), y: Math.round(k.y), gun: k.gun });
        if (how.knife && v.level > 0) {
          v.level--;
          ctx.emit({ t: 'msg', text: `${v.name} perdeu uma arma na facada` });
        }
      },
      // domínio: quem segura a zona sozinho (ou só o time dele) pontua
      hold(holder, inside, dt) {
        if (teams) { score[holder.team] += dt; for (const p of inside) p.score += dt; }
        else holder.score += dt;
      },
      update(dt) {
        if (flagMode) updateFlags(dt);
        if (rounds) updateRound(dt);
      },
      finished() {
        if (done || champion) return 'limit';
        if (id === 'ffa') return all().some(p => p.kills + (p.bonus || 0) >= def.limit) ? 'limit' : null;
        if (id === 'dominio') return all().some(p => p.score >= def.limit) ? 'limit' : null;
        if (teams && !rounds) return score.some(s => s >= def.limit) ? 'limit' : null;
        return null;
      },
      rank(a, b) {
        const kills = b.kills + (b.bonus || 0) - a.kills - (a.bonus || 0) || a.deaths - b.deaths ||
          (b.hits / Math.max(1, b.shots)) - (a.hits / Math.max(1, a.shots));
        if (corrida) return (b === champion) - (a === champion) || b.level - a.level || kills;
        if (def.zone || flagMode) return b.score - a.score || kills;
        return kills;
      },
      // pontuação individual mostrada no placar (abates nos modos que contam abates)
      score(p) {
        if (corrida) return Math.min(p.level + 1, FINAL + 1);
        if (def.zone || flagMode) return Math.floor(p.score + 1e-6);
        if (id === 'ffa' && mods.has('chapeu')) return p.kills + (p.bonus || 0);
        return undefined;
      },
      // pontos extras (chapéu): no "todos contra todos" somam aos abates; nos times, ao placar do time
      bonus(p, n) {
        p.bonus = (p.bonus || 0) + n;
        if (teams && (p.team === 0 || p.team === 1)) score[p.team] += n;
        if (def.zone) p.score += n;
      },
      winner(ranked) {
        if (teams) {
          const t = score[0] === score[1] ? -1 : score[0] > score[1] ? 0 : 1;
          return t < 0 ? { n: 'EMPATE', c: '#e8e3d3' } : { n: 'TIME ' + G.TEAMS[t].name, c: G.TEAMS[t].color, team: t };
        }
        const w = champion || ranked[0];
        return w ? { n: w.name, c: w.color } : null;
      },
      why(reason) {
        if (reason === 'time') return 'tempo esgotado';
        if (corrida) return 'abate final com a faca';
        if (rounds) return `venceu ${def.limit} rodadas`;
        if (teams) return `time chegou a ${def.limit} ${def.unit}`;
        return `chegou a ${def.limit} ${def.unit}`;
      },
      teamScores: () => (teams ? score.map(s => Math.floor(s + 1e-6)) : undefined),
      // dados extras do modo enviados a todos os clientes
      state() {
        return {
          id, mods: rules.mods, hp: rules.hp, pr: practice ? 1 : undefined,
          ts: rules.teamScores(),
          fl: flagMode ? flags.map(f => [Math.round(f.x), Math.round(f.y), f.carrier, f.home ? 1 : 0, Math.ceil(f.back)]) : undefined,
          rd: round ? [round.n, ['prep', 'live', 'post'].indexOf(round.phase), Math.ceil(Math.max(0, round.t)), round.last] : undefined,
        };
      },
    };
    return rules;
  }

  return { createRules, normalize };
}
module.exports = forGame(require('./public/shared'));
module.exports.forGame = forGame;
