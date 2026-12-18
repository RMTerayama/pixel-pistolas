// Código compartilhado entre servidor (Node) e navegador.
// Cliente e servidor rodam EXATAMENTE a mesma física de movimento,
// o que permite a predição no cliente sem divergência.
(function (root) {
  const TILE = 16;
  const MAP = [
    '########################################',
    '#S.................##.................S#',
    '#......................................#',
    '#..####......####..........####....##..#',
    '#..#..........#..............#.....##..#',
    '#..#....S.....#......S.......#.........#',
    '#.......................##.............#',
    '#........###............##.......###...#',
    '#........#...........................S.#',
    '#....S...#.....####........####........#',
    '#...................##.................#',
    '###.....................S...........####',
    '#...................##.................#',
    '#....##........####........####....S...#',
    '#....##.......................#........#',
    '#.S.......###...........##....#........#',
    '#.........#.............##.............#',
    '#.........#.....S..............####....#',
    '#..####..........#..........S.....#....#',
    '#..#.............#................#....#',
    '#..#.......####..#.....####............#',
    '#......................................#',
    '#S.................##.................S#',
    '########################################',
  ];
  const C = {
    TILE, MAP, MAP_W: MAP[0].length, MAP_H: MAP.length,
    SPEED: 90, RADIUS: 5, MAX_HP: 100, DAMAGE: 34,
    BULLET_SPEED: 380, BULLET_LIFE: 1.2, FIRE_DELAY: 0.28, MAG_SIZE: 8, RELOAD_TIME: 1.3,
    RESPAWN_TIME: 3, JUMP_TIME: 0.5, JUMP_COOLDOWN: 1.2,
    FUSE: 1.15, BLAST: 55, RANGE: 170, GRENADE_CD: 7,
    HEAL: 40, BOOST: 6,
    DASH_CD: 3, SHIELD: 35, ZONE_RADIUS: 23, CAPTURE: 1.5,
    STEP: 1 / 60,          // cada comando de entrada = 1/60 s de movimento
  };
  // bits do comando de entrada
  C.B = { U: 1, D: 2, L: 4, R: 8, FIRE: 16, AIM: 32, JUMP: 64, RELOAD: 128, THROW: 256, DASH: 512, TAKE: 1024, SWAP: 2048 };
  C.DROP_TIME = 3;
  C.TAKE_RADIUS = 18;
  C.GUNS = [
    { name: 'PISTOLA', color: '#ffda62', ammo: C.MAG_SIZE, damage: C.DAMAGE, delay: C.FIRE_DELAY, speed: C.BULLET_SPEED, life: C.BULLET_LIFE, spread: 0.28 },
    { name: 'ESCOPETA', color: '#ff9950', ammo: 6, damage: 19, delay: 0.72, speed: 410, life: 0.32, pellets: 6, spread: 0.52 },
    { name: 'SMG', color: '#68ffd9', ammo: 32, damage: 15, delay: 0.09, speed: 430, life: 0.62, spread: 0.34 },
    { name: 'PRECISÃO', color: '#ff8bc8', ammo: 5, damage: 82, delay: 0.95, speed: 850, life: 0.85, spread: 0.42 },
    { name: 'RICOCHETE', color: '#bc9bff', ammo: 12, damage: 38, delay: 0.32, speed: 360, life: 1.35, bounces: 2, spread: 0.18 }
  ];

  const original = MAP.slice();
  C.canBreak = (tx, ty) => tx > 0 && ty > 0 && tx < C.MAP_W - 1 && ty < C.MAP_H - 1 && original[ty][tx] === '#';
  C.setBroken = function (id, open) {
    const x = id % C.MAP_W, y = Math.floor(id / C.MAP_W);
    if (!C.canBreak(x, y)) return;
    MAP[y] = MAP[y].slice(0, x) + (open ? '.' : '#') + MAP[y].slice(x + 1);
  };
  C.isWall = function (px, py) {
    const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= C.MAP_W || ty >= C.MAP_H) return true;
    return MAP[ty][tx] === '#';
  };
  C.boxHitsWall = function (x, y, r) {
    return C.isWall(x - r, y - r) || C.isWall(x + r, y - r) || C.isWall(x - r, y + r) || C.isWall(x + r, y + r);
  };

  // Aplica um comando a um estado {x, y, jump, jcd, dc}.
  // Retorna true se começou um pulo neste passo.
  C.step = function (s, bits, dt) {
    const B = C.B;
    let jumped = false;
    // A rede transmite centésimos. Recupere o passo inteiro antes de prever o dash.
    const remaining = Math.round((s.dc || 0) / C.STEP);
    s.dc = Math.max(0, remaining - 1) * C.STEP;
    if (s.jump > 0) s.jump = Math.max(0, s.jump - dt);
    if (s.jcd > 0) s.jcd = Math.max(0, s.jcd - dt);
    if ((bits & B.JUMP) && s.jump <= 0 && s.jcd <= 0) { s.jump = C.JUMP_TIME; s.jcd = C.JUMP_COOLDOWN; jumped = true; }
    let mx = ((bits & B.R) ? 1 : 0) - ((bits & B.L) ? 1 : 0);
    let my = ((bits & B.D) ? 1 : 0) - ((bits & B.U) ? 1 : 0);
    if (mx || my) {
      const len = Math.hypot(mx, my);
      if ((bits & B.DASH) && !s.dc) {
        let x = s.x, y = s.y;
        for (let i = 0; i < 22; i++) {
          const nx = x + 2 * mx / len, ny = y + 2 * my / len;
          if (C.boxHitsWall(nx, ny, C.RADIUS)) break;
          x = nx; y = ny;
        }
        // Sem espaço para avançar pelo menos um diâmetro, preserve a carga.
        if (Math.hypot(x - s.x, y - s.y) >= 2 * C.RADIUS - 1e-6) {
          s.x = x; s.y = y; s.dc = C.DASH_CD;
        }
      }
      const sp = C.SPEED * ((bits & B.AIM) ? 0.55 : 1) * (s.jump > 0 ? 1.25 : 1);
      mx = mx / len * sp * dt; my = my / len * sp * dt;
      if (!C.boxHitsWall(s.x + mx, s.y, C.RADIUS)) s.x += mx;
      if (!C.boxHitsWall(s.x, s.y + my, C.RADIUS)) s.y += my;
    }
    return jumped;
  };
  C.jumpHeight = j => j > 0 ? Math.sin(Math.PI * (1 - j / C.JUMP_TIME)) * 10 : 0;

  if (typeof module !== 'undefined' && module.exports) module.exports = C;
  else root.GAME = C;
})(this);
