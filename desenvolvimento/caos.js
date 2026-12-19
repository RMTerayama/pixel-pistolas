// Eventos do caos (modificador "caos"). Uma instância por partida.
// Ciclo: espera ~G.CAOS_EVERY s → aviso de G.CAOS_WARN s ("warn") → evento de G.CAOS_TIME s ("go") → "end".
// O clima (física) só vale durante o evento; a chuva de granadas solta granadas do céu com aviso no chão.
module.exports.forGame = G => function createCaos({ emit, alive, addGrenade, rate = () => 1 }) {
  let wait = 0, cur = null, rain = 0, last = -1;
  const gap = () => (G.CAOS_EVERY * (0.85 + Math.random() * 0.3)) / rate();

  function reset() {
    if (cur && cur.on) emit({ t: 'caos', act: 'end', i: cur.i });
    cur = null; rain = 0; wait = gap() * 0.6;          // o primeiro vem um pouco antes
    G.setClima();
  }
  // saco embaralhado: todos os eventos saem antes de repetir, e nunca o mesmo duas vezes seguidas
  let bag = [];
  function pick() {
    if (!bag.length) {
      bag = G.CAOS.map((_, i) => i);
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (bag[bag.length - 1] === last) bag.unshift(bag.pop());
    }
    return (last = bag.pop());
  }
  function start(i) {
    cur = { i, on: false, t: G.CAOS_WARN };
    emit({ t: 'caos', act: 'warn', i });
  }
  // lugar livre para a granada cair: perto de alguém (graça) ou em qualquer lugar aberto
  function spot() {
    const ps = alive();
    for (let tries = 0; tries < 30; tries++) {
      let x, y;
      if (ps.length && Math.random() < 0.65) {
        const p = ps[Math.floor(Math.random() * ps.length)], a = Math.random() * Math.PI * 2, d = 16 + Math.random() * 70;
        x = p.x + Math.cos(a) * d; y = p.y + Math.sin(a) * d;
      } else {
        x = G.TILE * (1 + Math.random() * (G.MAP_W - 2)); y = G.TILE * (1 + Math.random() * (G.MAP_H - 2));
      }
      if (x > 8 && y > 8 && x < G.MAP_W * G.TILE - 8 && y < G.MAP_H * G.TILE - 8 && !G.boxHitsWall(x, y, 4)) return { x, y };
    }
    return null;
  }
  function tick(dt) {
    if (!cur) {
      wait -= dt;
      if (wait <= 0) start(pick());
      return;
    }
    cur.t -= dt;
    if (!cur.on && cur.t <= 0) {
      cur.on = true; cur.t = G.CAOS_TIME; rain = 0.3;
      G.setClima(G.CAOS[cur.i].clima);
      emit({ t: 'caos', act: 'go', i: cur.i });
    } else if (cur.on && cur.t <= 0) {
      emit({ t: 'caos', act: 'end', i: cur.i });
      cur = null; wait = gap();
      G.setClima();
      return;
    }
    if (cur.on && G.CAOS[cur.i].id === 'granadas' && (rain -= dt) <= 0) {
      rain = 0.55 + Math.random() * 0.3;
      const s = spot();
      // cai do céu: G.SKY s de queda (o cliente desenha a granada descendo) + o pavio normal
      if (s) addGrenade({ owner: 0, from: 'O CÉU', sky: 1, x: s.x, y: s.y, fuse: G.FUSE + G.SKY, vx: 0, vy: 0 });
    }
  }
  // para o estado: [evento, 0 = aviso / 1 = valendo, segundos restantes]
  const state = () => cur ? [cur.i, cur.on ? 1 : 0, Math.ceil(cur.t)] : undefined;
  reset();
  return { tick, reset, state, start, get current() { return cur; } };
};
