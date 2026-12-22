// Quem é bot numa partida e o que cada um faz. Todo bot tem p.bot = true (pessoa não tem).
//   treino: uma pessoa sozinha na sala joga contra a Faísca, com placar separado e sem vitória.
//   sala com "Completar com bots" (game.bots = total de jogadores, game.level = nível): bots ocupam as vagas
//     que faltam, saem quando chega gente e voltam quando alguém sai, sem reiniciar a partida.
// O andar, a mira e o gatilho ficam em treino.js; as regras do jogo, em partida.js e modos.js.
const FAISCA = { nome: '[BOT] Faísca', skin: [2, 2, 4, 0, 4, 1, 4, 0, 5, 4] };   // moicano ruivo, moletom, cicatriz, tênis colorido e jetpack
const TURMA = [
  FAISCA,
  { nome: '[BOT] Tonhão', skin: [1, 5, 2, 3, 1, 0, 2, 1, 0, 0] },
  { nome: '[BOT] Pipoca', skin: [5, 0, 5, 1, 1, 0, 3, 2, 1, 0] },
  { nome: '[BOT] Bigode', skin: [0, 6, 6, 2, 0, 1, 1, 3, 0, 0] },
  { nome: '[BOT] Jurema', skin: [8, 0, 7, 0, 3, 0, 4, 1, 2, 0] },
  { nome: '[BOT] Catraca', skin: [3, 3, 1, 5, 2, 0, 5, 0, 3, 0] },
];
const PENSA = 0.25;                     // segundos entre uma escolha de alvo e outra
const VOLTA = 2;                        // segundos até um bot ocupar a vaga de quem saiu (dá tempo de reconectar)

