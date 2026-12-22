// Uma instância por sala. As dependências compartilham apenas o mapa desta partida.
// opts.stats: estatísticas por nome (estatisticas.js); sem ele (testes) nada é gravado
module.exports = function createMatch(wsSend, game, opts = {}) {
  const stats = opts.stats || null;
  const G = require('./public/shared').createGame();
  const { createRules, normalize } = require('./modos').forGame(G);
  game = normalize(game);
  G.loadMap(game.map);                 // mapa inicial escolhido na criação da sala
  const train = require('./treino').forGame(G);
  const { Supplies, fire, advance } = require('./arsenal').forGame(G);
  let supplies = new Supplies();
  const Walls = require('./paredes').forGame(G);
  const walls = new Walls();
  const { TILE, MAP, B, COLORS } = G;
  const { pickSpawn, bearing } = require('./combate').forGame(G);

  const players = new Map();   // id -> player
  // visual fixo da Faísca (eixos de OPTIONS em skins.js): moicano ruivo, moletom, cicatriz, tênis colorido e jetpack
  const FAISCA = [2, 2, 4, 0, 4, 1, 4, 0, 5, 4];
  const ghosts = new Map();    // token da aba -> placar de quem caiu (para reconectar sem perder pontos)
  let bullets = [];
  let grenades = [];
  let puddles = [];                     // poças da bexiga: {x, y, r, life}
  let bot = null;
  // regras do modo (modos.js); no treino com o bot vale sempre "todos contra todos"
  const ctx = {
    players, emit: e => events.push(e), spawn: p => spawn(p),
    clear: () => { bullets = []; grenades = []; },
  };
  // surpresa da votação (só nesta partida): o jogo "efetivo" soma os modificadores dela aos da sala
  let surprise = null;                 // índice em G.SURPRESAS ou null
  const sur = () => (surprise === null ? null : G.SURPRESAS[surprise]);
  const effective = () => sur() ? { ...game, mods: [...new Set([...game.mods, ...(sur().mods || [])])] } : game;
  const makeRules = () => createRules(effective(), ctx, !!bot);
  let rules = makeRules();
  rules.start();
  let zoneIndex = 0;
  function newZone(delay) {
    const [tx, ty] = G.ZONES[zoneIndex++ % G.ZONES.length];      // zonas do mapa atual
    return { x: tx * TILE + 8, y: ty * TILE + 8, delay, time: rules.zoneTime, progress: 0, owner: 0, holder: 0 };
  }
  let zone = newZone(0);

  function updateZone(dt) {
    zone.holder = 0;
    if (zone.delay > 0) { zone.delay = Math.max(0, zone.delay - dt); return; }
    zone.time -= dt;
    if (zone.time <= 0) { zone = newZone(rules.zonePoints ? rules.zoneGap : 0); return; }
    const inside = [...players.values()].filter(p => p.alive && !p.idle && Math.hypot(p.x - zone.x, p.y - zone.y) <= G.ZONE_RADIUS);
    if (rules.zonePoints) {             // domínio: a zona dá pontos em vez de escudo
      const holder = rules.teams ? (inside.length && inside.every(p => p.team === inside[0].team) ? inside[0] : null)
        : (inside.length === 1 ? inside[0] : null);
      if (holder) { zone.holder = rules.colorOf(holder); rules.hold(holder, inside, dt); }
      return;
    }
    const owner = inside.length === 1 ? inside[0] : null;
    if (zone.owner !== owner?.id) zone.progress = 0;
    zone.owner = owner?.id || 0;
    if (!owner || owner.shield === G.SHIELD) return;
    zone.progress += dt;
    if (zone.progress < G.CAPTURE) return;
    owner.shield = G.SHIELD;
    owner.shieldsGot = (owner.shieldsGot || 0) + 1;
    events.push({ t: 'shield', id: owner.id, x: owner.x, y: owner.y });
    zone = newZone(10);
  }
  // curas e raio central do mapa atual (o último da lista é o raio)
  let pickups = [];
  function buildPickups() {
    pickups = G.PICKUPS.map(([x, y], i) => ({ x: x * TILE + 8, y: y * TILE + 8, boost: i === G.PICKUPS.length - 1, cd: 0 }));
  }
  buildPickups();

  // ---------- partida: 15 abates ou 5 minutos -> resultado + votação de mapa -> nova partida ----------
  const RESULTS_TIME = 15;
  const match = { phase: 'play', time: rules.def.time, next: 0, results: null, choices: [], votes: new Map() };
  const realPlayers = () => [...players.values()].filter(p => p.sock);
  function resetStats(p) {
    p.kills = p.deaths = p.shots = p.hits = p.streak = p.best = p.gkills = p.kkills = p.shieldsGot = p.bonus = p.hatTime = 0;
    p.practiceKills = p.practiceDeaths = 0; p.nemeses = new Set(); p.revenges = 0;
    p.armas = {};                        // abates por arma nesta partida (estatísticas)
    p.stabs = p.throws = 0;              // para a conquista PACIFISTA
  }
  // Prêmios do vexame: um por categoria; empate premia todos (até 3 nomes); estatística zerada não premia.
  const AWARDS = [
    { t: 'PENEIRA DE CHUMBO', v: p => p.deaths, ok: v => v > 0, d: v => `${v} ${v === 1 ? 'morte' : 'mortes'}` },
    { t: 'MÃO DE ALFACE', v: p => -accuracy(p), ok: (v, p) => (p.shots || 0) >= 10, d: v => `${-v}% de acerto` },
    { t: 'TATU DO ESCUDO', v: p => p.shieldsGot || 0, ok: v => v > 0, d: v => `${v} ${v === 1 ? 'escudo' : 'escudos'}` },
    { t: 'COVEIRO', v: p => p.gkills || 0, ok: v => v > 0, d: v => `${v} ${v === 1 ? 'abate' : 'abates'} de granada` },
    { t: 'FACA DE PAU', v: p => p.kkills || 0, ok: v => v > 0, d: v => `${v} ${v === 1 ? 'facada certeira' : 'facadas certeiras'}` },
    { t: 'REI DO CHAPÉU', v: p => Math.floor(p.hatTime || 0), ok: v => v > 0, d: v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')} com o chapéu` },
  ];
  const accuracy = p => Math.round(100 * (p.hits || 0) / Math.max(1, p.shots || 0));
  function awardsOf(list) {
    return AWARDS.map(a => {
      const ok = list.filter(p => a.ok(a.v(p), p));
      if (!ok.length) return null;
      const best = Math.max(...ok.map(a.v)), won = ok.filter(p => a.v(p) === best);
      return { t: a.t, d: a.d(best), n: won.slice(0, 3).map(p => p.name).join(', ') + (won.length > 3 ? ` +${won.length - 3}` : ''), c: won[0].color, who: won };
    }).filter(Boolean);
  }
  // horda: cada onda começa com uma caixa garantida perto da equipe
  const horde = game.mode === 'zombie' ? require('./horda')(G, players, spawn, damage, e => events.push(e), { onWave: () => {
    if (!rules.supplies) return;
    const live = [...players.values()].filter(p => p.alive);
    const near = live.length ? { x: live.reduce((s, p) => s + p.x, 0) / live.length, y: live.reduce((s, p) => s + p.y, 0) / live.length } : null;
    supplies.deliver(events, zone, near, true);
  } }) : null;
  function targets() { return horde ? [...players.values(), ...horde.mobs.values()] : players.values(); }
  const fogo = require('./fogo')({ G, damage, emit: e => events.push(e) });   // queimadura do lança-chamas
  // eventos do caos (modificador da sala)
  const caos = require('./caos').forGame(G)({
    emit: e => events.push(e), addGrenade: g => grenades.push(g),
    alive: () => [...players.values()].filter(p => p.alive && !p.idle),
    rate: () => sur()?.caos || 1,
  });
  const caosOn = () => rules.mods.includes('caos');
  // chapéu roubável (modificador da sala)
  function openSpot(minDist = 70) {
    for (let i = 0; i < 80; i++) {
      const x = G.TILE * (1.5 + Math.floor(Math.random() * (G.MAP_W - 3))), y = G.TILE * (1.5 + Math.floor(Math.random() * (G.MAP_H - 3)));
      if (G.boxHitsWall(x, y, 7)) continue;
      if (i < 60 && [...players.values()].some(p => p.alive && Math.hypot(p.x - x, p.y - y) < minDist)) continue;
      return { x, y };
    }
    return null;
  }
  const chapeu = require('./chapeu').forGame(G)({
    emit: e => { events.push(e); if (e.act === 'steal') unlock(players.get(e.id), 'chapeleiro'); }, players, openSpot, bonus: (p, n) => rules.bonus(p, n),
  });
  const chapeuOn = () => !horde && rules.mods.includes('chapeu');
  function endMatch(reason) {
    const ranked = realPlayers().sort(rules.rank);
    const win = !horde ? rules.winner(ranked) : reason === 'victory'
      ? {n:'A EQUIPE',c:'#67f1c7'} : {n:'A HORDA',c:'#ff7587'};
    match.phase = 'results'; match.next = RESULTS_TIME;
    match.choices = voteChoices();
    if (G.surprisesFor(game).length) match.choices.push(-1);    // cartão SURPRESA
    match.votes.clear();
    match.results = { reason, map: G.mapName, mode: rules.def.name, why: horde ? 'Onda ' + horde.state().wave + ' de 10' : rules.why(reason), win, ts: rules.teamScores(),
      unit: rules.def.unit, rows: ranked.map(p => ({
        id: p.id, n: p.name, c: p.color, sk: p.skin || undefined, k: p.kills, d: p.deaths, tm: p.team, sc: rules.score(p),
        acc: accuracy(p), best: p.best || 0, gk: p.gkills || 0 })) };
    const awards = awardsOf(ranked);
    match.results.awards = awards.map(({ who, ...a }) => a);
    // quem entrou e não fez nada até o fim não "jogou" a partida (nem fica de lanterna)
    const played = ranked.filter(p => !p.idle);
    if (stats) record(played, win, awards, reason);
    else endAchievements(played, reason);
    bullets = []; grenades = []; caos.reset(); chapeu.reset();
    events.push({ t: 'matchend', winner: win?.n || '?', wc: win?.c || '#fff', reason });
    console.log(`# fim de partida (${reason}) - vencedor: ${win?.n}`);
  }
  // estatísticas por nome: cada partida que termina (o treino com a Faísca não termina, então não conta)
  function record(ranked, win, awards, reason) {
    const now = Date.now();
    endAchievements(ranked, reason);
    ranked.forEach((p, i) => {
      const d = { partidas: 0, desde: now, ultima: now };
      if (horde) {
        d.horda = { partidas: 1, vitorias: reason === 'victory' ? 1 : 0, zumbis: p.kills || 0, mortes: p.deaths || 0, melhorOnda: horde.state().wave };
      } else {
        const won = win && (rules.teams ? win.team !== undefined && win.team === p.team : win.n === p.name);
        Object.assign(d, { partidas: 1, vitorias: won ? 1 : 0, abates: p.kills || 0, mortes: p.deaths || 0, tiros: p.shots || 0,
          acertos: p.hits || 0, melhorSequencia: p.best || 0, armas: p.armas, modos: { [game.mode]: 1 },
          lanterna: !rules.teams && ranked.length >= 3 && i === ranked.length - 1 ? 1 : 0 });
        for (const a of awards) if (a.who.includes(p)) (d.premios ||= {})[a.t] = 1;
      }
      stats.add(p.name, d);
    });
    stats.flush();
  }
  // ---------- conquistas (G.CONQUISTAS): uma vez por nome, nunca no treino ----------
  const CONQ = new Map(G.CONQUISTAS.map(c => [c.id, c]));
  let firstBlood = false, conqDirty = false;
  function knownAchievements(name) {
    try { return new Set(Object.keys(stats?.get(name)?.conquistas || {})); } catch { return new Set(); }
  }
  function unlock(p, id) {
    if (!p || !p.sock || bot || !CONQ.has(id)) return;
    p.conq ||= knownAchievements(p.name);
    if (p.conq.has(id)) return;
    p.conq.add(id);
    events.push({ t: 'conquista', id: p.id, k: id });
    if (stats) { stats.add(p.name, { conquistas: { [id]: Date.now() } }); conqDirty = true; }
  }
  function endAchievements(ranked, reason) {
    ranked.forEach((p, i) => {
      if ((p.deaths || 0) >= 10) unlock(p, 'queijo');
      if (!p.shots && !p.stabs && !p.throws) unlock(p, 'pacifista');
      if (!horde && !rules.teams && ranked.length >= 3 && i === ranked.length - 1) unlock(p, 'lanterna');
      if (horde && reason === 'victory') unlock(p, 'sobrevivente');
      let total = 0;
      try { total = stats?.get(p.name)?.partidas || 0; } catch {}
      if (!horde && total + 1 >= 10) unlock(p, 'veterano');   // + esta partida (gravada logo depois)
    });
  }
  function killAchievements(k, p, projectile, blast, info) {
    if (k && k !== p && k.id > 0) {
      if (!firstBlood) { firstBlood = true; unlock(k, 'primeiro-sangue'); }
      const gun = !projectile.knife && G.GUNS[projectile.gun || 0]?.name;
      if (gun === 'CHINELO') unlock(k, 'chinelada');
      if (gun === 'LANÇA-CHAMAS') unlock(k, 'churrasco');
      if (info.revenge) unlock(k, 'troco');
      if (info.king) unlock(k, 'regicida');
      if ((k.streak || 0) >= 5) unlock(k, 'imparavel');
    }
    if (p.id > 0) {
      if (k === p && blast) unlock(p, 'tiro-no-pe');
      if (!k && projectile.from === 'O CÉU') unlock(p, 'ceu');
      if (info.slept && k && k !== p) unlock(p, 'soneca');
    }
  }
  // nome da arma de um abate (para "abates por arma")
  function weaponName(projectile, blast) {
    if (projectile.knife) return G.BLADES[projectile.bl || 0].name;
    if (projectile.gun) return G.GUNS[projectile.gun].name;
    return blast ? 'GRANADA' : 'PISTOLA';
  }
  // votação: até VOTE_MAPS mapas (nunca o atual), sorteados com preferência pelos que não saíram há pouco
  const VOTE_MAPS = 6, recent = [];
  function voteChoices() {
    const others = G.MAPS.map((_, i) => i).filter(i => i !== G.mapIndex);
    for (let i = others.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [others[i], others[j]] = [others[j], others[i]]; }
    const age = i => { const k = recent.lastIndexOf(i); return k < 0 ? -1 : k; };   // -1 = não jogado há pouco
    others.sort((a, b) => age(a) - age(b));
    return others.slice(0, VOTE_MAPS).sort((a, b) => a - b);
  }
  function chooseMap() {
    const tally = new Map(match.choices.map(i => [i, 0]));
    for (const [id, v] of match.votes) if (players.has(id) && tally.has(v)) tally.set(v, tally.get(v) + 1);
    const max = Math.max(0, ...tally.values());
    const top = [...tally].filter(([, n]) => n === max).map(([i]) => i);
    return top.length ? top[Math.floor(Math.random() * top.length)] : G.mapIndex;
  }
  function startMatch(mapIndex, surpriseIndex = null) {
    walls.reset();                       // devolve as paredes quebradas ANTES de trocar o mapa
    recent.push(G.mapIndex); if (recent.length > 3) recent.shift();   // os últimos mapas jogados
    G.loadMap(mapIndex);
    surprise = surpriseIndex;
    G.climaBase = sur()?.clima || {};
    G.setClima();
    zoneIndex = 0; buildPickups();
    supplies = new Supplies(); bullets = []; grenades = []; puddles = []; G.setPuddles([]);
    ghosts.clear(); horde?.reset(); caos.reset(); chapeu.reset(); firstBlood = false;
    rules = makeRules();
    rules.start();
    zone = newZone(0);
    match.phase = 'play'; match.time = rules.def.time; match.results = null; match.votes.clear();
    for (const p of players.values()) { resetStats(p); spawn(p); }
    events.push({ t: 'matchstart', map: G.mapName, mode: rules.practice ? undefined : rules.def.name, su: surprise ?? undefined });
    console.log(`# nova partida no mapa ${G.mapName}`);
  }
  function updateMatch(dt) {
    if (match.phase === 'results') {
      match.next -= dt;
      if (match.next <= 0) {
        const pick = chooseMap();
        if (pick === -1) {                 // surpresa: mapa sorteado (outro) e uma regra sorteada
          const maps = G.MAPS.map((_, i) => i).filter(i => i !== G.mapIndex), list = G.surprisesFor(game);
          startMatch(maps[Math.floor(Math.random() * maps.length)] ?? G.mapIndex, list[Math.floor(Math.random() * list.length)]);
        } else startMatch(pick);
      }
      return;
    }
    if (horde) {
      const result = horde.tick(dt);
      if (result) endMatch(result);
      return;
    }
    if (bot) return;                     // treino: sem relógio nem vitória
    if (rules.def.time) match.time = Math.max(0, match.time - dt);
    const reason = rules.finished() || (rules.def.time && match.time <= 0 ? 'time' : null);
    if (reason) endMatch(reason);
  }
  let events = [];
  let nextId = 1, nextBulletId = 1;

  const spawnOpts = () => ({ teams: rules.teams, strict: rules.strictSides, coop: !!horde, zombies: horde?.mobs });
  function spawn(p) {
    rules.beforeSpawn(p);
    const s = pickSpawn(p, players, grenades, spawnOpts());
    p.killerId = null;
    p.x = s.x; p.y = s.y; p.hp = p.maxHp = rules.hp; p.alive = true; p.hv = 0;
    p.grenade = p.boost = p.bits = 0;
    p.dc = p.shield = 0; p.burn = null;
    p.gun = p.special = p.rounds = 0;
    p.blade = p.bladeUses = 0;
    p.dest = null;
    p.ammo = G.MAG_SIZE; p.reload = 0; p.cool = 0; p.knife = 0; p.spawnProt = G.PROTECTION; p.jump = 0; p.jcd = 0; p.vx = p.vy = p.kx = p.ky = 0;
    // Só quem acaba de entrar pode ficar esperando sem participar da partida.
    p.idle = !horde && !!p.sock && !players.has(p.id);
    p.sleepT = 0;
    rules.spawned(p);
    const startGun = sur()?.gun ?? game.gun;
    if (startGun) {
      p.special=p.gun=startGun;
      p.rounds=G.GUNS[p.gun].ammo;
    }
    if (sur()?.blade) { p.blade = sur().blade; p.bladeUses = G.BLADES[p.blade].uses; }
  }

  function addPlayer(name, sock, token) {
    const ghost = token && ghosts.get(token);
    ghosts.delete(token);
    const used = new Set([...players.values()].map(p => p.color));
    const color = (ghost && !used.has(ghost.color) && ghost.color) ||
      COLORS.find(c => !used.has(c)) || G.corDistinta(used);
    const p = {
      id: nextId++, name, color, sock,
      x: 0, y: 0, a: 0, hp: G.MAX_HP, alive: true,
      ammo: G.MAG_SIZE, reload: 0, cool: 0, respawn: 0, spawnProt: 0, jump: 0, jcd: 0,
      bits: 0, ack: 0, budget: 0.1, seen: Date.now(),
    };
    resetStats(p);
    if (ghost) Object.assign(p, ghost.stats);
    rules.join(p, ghost);
    spawn(p);
    players.set(p.id, p);
    rules.joined(p);
    if (ghost && match.votes.has(ghost.id)) {
      match.votes.set(p.id, match.votes.get(ghost.id));
      match.votes.delete(ghost.id);
    }
    if (!horde && ghost && ghost.survivor.alive && match.phase === 'play' && Date.now() - ghost.at < 60000) {
      const { hp, x, y, shield, gun, special, rounds, spawnProt } = ghost.survivor;
      Object.assign(p, { hp, x, y, shield, gun, special, rounds, spawnProt: Math.min(p.spawnProt, spawnProt || 0), idle: false });
      if (G.boxHitsWall(p.x, p.y, G.RADIUS)) { const safe = pickSpawn(p, players, grenades, spawnOpts()); p.x = safe.x; p.y = safe.y; }
    }
    if (horde && ghost) {
      Object.assign(p,ghost.survivor);
      if (G.boxHitsWall(p.x,p.y,G.RADIUS)) {
        const safe = pickSpawn(p,players,grenades,spawnOpts());
        p.x=safe.x; p.y=safe.y;
      }
    }
    if (sock) events.push({ t: 'msg', text: ghost ? `${name} voltou para a sala` : `${name} entrou na sala` });
    return p;
  }

  // Comandos de entrada chegam já fatiados em passos de 1/60 s.
  // O "budget" impede que um cliente ande mais rápido mandando comandos demais.
  function applyCommands(p, cmds) {
    for (const c of cmds) {
      if (!Array.isArray(c)) continue;
      const [seq, bits, a] = c;
      if (!Number.isSafeInteger(seq) || !(seq > p.ack)) continue;   // número de verdade (o "q" do estado é escrito cru)
      p.ack = seq;
      p.bits = typeof bits === 'number' ? bits | 0 : 0;
      if (typeof a === 'number' && Number.isFinite(a)) p.a = Math.atan2(Math.sin(a), Math.cos(a));
      p.cmdAge = 0;
      if (!p.alive) continue;
      if (p.budget < G.STEP * 0.5) continue;     // excesso de comandos: descarta (cliente corrige)
      p.budget -= G.STEP;
      if (p.bits) p.idle = false;
      const x = p.x, y = p.y;
      if (G.step(p, p.bits, G.STEP)) events.push({ t: 'jump', id: p.id });
      if (p.bits & B.TAKE) { if (rules.supplies) supplies.take(p, events); }
      else if ((p.bits & B.SWAP) && rules.canSwap(p)) p.gun = p.gun ? 0 : p.special;
      // arrancada: o step acabou de armar a recarga (empurrão da bexiga também anda mais de 3 px, mas não é dash)
      if (p.dc === G.DASH_CD && Math.hypot(p.x - x, p.y - y) > 3) events.push({ t: 'dash', id: p.id, x, y, endX: p.x, endY: p.y });
      if ((p.bits & B.THROW) && !p.grenade && Number.isFinite(c[3]) && rules.canThrow(p)) {
        const range = Math.max(0, Math.min(G.RANGE, c[3]));
        grenades.push({ owner: p.id, x: p.x, y: p.y, fuse: G.FUSE,
          vx: Math.cos(p.a) * range, vy: Math.sin(p.a) * range });
        p.grenade = G.GRENADE_CD;
        p.spawnProt = 0;
        p.throws = (p.throws || 0) + 1;
        events.push({ t: 'throw', id: p.id, x: p.x, y: p.y });
      }
      if ((p.bits & B.KNIFE) && p.knife <= 0 && rules.canMelee(p)) stab(p);
    }
  }

  // Golpe com a lâmina atual (faca, chicote, motosserra ou espada): acerta quem estiver ao alcance,
  // dentro do arco da mira e sem parede no meio. Colado no alvo (corpos se tocando) acerta mesmo de lado.
  function stab(p) {
    const blade = p.blade || 0, { damage: amount, reach, arc, cd } = G.BLADES[blade];
    p.knife = cd;
    p.spawnProt = 0;
    p.stabs = (p.stabs || 0) + 1;
    let hit = false;
    for (const o of targets()) {
      if (o === p || !o.alive || o.idle || o.jump > 0 || rules.friendly(p, o)) continue;
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
      if (d > reach + G.RADIUS) continue;
      let off = Math.abs(Math.atan2(dy, dx) - p.a) % (2 * Math.PI);
      if (off > Math.PI) off = 2 * Math.PI - off;
      if (d > G.RADIUS * 2 && off > arc) continue;
      let blocked = false;
      const steps = Math.max(6, Math.ceil(d / 4));
      for (let i = 1; i < steps && !blocked; i++) blocked = G.isWall(p.x + dx * i / steps, p.y + dy * i / steps);
      if (blocked) continue;
      if (damage(o, { owner: p.id, x: o.x, y: o.y, vx: dx, vy: dy, knife: true, bl: blade || undefined }, amount)) hit = true;
    }
    events.push({ t: 'slash', id: p.id, x: Math.round(p.x), y: Math.round(p.y), a: r2(p.a), hit, w: blade || undefined });
    // lâmina da caixa gasta 1 uso por golpe; acabou, volta a faca
    if (blade && --p.bladeUses <= 0) {
      p.blade = p.bladeUses = 0;
      events.push({ t: 'broke', id: p.id, x: Math.round(p.x), y: Math.round(p.y), bl: blade });
    }
  }

  function damage(p, projectile, amount, blast = false) {
    if (p.spawnProt > 0 || p.idle || match.phase !== 'play') return false;
    const { owner, knife } = projectile, w = projectile.gun || undefined, bl = projectile.bl;
    const shooter = players.get(owner) || horde?.mobs.get(owner);
    if (rules.friendly(shooter, p)) return false;         // sem fogo amigo
    if (rules.lethal && !blast) amount = p.hp + p.shield;  // modificador "um tiro mata"
    if (shooter && shooter !== p && !knife && !blast && !projectile.burn && !projectile.volley?.hit) {
      shooter.hits++;
      if (projectile.volley) projectile.volley.hit = true;
    }
    const absorbed = Math.min(p.shield, amount);
    p.shield -= absorbed;
    p.hp = Math.max(0, p.hp - amount + absorbed);
    events.push({ t: 'hit', id: p.id, owner, amount, x: blast ? p.x : projectile.x,
      y: blast ? p.y : projectile.y, angle: projectile.burn ? undefined : bearing(projectile, p, blast), blast, knife, sh: absorbed || undefined, w, bl, bn: projectile.burn ? 1 : undefined });
    if (p.hp) return true;
    const king = p.id > 0 && isKing(p), lost = p.streak || 0, slept = p.sleepT >= G.SLEEP;   // antes de mexer no placar (monstros têm id negativo)
    p.alive = false; p.respawn = G.RESPAWN_TIME;
    p.killerId = owner === p.id ? null : owner;
    if (rules.supplies && p.id > 0) supplies.drop(p);
    if (bot) p.practiceDeaths++;
    else if (p.id > 0) p.deaths++;
    const k = shooter;
    p.streak = 0; p.revenges = 0;
    let revenge;
    if (k && k.id > 0 && k !== p) {
      if (bot) k.practiceKills++;
      else k.kills++;
      k.streak = (k.streak || 0) + 1; k.best = Math.max(k.best || 0, k.streak);
      if (blast && !projectile.gun) k.gkills = (k.gkills || 0) + 1;   // COVEIRO: só granada de mão
      if (knife) k.kkills = (k.kkills || 0) + 1;
      if (!bot) { const w = weaponName(projectile, blast); k.armas ||= {}; k.armas[w] = (k.armas[w] || 0) + 1; }
      // vingança: abateu alguém que te abateu e ainda não levou o troco (dupla = segunda na mesma vida)
      if (p.id > 0) {                    // só entre jogadores (monstros da horda não guardam rancor)
        k.nemeses ||= new Set(); p.nemeses ||= new Set();
        if (k.nemeses.delete(p.id)) revenge = k.revenges = (k.revenges || 0) + 1;
        p.nemeses.add(k.id);
      }
      if (k === bot && p.sock) say(bot, ['KKKKK', 'FÁCIL!', 'SENTIU?', 'VOLTA PRO TREINO', 'GG EZ'], true);
    }
    if (p === bot) say(bot, ['VOLTO JÁ', 'FOI SORTE!', 'LAG!', 'AI AI AI', 'ME ESPERA...'], true);
    events.push({ t: 'kill', killer: k?.name || projectile.from || '?', kid: k ? k.id : 0,
      kc: k ? rules.colorOf(k) : '#fff', victim: p.name, vid: p.id, vc: rules.colorOf(p), x: p.x, y: p.y, blast, knife, w, bl,
      revenge, king: king && k && k !== p ? true : undefined, lost: lost >= 3 ? lost : undefined, slept: slept || undefined });
    killAchievements(k, p, projectile, blast, { revenge, king: king && k && k !== p, slept });
    rules.onKill(k, p, { blast, knife: !!knife });
    if (chapeuOn()) chapeu.onKill(p, k);
    return true;
  }

  // líder isolado em abates (a coroa que o cliente desenha usa a mesma regra)
  function isKing(p) {
    const score = q => (bot ? q.practiceKills : q.kills) || 0, mine = score(p);
    return mine > 0 && [...players.values()].every(q => q === p || score(q) < mine);
  }
  // Faísca falante (só existe no treino): balão de texto em cima dele
  function say(who, lines, force = false) {
    if (!who || (!force && who.sayCd > 0)) return;
    who.sayCd = 2.5;
    events.push({ t: 'say', id: who.id, text: lines[Math.floor(Math.random() * lines.length)] });
  }

  function explode(g) {
    events.push({ t: 'blast', x: g.x, y: g.y });
    const thrower = players.get(g.owner);
    for (const p of targets()) {
      const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
      if (!p.alive || d >= G.BLAST || rules.friendly(thrower, p)) continue;
      const steps = Math.ceil(d);
      let blocked = false;
      for (let i = 1; i < steps; i++) {
        if (G.isWall(g.x + dx * i / steps, g.y + dy * i / steps)) { blocked = true; break; }
      }
      if (!blocked) damage(p, g, Math.round((100 - 80 * d / G.BLAST) * (g.power || 1)), true);
    }
    walls.blast(g.x, g.y);
  }

  // bexiga estourou: empurra quem estiver perto (inclusive quem jogou) e deixa uma poça
  function splash(b) {
    const S = G.SPLASH, len = Math.hypot(b.vx, b.vy) || 1, wet = [];
    for (const p of players.values()) {
      if (!p.alive || p.idle) continue;
      const dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(dx, dy);
      if (d >= S.r) continue;
      const f = S.push * (1 - 0.5 * d / S.r);
      const [ux, uy] = d > 1 ? [dx / d, dy / d] : [b.vx / len, b.vy / len];
      p.kx = (p.kx || 0) + ux * f; p.ky = (p.ky || 0) + uy * f;
      wet.push(p.id);
    }
    puddles.push({ x: Math.round(b.x), y: Math.round(b.y), r: S.puddle, life: S.life });
    if (puddles.length > 12) puddles.shift();
    events.push({ t: 'splash', x: Math.round(b.x), y: Math.round(b.y), owner: b.owner, ids: wet.length ? wet : undefined });
    if (wet.filter(id => id !== b.owner).length >= 3) unlock(players.get(b.owner), 'banho');
    return false;
  }

  function moveGrenade(g, dt) {
    // A velocidade cai linearmente até parar sobre a mira em 0,75 s.
    const remaining = Math.max(0, g.fuse - (G.FUSE - 0.75));
    const travel = (remaining ** 2 - Math.max(0, remaining - dt) ** 2) / 0.75 ** 2;
    const steps = Math.ceil(G.RANGE * travel / 2);
    for (let i = 0; i < steps; i++) {
      const x = g.x + g.vx * travel / steps;
      if (G.boxHitsWall(x, g.y, 3)) g.vx *= -0.65;
      else g.x = x;
      const y = g.y + g.vy * travel / steps;
      if (G.boxHitsWall(g.x, y, 3)) g.vy *= -0.65;
      else g.y = y;
    }
    g.fuse -= dt;
    if (g.fuse <= 0) explode(g);
    return g.fuse > 0;
  }

  function updatePractice(dt) {
    if (bot && players.size !== 2) {
      players.delete(bot.id);
      bot = null;
      startMatch(G.mapIndex);            // chegou mais gente: partida nova valendo, mesmo mapa
      if (players.size) events.push({ t: 'msg', text: 'Fim do treino • Valendo!' });
    }
    if (!bot && players.size === 1) {
      bot = addPlayer('[BOT] Faísca', null);
      bot.skin = FAISCA;
      rules = makeRules();               // treino: todos contra todos, sem times
      rules.start();
      zone = newZone(0);
      for (const p of players.values()) {
        p.practiceKills = p.practiceDeaths = 0;
        if (!p.alive) p.respawn = Math.min(p.respawn, G.RESPAWN_TIME);
      }
      events.push({ t: 'msg', text: 'Treino • Placar separado' });
    }
    if (bot) {
      const human = [...players.values()].find(p => p !== bot);
      train(bot, human, dt, { items: rules.supplies ? supplies.items : null, hat: chapeuOn() ? chapeu.hat : null });
      bot.sayCd = Math.max(0, (bot.sayCd || 0) - dt);
      // provoca quem fica parado
      const still = human.alive && human.lastX !== undefined && Math.hypot(human.x - human.lastX, human.y - human.lastY) < 0.01;
      human.stillT = still ? (human.stillT || 0) + dt : 0;
      human.lastX = human.x; human.lastY = human.y;
      if (human.stillT > 5 && bot.alive) { human.stillT = 0; say(bot, ['TÁ DORMINDO?', 'ACORDA!', 'CADÊ VOCÊ?', 'zzz...', 'BORA, PÔ!']); }
      // eco do emote (coro com o jogador)
      const now = Date.now();
      if (bot.echo && now >= bot.echo.at) {
        if (bot.alive && now - (bot.lastEmote || 0) > G.EMOTE_CD * 1000) sendEmote(bot, bot.echo.i, now);
        bot.echo = null;
      }
    }
  }

  function update(dt) {
    simulate(dt);
    if (conqDirty) { conqDirty = false; stats?.flush(); }   // conquista no meio da partida: agenda a gravação assíncrona
  }
  function simulate(dt) {
    if (!horde) updatePractice(dt);
    if (!players.size) {                 // sala vazia: a próxima turma começa uma partida do zero
      if (match.phase !== 'play' || match.time !== rules.def.time) { match.phase = 'play'; match.time = rules.def.time; match.results = null; }
      if (caos.current) caos.reset();
      if (chapeu.hat) chapeu.reset();
      return;
    }
    updateMatch(dt);
    if (match.phase === 'results') return;
    if (caosOn()) caos.tick(dt);
    if (puddles.length) {                // poças secando (o step de todos usa G.puddles)
      for (const d of puddles) d.life -= dt;
      puddles = puddles.filter(d => d.life > 0);
    }
    G.setPuddles(puddles.map(d => [d.x, d.y, d.r]));
    if (chapeuOn()) chapeu.tick(dt);
    // o chapéu no chão também segura a parede aberta (senão fica preso dentro dela para sempre)
    walls.update(dt, horde ? [...targets()] : players, grenades, chapeu.hat && !chapeu.hat.holder ? [...supplies.items, chapeu.hat] : supplies.items);
    updateZone(dt);
    rules.update(dt);
    if (rules.supplies) supplies.update(dt, players.size, zone, events);
    else supplies.items = supplies.items.filter(i => i.used);
    for (const item of pickups) item.cd = Math.max(0, item.cd - dt);
    for (const p of players.values()) {
      p.budget = Math.min(p.budget + dt, 0.25);
      if (!p.alive) {
        p.respawn -= dt;
        if (p.respawn <= 0 && rules.canRespawn(p)) spawn(p);
        continue;
      }
      if (p.spawnProt > 0) p.spawnProt -= dt;
      // cliente que parou de mandar comandos (aba escondida, travou ou trapaça): o pulo não congela no ar
      // (invulnerável) e o último gatilho não fica apertado para sempre
      if (p.sock && (p.cmdAge = (p.cmdAge || 0) + dt) > 0.25) {
        p.bits = 0;
        if (p.jump > 0) p.jump = Math.max(0, p.jump - dt);
        if (p.jcd > 0) p.jcd = Math.max(0, p.jcd - dt);
      }
      if (p.idle && p.bits) p.idle = false;          // qualquer ação (andar, atirar, mirar, pular...) encerra a proteção
      // dorminhoco: nenhuma tecla, nenhum botão e a mira parada (a proteção de quem acabou de entrar não conta)
      const awake = p.bits || p.idle || p.sleepA === undefined || Math.abs(p.a - p.sleepA) > 0.01;
      p.sleepT = awake ? 0 : (p.sleepT || 0) + dt; p.sleepA = p.a;
      p.grenade = Math.max(0, p.grenade - dt);
      p.boost = Math.max(0, p.boost - dt);
      p.knife = Math.max(0, p.knife - dt);
      if (p === bot && (p.bits & B.KNIFE) && !p.knife) stab(p);
      for (const item of pickups) {
        if (item.cd || Math.hypot(item.x - p.x, item.y - p.y) > 12) continue;
        const amount = Math.max(0, Math.min(G.HEAL, rules.hp - p.hp));
        if (!item.boost && !amount) continue;
        if (item.boost) p.boost = G.BOOST;
        else p.hp += amount;
        item.cd = item.boost ? 18 : 12;
        events.push({ t: 'pickup', id: p.id, x: item.x, y: item.y, boost: item.boost, amount });
      }
      // arma
      if (p === bot && !p.special && rules.supplies) supplies.take(p, events);
      const bits = p.bits;
      p.cool -= dt;
      if (rules.infinite) {               // corrida: munição infinita, sem recarga
        p.ammo = G.MAG_SIZE; p.reload = 0;
        if (p.gun) p.rounds = G.GUNS[p.gun].ammo;
      }
      if (sur()?.infinite && p.gun === sur().gun) p.rounds = G.GUNS[p.gun].ammo;   // surpresa: chinelo infinito
      if (p.reload > 0) {
        p.reload -= dt;
        if (p.reload <= 0) { p.reload = 0; p.ammo = G.MAG_SIZE; }
      } else if (!p.gun && (bits & B.RELOAD) && p.ammo < G.MAG_SIZE) {
        p.reload = G.RELOAD_TIME;
      }
      if ((bits & B.FIRE) && p.cool <= 0 && rules.canFire(p) && (p.gun || (!p.reload && p.ammo)))
      {
        const volley = {hit:false};
        fire(p, b => bullets.push({ ...b, volley, id: nextBulletId++ }), events);
        p.shots++;
      }
    }

    // balas (sub-passos para não atravessar paredes)
    const victims = [...targets()];
    bullets = bullets.filter(b => {
      const gun = G.GUNS[b.gun];
      const travel = Math.min(dt, b.life);
      const steps = Math.ceil(gun.speed * travel / 3);
      const shooter = players.get(b.owner);
      // lança-granadas: explode na parede, em quem tocar ou no fim do alcance
      const boom = () => { explode({ owner: b.owner, x: b.x, y: b.y, power: gun.power, gun: b.gun }); return false; };
      const end = () => (gun.explode ? boom() : gun.splash ? splash(b) : false);
      for (let i = 0; i < steps; i++) {
        if (!advance(b, travel / steps, events)) return end();
        for (const p of victims) {
          if (!p.alive || b.struck?.has(p.id) || p.id === b.owner || p.jump > 0 || p.idle) continue;   // bala atravessa quem está protegido
          if (rules.friendly(shooter, p)) continue;                             // e os aliados
          if (Math.hypot(p.x - b.x, p.y - b.y) < G.RADIUS + 2) {
            if (gun.explode) return boom();
            if (gun.splash) return splash(b);
            if (!damage(p, b, (p.id < 0 && gun.mob) || gun.damage)) continue;
            if (gun.flame) fogo.light(p, b);
            if (gun.pierce) {
              (b.struck ??= new Set()).add(p.id);
              if (b.struck.size <= gun.pierce) continue;
            }
            return false;
          }
        }
      }
      b.life -= dt;
      return b.life > 0 || end();
    });
    grenades = grenades.filter(g => moveGrenade(g, dt));
    fogo.tick(dt, [...targets()]);
  }

  const r2 = v => Math.round(v * 100) / 100;
  function broadcast(now) {
    // Parte comum a todos; cada cliente recebe também o "ack" do seu último comando.
    const body = JSON.stringify({
      ts: now,
      p: [...players.values()].map(p => ({
        id: p.id, n: p.name, c: p.color, sk: p.skin || undefined, x: r2(p.x), y: r2(p.y), a: r2(p.a), hp: p.hp, al: p.alive ? 1 : 0,
        k: bot ? p.practiceKills : p.kills, d: bot ? p.practiceDeaths : p.deaths,
        dc: r2(p.dc), shield: p.shield, am: p.ammo, rl: p.reload > 0 ? 1 : 0, rs: p.alive ? 0 : Math.ceil(p.respawn),
        m: (p.bits & B.AIM) ? 1 : 0, j: r2(p.jump), jc: r2(p.jcd), sp: r2(Math.max(0, p.spawnProt)), ip: p.idle && p.alive ? 1 : 0, zz: p.alive && p.sleepT >= G.SLEEP ? 1 : 0, qm: p.burn ? 1 : undefined,
        reloadLeft: r2(p.reload),
        gc: Math.ceil(p.grenade * 10) / 10, boost: Math.ceil(p.boost), kn: r2(p.knife),
        gun: p.gun, special: p.special, rounds: p.rounds, bl: p.blade || undefined, bu: p.blade ? p.bladeUses : undefined,
        tm: p.team, sc: rules.score(p), kf: rules.knifeHand(p) ? 1 : undefined, hv: p.hv || undefined,
        vx: G.clima.slip || puddles.length ? r2(p.vx || 0) : undefined, vy: G.clima.slip || puddles.length ? r2(p.vy || 0) : undefined,
        kx: p.kx ? r2(p.kx) : undefined, ky: p.ky ? r2(p.ky) : undefined,
      })),
      // balas: id, posição e velocidade -> o cliente as move suavemente entre pacotes
      b: bullets.map(b => [b.id, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), b.gun]),
      drops: supplies.items.map(i => [Math.round(i.x), Math.round(i.y), i.gun, i.ammo, Math.ceil(i.fall * 100) / 100, Math.ceil(i.life), !!i.used]),
      nextDrop: Math.ceil(supplies.timer),
      walls: walls.snapshot(),
      g: grenades.map(g => g.sky ? [r2(g.x), r2(g.y), r2(g.fuse), 1] : [r2(g.x), r2(g.y), r2(g.fuse)]),   // 4º = caindo do céu
      cx: caosOn() ? caos.state() : undefined,
      su: surprise ?? undefined,
      pd: puddles.length ? puddles.map(d => [d.x, d.y, d.r, Math.ceil(d.life * 10) / 10]) : undefined,
      hat: chapeuOn() ? chapeu.state() : undefined,
      practice: !!bot, zone: [zone.x, zone.y, Math.ceil(zone.delay), Math.ceil(zone.time), r2(zone.progress / G.CAPTURE),
        zone.holder || 0, rules.zonePoints ? 1 : 0],
      md: rules.state(), horde: horde?.state(),
      items: pickups.map(i => [i.x, i.y, i.boost, Math.ceil(i.cd)]),
      map: G.mapIndex,
      cl: G.climaNormal() ? undefined : G.clima,
      match: [match.phase === 'results' ? 2 : bot ? 1 : 0, Math.ceil(match.time), rules.def.limit, Math.ceil(match.next)],
      res: match.phase === 'results' ? { ...match.results, choices: match.choices,
        votes: match.choices.map(i => [...match.votes.values()].filter(v => v === i).length),
        mine: Object.fromEntries(match.votes) } : undefined,
      e: events,
    }).slice(1);
    events = [];
    for (const p of players.values()) if (p.sock) wsSend(p.sock, `{"t":"state","q":${p.ack},${body}`);
  }


  // placar guardado de quem saiu, para reconectar sem perder pontos nem o time
  const ghostOf = p => ({
    id:p.id, color:p.color, team:p.team, score:p.score, level:p.level, at: Date.now(),
    stats:{ ...Object.fromEntries(['kills','deaths','shots','hits','best','streak','gkills','kkills','shieldsGot','practiceKills','practiceDeaths',
      'bonus','hatTime','stabs','throws','revenges'].map(key=>[key,p[key]])), armas: { ...(p.armas || {}) }, nemeses: new Set(p.nemeses || []) },
    survivor:{alive:p.alive,hp:p.hp,x:p.x,y:p.y,spawnProt:p.spawnProt,gun:p.gun,special:p.special,rounds:p.rounds,shield:p.shield}
  });

  function join(msg, sock) {
      // mesma aba reconectando: remove a conexão antiga (que pode estar "pendurada")
      const token = typeof msg.token === 'string' ? msg.token.slice(0, 40) : '';
      if (token) for (const o of [...players.values()]) {
        if (o.token !== token) continue;
        leave(o, true);
        // avisa a conexão antiga: se for outra aba (aba duplicada copia o token), ela troca de token
        // em vez de entrar de volta e derrubar esta, num vaivém sem fim
        wsSend(o.sock, JSON.stringify({ t: 'replaced' }));
        if (o.sock.end) { o.sock.end(); setTimeout(() => o.sock.destroy?.(), 1000); }
        else o.sock.destroy?.();
      }
      const raw = typeof msg.name === 'string' ? msg.name.normalize('NFC') : '';
      const base = raw.replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 12) || 'Jogador';
      // visual escolhido na tela de entrada (só números pequenos; o cliente interpreta). Validado antes de
      // criar o jogador: um valor estranho não pode deixar um jogador "fantasma" na partida
      const skin = Array.isArray(msg.skin) ? msg.skin.slice(0, 10).map(v => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(31, v | 0)) : 0)) : null;
      let name = base, n = 2;
      const taken = nm => [...players.values()].some(p => p.name.toLowerCase() === nm.toLowerCase());
      while (taken(name)) name = `${base}${n++}`;
      const player = addPlayer(name, sock, token);
      player.token = token;
      player.skin = skin;
      // cor preferida da roupa, se ninguém estiver usando
      if (typeof msg.color === 'string' && COLORS.includes(msg.color) &&
          ![...players.values()].some(o => o !== player && o.color === msg.color)) player.color = msg.color;
    return player;
  }

  function receive(player, msg) {
    if (msg.t === 'in' && player && match.phase === 'play') {
      if (Array.isArray(msg.c)) applyCommands(player, msg.c.slice(0, 30));
    } else if (msg.t === 'err' && player) {
      const now = Date.now();
      if (now - (player.lastErr || 0) < 1000 || typeof msg.msg !== 'string') return;
      player.lastErr = now;
      console.log(`[erro no navegador de ${player.name}] ${msg.msg.slice(0, 300).replace(/[\x00-\x1f\x7f]/g, ' ')}`);
    } else if (msg.t === 'vote' && player) {
      if (match.phase === 'results' && Number.isInteger(msg.map) && match.choices.includes(msg.map)) match.votes.set(player.id, msg.map);
    } else if (msg.t === 'tutorial' && player && bot && player !== bot) {
      bot.calm = !!msg.on;               // tutorial do treino aberto: a Faísca não ataca
    } else if (msg.t === 'emote' && player) {
      const now = Date.now(), i = Number.isInteger(msg.i) ? msg.i : -1;
      if (i >= 0 && i < G.EMOTES.length && now - (player.lastEmote || 0) > G.EMOTE_CD * 1000) {
        sendEmote(player, i, now);
        // no treino, a Faísca às vezes faz coro com você
        if (bot && player !== bot && Math.random() < 0.5) bot.echo = { i, at: now + 250 + Math.random() * 500 };
      }
    }
  }

  function sendEmote(player, i, now) {
    player.lastEmote = now;
    events.push({ t: 'emote', id: player.id, i });
    chorus(player, i, now);
  }
  // coro: o mesmo emote mandado por outra pessoa em até G.CHORUS s. Um coro por emote a cada 2,5 s.
  const recentEmotes = [], chorusAt = new Map();
  function chorus(player, i, now) {
    while (recentEmotes.length && now - recentEmotes[0].at > G.CHORUS * 1000) recentEmotes.shift();
    recentEmotes.push({ id: player.id, i, at: now });
    const ids = [...new Set(recentEmotes.filter(r => r.i === i).map(r => r.id))];
    if (ids.length < 2 || now - (chorusAt.get(i) ?? -1e9) < 2500) return;
    chorusAt.set(i, now);
    events.push({ t: 'chorus', i, ids });
    for (const id of ids) unlock(players.get(id), 'coral');
  }

  // swap: a mesma aba reconectou (o jogador volta já já; sem aviso de saída)
  function leave(player, swap = false) {
    if (player && players.has(player.id)) {
      rules.leave(player);
      players.delete(player.id);
      bullets = bullets.filter(b => b.owner !== player.id);
      grenades = grenades.filter(g => g.owner !== player.id);
      if (!players.size) for (const item of pickups) item.cd = 0;
      if (player.token) ghosts.set(player.token, ghostOf(player));   // guarda também o voto (match.votes por id)
      else match.votes.delete(player.id);                            // sem token não volta: o voto sai
      if (!swap) {
        events.push({ t: 'msg', text: `${player.name} saiu da sala` });
        console.log(`- ${player.name} desconectou`);
      }
    }

  }
  return {
    join, leave, receive, realPlayers,
    game,
    _caos: caos, _chapeu: chapeu,        // para os testes forçarem um evento ou mexerem no chapéu
    _startMatch: (map, su) => startMatch(map, su),
    info: () => ({ count: realPlayers().length, map: G.mapName, mapIndex: G.mapIndex, results: match.phase === 'results',
      mode: G.modeOf(game.mode).name, mods: game.mods }),
    tick(dt, now, send = true) { update(dt); if (send) broadcast(now); }
  };
};
