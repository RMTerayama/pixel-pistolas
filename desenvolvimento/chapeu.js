// Chapéu roubável (modificador "chapeu"). Uma instância por partida.
// O chapéu aparece G.HAT.first s depois do início num lugar aberto. Quem encosta pega; quem abate
// o dono rouba na hora; morrer sem assassino (granada própria, céu...) derruba no chão.
// O dono ganha +1 ponto (rules.bonus) a cada G.HAT.every s segurando e acumula hatTime (prêmio).
module.exports.forGame = G => function createChapeu({ emit, players, bonus, openSpot }) {
  let hat = null, wait = G.HAT.first;

  function reset() { hat = null; wait = G.HAT.first; }
  function take(p, act, from) {
    hat.holder = p.id; hat.next = G.HAT.every; hat.x = p.x; hat.y = p.y;
    emit({ t: 'hat', act, id: p.id, from: from ? from.id : undefined });
  }
  function drop(x, y, who) {
    hat.holder = 0; hat.x = x; hat.y = y;
    emit({ t: 'hat', act: 'drop', id: who ? who.id : undefined, x: Math.round(x), y: Math.round(y) });
  }
  function tick(dt) {
    if (!hat) {
      if ((wait -= dt) > 0) return;
      const s = openSpot();
      if (!s) return;
      hat = { x: s.x, y: s.y, holder: 0, next: G.HAT.every };
      emit({ t: 'hat', act: 'spawn', x: Math.round(s.x), y: Math.round(s.y) });
      return;
    }
    if (hat.holder) {
      const h = players.get(hat.holder);
      if (!h || !h.alive) { drop(hat.x, hat.y, h); return; }   // saiu da sala ou morreu sem dono novo
      hat.x = h.x; hat.y = h.y;
      h.hatTime = (h.hatTime || 0) + dt;
      if ((hat.next -= dt) <= 0) {
        hat.next += G.HAT.every;
        bonus(h, 1);
        emit({ t: 'hat', act: 'point', id: h.id });
      }
      return;
    }
    for (const p of players.values())
      if (p.alive && !p.idle && Math.hypot(p.x - hat.x, p.y - hat.y) < G.HAT.reach) { take(p, 'take'); break; }
  }
  // chamado quando alguém morre (killer pode ser ninguém, a própria vítima ou um monstro)
  function onKill(victim, killer) {
    if (!hat || hat.holder !== victim.id) return;
    if (killer && killer.id > 0 && killer !== victim && killer.alive && players.has(killer.id)) take(killer, 'steal', victim);
    else drop(victim.x, victim.y, victim);
  }
  // para o estado: [x, y, id do dono (0 = no chão), segundos para o próximo ponto]
  const state = () => hat ? [Math.round(hat.x), Math.round(hat.y), hat.holder, Math.ceil(hat.next)] : undefined;
  return { tick, reset, onKill, state, get hat() { return hat; } };
};