// m = o que a partida oferece: G, game, players, emit, rules(), items(), hat(), addPlayer(nome),
//     removePlayer(p), startTraining(), endTraining(), mobs(), zone(), sendEmote(p, i, agora)
module.exports = function createBots(m) {
  const { G, players } = m;
  const train = require('./treino').forGame(G);
  let faisca = null;                    // a parceira de treino, quando há treino
  const people = () => [...players.values()].filter(p => !p.bot);

  function add({ nome, skin }) {
    const b = m.addPlayer(nome);
    b.skin = skin;
    return b;
  }
  // balão de fala, no máximo um a cada 2,5 s
  function say(b, lines, force = false) {
    if (!b || (!force && b.sayCd > 0)) return;
    b.sayCd = 2.5;
    m.emit({ t: 'say', id: b.id, text: lines[Math.floor(Math.random() * lines.length)] });
  }

  // ---------- treino ----------
  function updateTraining(dt) {
    if (faisca && players.size !== 2) {
      players.delete(faisca.id);
      faisca = null;
      m.endTraining();                  // chegou mais gente (ou saiu quem treinava)
    }
    if (!faisca && players.size === 1) {
      faisca = add(FAISCA);
      m.startTraining();
    }
    if (!faisca) return;
    const human = people()[0];
    train(faisca, human, dt, { items: m.items(), hat: m.hat() });
    faisca.sayCd = Math.max(0, (faisca.sayCd || 0) - dt);
    // provoca quem fica parado
    const still = human.alive && human.lastX !== undefined && Math.hypot(human.x - human.lastX, human.y - human.lastY) < 0.01;
    human.stillT = still ? (human.stillT || 0) + dt : 0;
    human.lastX = human.x; human.lastY = human.y;
    if (human.stillT > 5 && faisca.alive) { human.stillT = 0; say(faisca, ['TÁ DORMINDO?', 'ACORDA!', 'CADÊ VOCÊ?', 'zzz...', 'BORA, PÔ!']); }
    // eco do emote (coro com o jogador)
    const now = Date.now();
    if (faisca.echo && now >= faisca.echo.at) {
      if (faisca.alive && now - (faisca.lastEmote || 0) > G.EMOTE_CD * 1000) m.sendEmote(faisca, faisca.echo.i, now);
      faisca.echo = null;
    }
  }

  // ---------- completar a sala ----------
  const level = G.BOT_LEVELS.find(l => l.id === m.game.level) || G.BOT_LEVELS[1];
  const total = Math.min(m.game.bots || 0, m.game.capacity || 16);
  const crew = () => [...players.values()].filter(p => p.bot);
  let wait = 0;
  function fill(dt) {
    const humans = people().length, want = humans ? Math.max(0, total - humans) : 0;
    let list = crew();
    while (list.length > want) { m.removePlayer(leaver(list)); list = crew(); wait = VOLTA; }
    if (list.length === want) { wait = humans ? VOLTA : 0; return; }   // sala vazia: a próxima turma já começa completa
    if ((wait -= dt) > 0) return;
    for (; list.length < want; list = crew()) add(TURMA.find(b => !list.some(p => p.name === b.nome)));
    wait = VOLTA;
  }
  // quem sai: do time com mais gente; de preferência quem já está caído e quem não carrega a bandeira
  function leaver(list) {
    const size = t => [...players.values()].filter(p => p.team === t).length;
    const cost = b => (m.rules().teams ? -100 * size(b.team) : 0) + (b.alive ? 10 : 0) + (b.hv ? 50 : 0) + (b.kills || 0) / 100;
    return list.sort((a, b) => cost(a) - cost(b))[0];
  }

  // ---------- o que cada bot faz ----------
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  function sees(a, b) {
    const d = dist(a, b);
    if (d > 215) return false;
    for (let i = 4; i < d; i += 4) if (G.isWall(a.x + (b.x - a.x) * i / d, a.y + (b.y - a.y) * i / d)) return false;
    return true;
  }
  // alvo: o inimigo mais fácil de alcançar; evita que todos os bots escolham a mesma pessoa
  function pick(b, list) {
    let best = null, low = Infinity;
    for (const t of list) {
      if (t === b || !t.alive || t.idle || m.rules().friendly(b, t)) continue;
      const others = crew().filter(o => o !== b && o.prey === t).length;
      const cost = dist(b, t) + (sees(b, t) ? 0 : 90) + (t.spawnProt > 0 ? 80 : 0) + (m.mobs() ? 0 : others * 40) - (b.prey === t ? 40 : 0);
      if (cost < low) { low = cost; best = t; }
    }
    return best;
  }
  // objetivo do modo: { x, y, near, first } ou null (só caçar)
  function objective(b) {
    const rules = m.rules();
    if (rules.id === 'bandeira') return flagPlan(b, rules.flags());
    if (rules.zonePoints) { const z = m.zone(); return { x: z.x, y: z.y, near: 10, first: true }; }
    return null;
  }
  function flagPlan(b, flags) {
    const own = flags[b.team], foe = flags[1 - b.team];
    if (!own || !foe) return null;
    if (foe.carrier === b.id) return { x: own.hx, y: own.hy, near: 3, first: true };           // está com ela: volta para a base
    if (!own.home && !own.carrier) return { x: own.x, y: own.y, near: 2, first: true };        // a nossa caiu no chão: devolve
    const mates = crew().filter(p => p.team === b.team), guard = mates.length > 1 && mates[0] === b;
    if (own.carrier) return { x: own.x, y: own.y, near: 20, first: guard };                    // roubaram a nossa: persegue
    if (guard) return { x: own.hx, y: own.hy, near: 50, first: false };                        // um fica perto da base
    return { x: foe.x, y: foe.y, near: foe.carrier ? 30 : 3, first: !foe.carrier };            // pega a deles, ou escolta quem pegou
  }
  // sem ninguém para caçar: passeia entre as curas do mapa (na horda, fica perto da equipe)
  function stroll(b) {
    const mate = m.mobs() && people().find(p => p.alive);
    if (mate) return { x: mate.x, y: mate.y, near: 45, first: true };
    if (!b.walk || dist(b, b.walk) < 14) {
      const [x, y] = G.PICKUPS[Math.floor(Math.random() * G.PICKUPS.length)];
      b.walk = { x: x * G.TILE + 8, y: y * G.TILE + 8, near: 8, first: true };
    }
    return b.walk;
  }
  function play(b, dt) {
    if (!b.alive) { b.bits = 0; b.prey = null; b.reaction = 0; b.dest = b.rota = null; return; }
    const rules = m.rules(), mobs = m.mobs();
    b.think = (b.think || 0) - dt;
    if (b.think <= 0 || !b.prey?.alive || b.prey.idle) {
      b.think = PENSA;
      b.prey = pick(b, mobs || players.values());
      b.plan = objective(b) || (b.prey ? null : stroll(b));
    }
    const goal = b.plan, target = b.prey || { x: b.x + 1e4, y: b.y, alive: true, spawnProt: 1 };   // longe: nunca à vista
    train(b, target, dt, { items: m.items(), hat: m.hat(), level, goal, melee: rules.knifeHand(b), danger: mobs ? 52 : 0 });
  }

  return {
    people, crew,
    get training() { return !!faisca; },
    update(dt) {
      if (total) {
        fill(dt);
        for (const b of crew()) play(b, dt);
      } else if (m.game.mode !== 'zombie') updateTraining(dt);
    },
    // tutorial do treino aberto: a Faísca não ataca
    calm(on) { if (faisca) faisca.calm = on; },
    // no treino, a Faísca às vezes faz coro com quem mandou o emote
    onEmote(p, i, now) { if (faisca && !p.bot && Math.random() < 0.5) faisca.echo = { i, at: now + 250 + Math.random() * 500 }; },
    onKill(killer, victim) {
      if (!faisca) return;
      if (killer === faisca && !victim.bot) say(faisca, ['KKKKK', 'FÁCIL!', 'SENTIU?', 'VOLTA PRO TREINO', 'GG EZ'], true);
      if (victim === faisca) say(faisca, ['VOLTO JÁ', 'FOI SORTE!', 'LAG!', 'AI AI AI', 'ME ESPERA...'], true);
    },
  };
};
