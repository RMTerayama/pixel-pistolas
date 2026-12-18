// Código compartilhado entre servidor (Node) e navegador.
// Cliente e servidor rodam EXATAMENTE a mesma física de movimento,
// o que permite a predição no cliente sem divergência.
function createGame() {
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
    HEAL: 40, BOOST: 6, PROTECTION: 1.8,
    DASH_CD: 3, SHIELD: 35, ZONE_RADIUS: 23, CAPTURE: 1.5,
    STEP: 1 / 60,          // cada comando de entrada = 1/60 s de movimento
  };
  // bits do comando de entrada
  C.B = { U: 1, D: 2, L: 4, R: 8, FIRE: 16, AIM: 32, JUMP: 64, RELOAD: 128, THROW: 256, DASH: 512, TAKE: 1024, SWAP: 2048, KNIFE: 4096 };
  // faca: golpe corpo a corpo num arco à frente da mira
  C.KNIFE = { damage: 50, reach: 20, arc: 1.05, cd: 0.55, anim: 0.22 };
  // emotes (teclas 1–9 ou roda na tecla T). Novos emotes sempre entram no fim.
  // Os três últimos são ícones pixelados (o cliente desenha em vez do texto).
  C.EMOTES = ['GG!', 'KKKKK', 'VEM!', '♪ ♫', 'F', 'VACILOU', 'FOI MAL', 'BORA!', 'CALMA', 'CAVEIRA', 'FOGO', 'CORAÇÃO PARTIDO'];
  C.EMOTE_CD = 1.2;    // segundos entre emotes do mesmo jogador
  C.CHORUS = 1;        // mesmo emote de outra pessoa até 1 s depois = coro
  C.SLEEP = 3;         // segundos sem nenhuma ação (nem girar a mira) para virar dorminhoco
  C.DROP_TIME = 3;
  C.TAKE_RADIUS = 18;
  C.GUNS = [
    { name: 'PISTOLA', color: '#ffda62', ammo: C.MAG_SIZE, damage: C.DAMAGE, delay: C.FIRE_DELAY, speed: C.BULLET_SPEED, life: C.BULLET_LIFE, spread: 0.28 },
    { name: 'ESCOPETA', color: '#ff9950', ammo: 6, damage: 19, delay: 0.72, speed: 410, life: 0.32, pellets: 6, spread: 0.52 },
    { name: 'SMG', color: '#68ffd9', ammo: 32, damage: 15, delay: 0.09, speed: 430, life: 0.62, spread: 0.34 },
    { name: 'PRECISÃO', color: '#ff8bc8', ammo: 5, damage: 82, delay: 0.95, speed: 850, life: 0.85, spread: 0.42 },
    { name: 'RICOCHETE', color: '#bc9bff', ammo: 12, damage: 38, delay: 0.32, speed: 360, life: 1.35, bounces: 2, spread: 0.18 },
    { name: 'FUZIL', color: '#83bfff', ammo: 24, damage: 25, delay: 0.15, speed: 540, life: 0.72, spread: 0.19 },
    { name: 'REVÓLVER', color: '#ffba6a', ammo: 6, damage: 58, delay: 0.49, speed: 630, life: 0.65, spread: 0.12 },
    { name: 'BESTA', color: '#bafa76', ammo: 7, damage: 74, delay: 0.78, speed: 315, life: 1.5, spread: 0.04, pierce: 2 },
    { name: 'GÊMEAS', color: '#ff7587', ammo: 16, damage: 22, delay: 0.24, speed: 425, life: 0.55, spread: 0.13, pellets: 2 },
    { name: 'PLASMA', color: '#58f5ff', ammo: 10, damage: 34, delay: 0.4, speed: 285, life: 1.55, spread: 0.1, bounces: 3, pierce: 1 }
  ];

  // ---------- modos de jogo ----------
  // limit: meta da partida na unidade do modo; time: duração em segundos (0 = sem relógio, por rodadas)
  C.MODES = [
    { id: 'ffa', name: 'Todos contra todos', short: 'TODOS', teams: false, limit: 15, time: 300, unit: 'abates',
      desc: 'Cada um por si. Vence quem chegar a 15 abates.' },
    { id: 'times', name: 'Times', short: 'TIMES', teams: true, limit: 30, time: 300, unit: 'abates',
      desc: 'Vermelho contra azul, sem fogo amigo. O time que somar 30 abates vence.' },
    { id: 'dominio', name: 'Domínio', short: 'DOMÍNIO', teams: false, limit: 100, time: 300, unit: 'pontos', zone: true,
      desc: 'Fique sozinho na zona para ganhar 1 ponto por segundo. 100 pontos vencem.' },
    { id: 'dominio-times', name: 'Domínio em times', short: 'DOMÍNIO', teams: true, limit: 100, time: 300, unit: 'pontos', zone: true,
      desc: 'Seu time pontua enquanto só ele ocupa a zona. 100 pontos vencem.' },
    { id: 'corrida', name: 'Corrida armamentista', short: 'CORRIDA', teams: false, limit: 6, time: 420, unit: 'armas',
      desc: 'Cada abate troca sua arma. Vence quem abater alguém com a faca, a última arma.' },
    { id: 'eliminacao', name: 'Eliminação', short: 'ELIMINAÇÃO', teams: true, limit: 4, time: 0, unit: 'rodadas',
      desc: 'Ninguém renasce durante a rodada. O time que vencer 4 rodadas leva.' },
    { id: 'bandeira', name: 'Captura de bandeira', short: 'BANDEIRA', teams: true, limit: 3, time: 480, unit: 'capturas',
      desc: 'Leve a bandeira inimiga até a sua base com a sua em casa. 3 capturas vencem.' },
  ];
  C.MODES.push({ id: 'zombie', name: 'Horda zumbi', short: 'HORDA', teams: false, limit: 10, time: 0, unit: 'ondas',
    desc: 'Sobreviva a 10 ondas, sozinho ou em equipe. Aliados caídos voltam na próxima onda.' });
  C.MODS = [
    { id: 'faca', name: 'Só faca' },
    { id: 'semcaixas', name: 'Sem caixas' },
    { id: 'umtiro', name: 'Um tiro mata' },
    { id: 'vidabaixa', name: 'Vida baixa' },
  ];
  C.modeOf = id => C.MODES.find(m => m.id === id) || C.MODES[0];
  // modificadores que fazem sentido em cada modo (a corrida já define as armas)
  C.modsFor = id => C.MODS.filter(m => id !== 'corrida' || (m.id !== 'faca' && m.id !== 'semcaixas')).map(m => m.id);
  C.TEAMS = [{ name: 'VERMELHO', color: '#ff5468' }, { name: 'AZUL', color: '#45a6ff' }];
  C.LADDER = [0, 1, 2, 4, 3];          // corrida: pistola, escopeta, SMG, ricochete, precisão... e depois a faca
  C.FLAG = { take: 11, capture: 16, back: 10, slow: 0.8 };

  // ---------- mapas ----------
  // Todos têm 40x24. 'S' = nascimento. zones/pickups/sites/bases em coordenadas de tile (ajustadas ao chão mais próximo).
  // pickups: curas e, por último, o raio de tiro rápido. bases: vermelho (esquerda) e azul (direita).
  // lanes (opcional): pares de linhas/colunas pintados como faixa de rua; sem lanes vale o padrão da Arena.
  const rows = list => list.map(String);
  C.MAPS = [
    { name: 'Arena', rows: MAP.slice(),
      zones: [[12, 6], [27, 16], [8, 18], [32, 5]],
      pickups: [[7, 11], [33, 11], [19, 5], [20, 18], [19, 11]],
      bases: [[3, 12], [36, 12]],
      sites: [[6, 6], [15, 11], [24, 9], [31, 7], [8, 15], [14, 18], [22, 15], [32, 16], [18, 7], [28, 11]] },
    { name: "Corredores", rows: rows([
      "########################################",
      "#S.....#........................#.....S#",
      "#......#........................#......#",
      "#..##..#..######........######..#..##..#",
      "#..#......#..................#......#..#",
      "#..#..S...#...####....####...#...S..#..#",
      "#.....#####...#..........#...#####.....#",
      "#..............#........#..............#",
      "####..####..S..#........#..S..####..####",
      "#.........#.....##....##.....#.........#",
      "#..S......#..................#......S..#",
      "#.....#####.....#......#.....#####.....#",
      "#.....#####.....#......#.....#####.....#",
      "#..S......#..................#......S..#",
      "#.........#.....##....##.....#.........#",
      "####..####..S..#........#..S..####..####",
      "#..............#........#..............#",
      "#.....#####...#..........#...#####.....#",
      "#..#..S...#...####....####...#...S..#..#",
      "#..#......#..................#......#..#",
      "#..##..#..######........######..#..##..#",
      "#......#........................#......#",
      "#S.....#........................#.....S#",
      "########################################",
    ]),
      zones: [[19, 7], [20, 16], [5, 12], [34, 11]],
      pickups: [[4, 9], [35, 14], [19, 2], [20, 21], [19, 11]],
      bases: [[3, 12], [36, 12]],
      sites: [[12, 4], [27, 4], [12, 19], [27, 19], [8, 12], [31, 11], [19, 5], [20, 18], [3, 6], [36, 17]] },
    { name: "Pátio", rows: rows([
      "########################################",
      "#S....................................S#",
      "#......................................#",
      "#...##.......##..........##.......##...#",
      "#...##.......##..........##.......##...#",
      "#........S....................S........#",
      "#......................................#",
      "#.....##......##........##......##.....#",
      "#.....#........#........#........#.....#",
      "#.S..................................S.#",
      "#..........##..............##..........#",
      "#..........##..............##..........#",
      "#..........##..............##..........#",
      "#..........##..............##..........#",
      "#.S..................................S.#",
      "#.....#........#........#........#.....#",
      "#.....##......##........##......##.....#",
      "#......................................#",
      "#........S....................S........#",
      "#...##.......##..........##.......##...#",
      "#...##.......##..........##.......##...#",
      "#......................................#",
      "#S....................................S#",
      "########################################",
    ]),
      zones: [[19, 5], [20, 18], [7, 12], [32, 11]],
      pickups: [[3, 11], [36, 12], [19, 2], [20, 21], [19, 11]],
      bases: [[3, 12], [36, 12]],
      sites: [[9, 3], [30, 3], [9, 20], [30, 20], [19, 8], [20, 15], [5, 6], [34, 17], [14, 11], [25, 12]] },
    { name: "Fortaleza", rows: rows([
      "########################################",
      "#S.......#....................#.......S#",
      "#........#....................#........#",
      "#..###...#....S..........S....#...###..#",
      "#..#................................#..#",
      "#..#.....#####............#####.....#..#",
      "#........#....................#........#",
      "#####....#....###......###....#....#####",
      "#.............#..........#.............#",
      "#..S..........#..........#..........S..#",
      "#.......##....................##.......#",
      "#.......##.....S........S.....##.......#",
      "#.......##.....S........S.....##.......#",
      "#.......##....................##.......#",
      "#..S..........#..........#..........S..#",
      "#.............#..........#.............#",
      "#####....#....###......###....#....#####",
      "#........#....................#........#",
      "#..#.....#####............#####.....#..#",
      "#..#................................#..#",
      "#..###...#....S..........S....#...###..#",
      "#........#....................#........#",
      "#S.......#....................#.......S#",
      "########################################",
    ]),
      zones: [[19, 10], [5, 6], [34, 17], [20, 3]],
      pickups: [[3, 6], [36, 17], [19, 20], [20, 3], [19, 11]],
      bases: [[3, 12], [36, 12]],
      sites: [[12, 4], [27, 4], [12, 19], [27, 19], [17, 9], [22, 14], [5, 11], [34, 12], [19, 6], [20, 17]] },
    // mercado de rua: fileiras de barracas, chafariz no centro e bases em recuos laterais
    { name: "Mercado", rows: rows([
      "########################################",
      "#S....................................S#",
      "#......................................#",
      "#..###..###..###........###..###..###..#",
      "#......................................#",
      "#....S............................S....#",
      "#..##..##..##..##......##..##..##..##..#",
      "#......................................#",
      "#......S......#..........#......S......#",
      "####..........#..........#..........####",
      "#......................................#",
      "#......###.........##.........###......#",
      "#......###.........##.........###......#",
      "#......................................#",
      "####..........#..........#..........####",
      "#......S......#..........#......S......#",
      "#......................................#",
      "#..##..##..##..##......##..##..##..##..#",
      "#....S............................S....#",
      "#......................................#",
      "#..###..###..###........###..###..###..#",
      "#......................................#",
      "#S....................................S#",
      "########################################",
    ]),
      lanes: { rows: [], cols: [[19, 20]] },
      zones: [[19, 7], [20, 16], [6, 13], [33, 10]],
      pickups: [[10, 10], [29, 13], [19, 2], [20, 21], [20, 14]],
      bases: [[3, 12], [36, 12]],
      sites: [[6, 2], [33, 21], [12, 7], [27, 16], [17, 4], [22, 19], [10, 16], [29, 7], [4, 19], [35, 4]] },
    // estacionamento: carros em fileiras, pilares e duas pistas de circulação
    { name: "Estacionamento", rows: rows([
      "########################################",
      "#S......#......................#......S#",
      "#.......#......................#.......#",
      "#..##.##.##.##.##......##.##.##.##.##..#",
      "#......................................#",
      "#..##.##.##.##.##......##.##.##.##.##..#",
      "#.........S..................S.........#",
      "#......................................#",
      "#....#.......#............#.......#....#",
      "#....#.......#..S......S..#.......#....#",
      "#....#.....#................#.....#....#",
      "#.........##................##.........#",
      "#......................................#",
      "#.....S...##................##...S.....#",
      "#....#.....#................#.....#....#",
      "#....#.......#............#.......#....#",
      "#....#.......#............#.......#....#",
      "#......................................#",
      "#..##.##.##.##.##......##.##.##.##.##..#",
      "#.........S..................S.........#",
      "#..##.##.##.##.##......##.##.##.##.##..#",
      "#.......#......................#.......#",
      "#S......#......................#......S#",
      "########################################",
    ]),
      lanes: { rows: [[4, 4], [17, 17]], cols: [] },
      zones: [[19, 12], [10, 7], [29, 16], [19, 4]],
      pickups: [[3, 7], [36, 16], [14, 12], [25, 12], [20, 10]],
      bases: [[3, 12], [36, 12]],
      sites: [[12, 4], [27, 19], [7, 12], [32, 12], [19, 2], [20, 21], [16, 8], [23, 15], [3, 17], [36, 6]] },
  ];
  // Obstáculos e decorações compartilham as mesmas coordenadas.
  function district(name, theme, blocks, props, lanes) {
    const grid = Array.from({length:24}, (_, y) => Array.from({length:40}, (_, x) =>
      !x || !y || x === 39 || y === 23 ? '#' : '.'));
    for (const [x,y,w,h] of [...blocks,...props])
      for (let j=y;j<y+h;j++) for (let i=x;i<x+w;i++) grid[j][i]='#';
    for (const x of [2,12,27,37]) for (const y of [2,21]) grid[y][x]='S';
    for (const x of [2,37]) grid[12][x]='S';
    C.MAPS.push({ ...C.MAPS[0], name, theme, props, lanes, rows:grid.map(r=>r.join('')) });
  }
  district('Fazenda','farm',
    [[3,9,6,1],[6,10,1,3],[31,14,6,1],[33,11,1,3],[13,4,1,5],[26,15,1,5],
     [15,14,4,1],[21,9,4,1],[10,16,1,4],[29,4,1,4],[16,18,5,1],[19,5,5,1]],
    [[4,3,5,4],[31,17,5,4],[23,12,2,2],[15,10,2,2],[5,17,3,2],[32,5,3,2]],
    {rows:[[11,12]],cols:[[19,20]]});
  district('Cidade','city',
    [[4,3,5,3],[31,18,5,3],[31,3,5,3],[4,18,5,3],[12,5,5,1],[23,18,5,1],
     [12,13,1,4],[27,7,1,4],[15,9,3,1],[22,14,3,1],[4,13,4,1],[32,10,4,1],
     [17,16,1,4],[22,4,1,4],[6,8,1,3],[33,13,1,3]],
    [[9,8,2,1],[29,15,2,1],[18,6,1,2],[21,16,1,2],[14,12,2,1],[24,11,2,1],[9,15,2,1],[29,8,2,1]],
    {rows:[[8,8],[11,12],[15,15]],cols:[[18,21]]});
  let original = MAP.slice();
  C.mapIndex = 0;
  C.mapName = C.MAPS[0].name;
  // tile de chão mais próximo (para zonas/itens nunca caírem dentro de parede)
  function snapFloor(tx, ty) {
    const seen = new Set(), q = [[tx, ty]];
    while (q.length) {
      const [x, y] = q.shift(), k = x + ',' + y;
      if (seen.has(k) || x < 1 || y < 1 || x >= C.MAP_W - 1 || y >= C.MAP_H - 1) continue;
      seen.add(k);
      if (MAP[y][x] !== '#') return [x, y];
      q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    return [1, 1];
  }
  // Troca o mapa ativo NO MESMO array (quem guardou G.MAP continua vendo o mapa certo).
  C.loadMap = function (i) {
    i = ((i | 0) % C.MAPS.length + C.MAPS.length) % C.MAPS.length;
    const def = C.MAPS[i];
    MAP.length = 0; MAP.push(...def.rows);
    original = MAP.slice();
    C.mapIndex = i; C.mapName = def.name;
    C.LANES = def.lanes || { rows: [[11, 12]], cols: [[19, 20]] };
    C.ZONES = def.zones.map(([x, y]) => snapFloor(x, y));
    C.PICKUPS = def.pickups.map(([x, y]) => snapFloor(x, y));
    C.SITES = def.sites.map(([x, y]) => snapFloor(x, y));
    C.BASES = def.bases.map(([x, y]) => snapFloor(x, y));
    C.mapVersion = (C.mapVersion || 0) + 1;
    return def;
  };
  C.canBreak = (tx, ty) => tx > 0 && ty > 0 && tx < C.MAP_W - 1 && ty < C.MAP_H - 1 && original[ty][tx] === '#';
  C.setBroken = function (id, open) {
    const x = id % C.MAP_W, y = Math.floor(id / C.MAP_W);
    if (!C.canBreak(x, y)) return;
    MAP[y] = MAP[y].slice(0, x) + (open ? '.' : '#') + MAP[y].slice(x + 1);
  };
  C.loadMap(0);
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
      if ((bits & B.DASH) && !s.dc && !s.hv) {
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
      const sp = C.SPEED * ((bits & B.AIM) ? 0.55 : 1) * (s.jump > 0 ? 1.25 : 1) * (s.hv ? C.FLAG.slow : 1);
      mx = mx / len * sp * dt; my = my / len * sp * dt;
      if (!C.boxHitsWall(s.x + mx, s.y, C.RADIUS)) s.x += mx;
      if (!C.boxHitsWall(s.x, s.y + my, C.RADIUS)) s.y += my;
    }
    return jumped;
  };
  C.jumpHeight = j => j > 0 ? Math.sin(Math.PI * (1 - j / C.JUMP_TIME)) * 10 : 0;

  return C;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = createGame();
  module.exports.createGame = createGame;
} else window.GAME = createGame();
