// Queimadura do lança-chamas: quem foi atingido continua perdendo vida por um instante (G.BURN).
// Não acumula: um acerto novo só recomeça a contagem. Água apaga (mar da Praia, poça e bexiga).
// Vale para jogadores e zumbis; o estado fica em alvo.burn = { owner, gun, left, next }.
module.exports = function fogo({ G, damage, emit }) {
  const wet = p => {
    if (p.jump > 0) return false;                      // no ar não encosta na água
    const sea = G.MAPS[G.mapIndex].sea;
    return (sea !== undefined && p.y < (sea + 1) * G.TILE) || G.inPuddle(p.x, p.y);
  };
  function light(p, b) {
    if (!p.alive || wet(p)) return;
    p.burn = { owner: b.owner, gun: b.gun, left: G.BURN.time, next: p.burn ? p.burn.next : G.BURN.every };
  }
  function douse(p) {
    if (!p.burn) return;
    p.burn = null;
    emit({ t: 'apagou', id: p.id, x: Math.round(p.x), y: Math.round(p.y) });
  }
  function tick(dt, targets) {
    for (const p of targets) {
      const f = p.burn;
      if (!f) continue;
      if (!p.alive) { p.burn = null; continue; }
      if (wet(p)) { douse(p); continue; }
      f.left -= dt; f.next -= dt;
      if (f.next <= 1e-9) {
        f.next += G.BURN.every;
        damage(p, { owner: f.owner, gun: f.gun, x: p.x, y: p.y, burn: true }, G.BURN.damage);
      }
      if (f.left <= 1e-9 || !p.alive) p.burn = null;
    }
  }
  return { light, douse, tick };
};
