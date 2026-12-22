// Quem é bot numa partida e o que cada um faz. Todo bot tem p.bot = true (pessoa não tem).
//   treino: uma pessoa sozinha na sala joga contra a Faísca, com placar separado e sem vitória.
// O andar, a mira e o gatilho ficam em treino.js; as regras do jogo, em partida.js e modos.js.
const FAISCA = { nome: '[BOT] Faísca', skin: [2, 2, 4, 0, 4, 1, 4, 0, 5, 4] };   // moicano ruivo, moletom, cicatriz, tênis colorido e jetpack

// m = o que a partida oferece: G, game, players, emit, rules(), items(), hat(), addPlayer(nome),
//     startTraining(), endTraining(), sendEmote(p, i, agora)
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

  return {
    people,
    get training() { return !!faisca; },
    update(dt) { if (m.game.mode !== 'zombie') updateTraining(dt); },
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
