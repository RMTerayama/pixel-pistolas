// Código compartilhado entre servidor (Node) e navegador.
// Cliente e servidor rodam EXATAMENTE a mesma física de movimento,
// o que permite a predição no cliente sem divergência.
function createGame() {
  const TILE = 16;
  // mapa ativo: as linhas são trocadas por C.loadMap (sempre o mesmo array)
  const MAP = Array(24).fill('#'.repeat(40));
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
  // Lâminas (tecla F). A faca (0) é a de sempre; as outras vêm nas caixas, substituem a faca
  // até gastar os usos (cada golpe gasta 1) e caem no chão quando o dono morre.
  //   reach/arc: alcance e meia-abertura do golpe; cd: recarga; anim: duração da animação;
  //   hold: segurar F continua cortando (motosserra); tag: rótulo no feed de abates.
  C.BLADES = [
    { name: 'FACA', color: '#c9d3df', damage: 50, reach: 20, arc: 1.05, cd: 0.55, anim: 0.22, tag: 'F' },
    { name: 'CHICOTE', color: '#c98a4b', damage: 34, reach: 46, arc: 0.32, cd: 0.7, anim: 0.26, uses: 18, tag: 'CHICOTE' },
    { name: 'MOTOSSERRA', color: '#ff8a1e', damage: 8, reach: 21, arc: 0.75, cd: 0.1, anim: 0.12, uses: 90, hold: true, tag: 'SERRA' },
    { name: 'ESPADA LONGA', color: '#b8d4ff', damage: 70, reach: 32, arc: 1.55, cd: 0.9, anim: 0.3, uses: 14, tag: 'ESPADA' },
  ];
  C.KNIFE = C.BLADES[0];
  // conquistas bobas (servidor desbloqueia uma vez por nome; o cliente mostra o aviso e a lista no perfil).
  // Só acrescente no fim: o id fica gravado em .dados/estatisticas.json.
  C.CONQUISTAS = [
    { id: 'primeiro-sangue', n: 'PRIMEIRO SANGUE', d: 'Faça o primeiro abate de uma partida' },
    { id: 'chinelada', n: 'CHINELADA DA MÃE', d: 'Abata alguém com o chinelo' },
    { id: 'churrasco', n: 'CHURRASQUEIRO', d: 'Abata alguém com o lança-chamas' },
    { id: 'banho', n: 'BANHO COLETIVO', d: 'Molhe 3 pessoas com uma bexiga só' },
    { id: 'troco', n: 'O TROCO', d: 'Abata quem te abateu' },
    { id: 'regicida', n: 'REGICIDA', d: 'Derrube o rei (quem lidera sozinho)' },
    { id: 'tiro-no-pe', n: 'TIRO NO PÉ', d: 'Morra com a sua própria explosão' },
    { id: 'ceu', n: 'CASTIGO DIVINO', d: 'Morra com uma granada do céu' },
    { id: 'soneca', n: 'SONECA FATAL', d: 'Seja abatido dormindo' },
    { id: 'chapeleiro', n: 'CHAPELEIRO MALUCO', d: 'Roube o chapéu de alguém' },
    { id: 'imparavel', n: 'IMPARÁVEL', d: '5 abates seguidos sem morrer' },
    { id: 'coral', n: 'CORAL DA FIRMA', d: 'Entre num coro de emotes' },
    { id: 'queijo', n: 'QUEIJO SUÍÇO', d: 'Morra 10 vezes numa partida' },
    { id: 'pacifista', n: 'PACIFISTA', d: 'Termine uma partida sem atirar, esfaquear nem jogar granada' },
    { id: 'lanterna', n: 'LANTERNINHA', d: 'Termine em último (3 ou mais jogadores)' },
    { id: 'sobrevivente', n: 'SOBREVIVENTE', d: 'Vença as 10 ondas da horda' },
    { id: 'veterano', n: 'VETERANO', d: 'Jogue 10 partidas' },
  ];
  // emotes (teclas 1–9 ou roda na tecla T). Novos emotes sempre entram no fim.
  // Os três últimos são ícones pixelados (o cliente desenha em vez do texto).
  C.EMOTES = ['GG!', 'KKKKK', 'VEM!', '♪ ♫', 'F', 'VACILOU', 'FOI MAL', 'BORA!', 'CALMA', 'CAVEIRA', 'FOGO', 'CORAÇÃO PARTIDO'];
  // Cores da roupa: fonte única para cliente (skins.js) e servidor (partida.js). Cores novas entram no fim.
  // paleta escolhida para continuar distinguível com daltonismo (protanopia, deuteranopia e, quase sempre, tritanopia)
  // e legível como texto no feed (contraste >= 4,5 sobre o fundo escuro). OLD_COLORS: a de antes, para migrar escolhas salvas.
  C.COLORS = ['#ce5943', '#7aafff', '#3ae191', '#efee24', '#a068b6', '#e4951a', '#26a97d', '#db9cb9', '#ecf0f1', '#698283'];
  C.OLD_COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6fb5', '#ecf0f1', '#95a5a6'];
  C.COLOR_NAMES = ['Vermelho', 'Azul', 'Verde', 'Amarelo', 'Roxo', 'Laranja', 'Turquesa', 'Rosa', 'Branco', 'Cinza'];
  // cor nova, fora da lista, para quando a sala passa de 10 jogadores: ângulo áureo no matiz, sem repetir
  C.corDistinta = function (usadas) {
    const used = usadas instanceof Set ? usadas : new Set(usadas || []);
    for (let i = 1; i <= 360; i++) {
      const h = (i * 137.508) % 360, s = 0.62, l = i % 3 ? 0.52 : 0.64;
      const a = s * Math.min(l, 1 - l), f = n => {
        const k = (n + h / 30) % 12, v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
        return Math.round(v * 255).toString(16).padStart(2, '0');
      };
      const c = '#' + f(0) + f(8) + f(4);
      if (!used.has(c) && !C.COLORS.includes(c)) return c;
    }
    return C.COLORS[Math.floor(Math.random() * C.COLORS.length)];
  };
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
    { name: 'PLASMA', color: '#58f5ff', ammo: 10, damage: 34, delay: 0.4, speed: 285, life: 1.55, spread: 0.1, bounces: 3, pierce: 1 },
    // armas da zoeira (novas armas sempre no fim: salas, caixas e a arma inicial guardam o índice)
    //   slap: faz "tlec" ao quicar; flame: chama curta que atravessa, não solta faísca e queima (C.BURN); mob: dano contra zumbis, se for outro; aimSpread: espalha mesmo mirando;
    //   explode: explode ao bater (power = fração do dano da granada); tag: rótulo no feed de abates.
    { name: 'CHINELO', color: '#ff5fa2', ammo: 5, damage: 40, delay: 0.55, speed: 300, life: 1.6, spread: 0.08, bounces: 3, slap: true, tag: 'CHINELO' },
    { name: 'LANÇA-CHAMAS', color: '#ff7a1a', ammo: 60, damage: 11, mob: 6, delay: 0.06, speed: 190, life: 0.42, spread: 0.45, aimSpread: 0.6, pierce: 3, flame: true, tag: 'FOGO' },
    { name: 'LANÇA-GRANADAS', color: '#9bd34a', ammo: 4, damage: 0, delay: 0.9, speed: 250, life: 0.85, spread: 0.06, explode: true, power: 0.75 },
    //   splash: bexiga d'água, não machuca; estoura empurrando quem estiver perto e deixa uma poça que escorrega (C.SPLASH)
    { name: 'BEXIGA', color: '#4fc3ff', ammo: 6, damage: 0, delay: 0.6, speed: 240, life: 0.85, spread: 0.05, splash: true, tag: 'BEXIGA' },
  ];
  // item de caixa: índice >= 0 é arma de fogo; negativo é lâmina (-1 chicote, -2 motosserra, -3 espada)
  C.itemOf = id => (id < 0 ? C.BLADES[-id] : C.GUNS[id]) || C.GUNS[0];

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
    { id: 'caos', name: 'Eventos do caos' },
    { id: 'chapeu', name: 'Chapéu roubável' },
  ];
  // Cartão SURPRESA da votação (escolha -1): mapa sorteado e uma regra só para a próxima partida.
  //   gun: arma inicial de todos; infinite: essa arma nunca acaba; blade: lâmina ao nascer;
  //   clima: física da partida inteira; mods: modificadores somados aos da sala; caos: ritmo dos eventos.
  //   not: modos em que não sai; armas não saem com o modificador "Só faca". Novas sempre no fim.
  C.SURPRESAS = [
    { id: 'chinelo', name: 'SÓ CHINELO', desc: 'chinelo infinito para todos, sem caixas', color: '#ff5fa2', gun: 10, infinite: true, mods: ['semcaixas'], not: ['corrida'] },
    { id: 'motosserra', name: 'MOTOSSERRA PARA TODOS', desc: 'todo mundo nasce com motosserra', color: '#ff8a1e', blade: 2, not: ['corrida'] },
    { id: 'gelo', name: 'GELO', desc: 'o mapa inteiro escorrega', color: '#8fe3ff', clima: { slip: 3 } },
    { id: 'granadas', name: 'LANÇA-GRANADAS PARA TODOS', desc: 'todo mundo nasce com lança-granadas', color: '#9bd34a', gun: 12, not: ['corrida'] },
    { id: 'caos2', name: 'CAOS DOBRADO', desc: 'eventos do caos duas vezes mais rápidos', color: '#ff5fe0', mods: ['caos'], caos: 2 },
  ];
  C.surprisesFor = game => C.SURPRESAS.map((s, i) => i).filter(i => {
    const s = C.SURPRESAS[i];
    return !(s.not || []).includes(game.mode) && !(s.gun && (game.mods || []).includes('faca'));
  });
  // chapéu roubável: aparece em first s; +1 ponto a cada every s com ele; reach = distância para pegar
  C.HAT = { first: 8, every: 30, reach: 11 };
  C.HAT_MODES = ['ffa', 'times', 'dominio', 'dominio-times'];   // modos que contam pontos ou abates
  // Eventos do caos (modificador "caos"): a cada CAOS_EVERY s, CAOS_WARN s de aviso e CAOS_TIME s de evento.
  // clima: física que muda para todos (ver C.step). Novos eventos sempre no fim (o estado manda o índice).
  C.CAOS_EVERY = 45; C.CAOS_WARN = 3; C.CAOS_TIME = 12; C.SKY = 0.9;
  C.CAOS = [
    { id: 'apagao', name: 'QUEDA DE ENERGIA', desc: 'as luzes vão apagar', color: '#9aa7ff' },
    { id: 'rave', name: 'FESTA RAVE', desc: 'solta o som, DJ!', color: '#ff5fe0', clima: { speed: 1.15 } },
    { id: 'granadas', name: 'CHUVA DE GRANADAS', desc: 'olhe para o chão', color: '#ff7a3d' },
    { id: 'gelo', name: 'PISO ESCORREGADIO', desc: 'cuidado no gelo', color: '#8fe3ff', clima: { slip: 3 } },
    { id: 'mola', name: 'PULO DE MOLA', desc: 'pulos altos e longos', color: '#b8ff6a', clima: { jump: 1.7 } },
    { id: 'cafe', name: 'HORA DO CAFÉ', desc: 'todo mundo ligadão', color: '#d9a066', clima: { speed: 1.35 } },
  ];
  C.modeOf = id => C.MODES.find(m => m.id === id) || C.MODES[0];
  // modificadores que fazem sentido em cada modo (a corrida já define as armas)
  C.modsFor = id => C.MODS.filter(m => (id !== 'corrida' || (m.id !== 'faca' && m.id !== 'semcaixas'))
    && (m.id !== 'chapeu' || C.HAT_MODES.includes(id))).map(m => m.id);
  C.TEAMS = [{ name: 'VERMELHO', color: '#ff5468' }, { name: 'AZUL', color: '#45a6ff' }];
  C.LADDER = [0, 1, 2, 4, 3];          // corrida: pistola, escopeta, SMG, ricochete, precisão... e depois a faca
  C.FLAG = { take: 11, capture: 16, back: 10, slow: 0.8 };

  // ---------- mapas ----------
  // Os mapas são lugares temáticos montados com retângulos [x, y, w, h] numa grade 40x24 de borda fechada.
  //   blocks: paredes no estilo do lugar (cerca, tijolo, rocha...);
  //   props:  objetos [x, y, w, h, tipo] que bloqueiam como parede e que o cliente desenha inteiros (public/temas.js).
  // mirror() copia a metade esquerda para a direita: o vermelho nasce à esquerda e o azul à direita.
  // Nascimentos fixos (SPAWNS). zones/pickups/sites/bases em coordenadas de tile (ajustadas ao chão mais próximo).
  // pickups: curas e, por último, o raio de tiro rápido. bases: vermelho (esquerda) e azul (direita).
  // lanes: pares [primeira, última] de linhas/colunas pintados como caminho (rua, trilho, calçadão...).
  const mirror = list => list.flatMap(([x, y, w, h, ...k]) =>
    40 - x - w === x ? [[x, y, w, h, ...k]] : [[x, y, w, h, ...k], [40 - x - w, y, w, h, ...k]]);
  const SPAWNS = [[2, 2], [12, 2], [27, 2], [37, 2], [2, 21], [12, 21], [27, 21], [37, 21], [2, 12], [37, 12]];
  const SPOTS = {
    zones: [[12, 6], [27, 16], [8, 18], [32, 5]],
    pickups: [[7, 11], [33, 11], [19, 5], [20, 18], [19, 11]],
    bases: [[3, 12], [36, 12]],
    sites: [[6, 6], [15, 11], [24, 9], [31, 7], [8, 15], [14, 18], [22, 15], [32, 16], [18, 7], [28, 11]],
  };
  C.MAPS = [];
  function place(name, theme, { blocks = [], props = [], lanes = { rows: [[11, 12]], cols: [[19, 20]] }, ...spots }) {
    const grid = Array.from({ length: 24 }, (_, y) => Array.from({ length: 40 }, (_, x) =>
      !x || !y || x === 39 || y === 23 ? '#' : '.'));
    for (const [x, y, w, h] of [...blocks, ...props])
      for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) {
        if (SPAWNS.some(([a, b]) => a === i && b === j)) throw new Error(`${name}: obstáculo no nascimento ${i},${j}`);
        grid[j][i] = '#';
      }
    for (const [x, y] of SPAWNS) grid[y][x] = 'S';
    C.MAPS.push({ name, theme, ...SPOTS, ...spots, props, lanes, rows: grid.map(r => r.join('')) });
  }

  // cidade fantasma: rua principal de terra, saloon, delegacia, poço no meio
  place('Velho Oeste', 'west', {
    blocks: mirror([[2, 8, 4, 1], [2, 15, 4, 1], [10, 1, 1, 3], [10, 20, 1, 3]]),
    props: mirror([[4, 3, 5, 3, 'casa'], [4, 17, 5, 3, 'casa'], [17, 3, 6, 3, 'saloon'], [17, 18, 6, 3, 'xerife'],
      [13, 8, 2, 1, 'barris'], [9, 13, 3, 2, 'carroca'], [15, 15, 1, 1, 'cacto'], [7, 10, 1, 1, 'cacto'],
      [14, 5, 1, 1, 'cacto'], [15, 10, 2, 1, 'feno'], [19, 11, 2, 2, 'poco'], [14, 20, 1, 1, 'barris']]),
    lanes: { rows: [[11, 12]], cols: [] },
    zones: [[19, 8], [20, 15], [8, 11], [31, 12]],
    pickups: [[7, 8], [32, 15], [13, 3], [26, 20], [19, 14]],
    sites: [[6, 11], [33, 12], [13, 6], [26, 17], [12, 17], [27, 6], [3, 6], [36, 17], [16, 12], [23, 11]],
  });
  // estação de trem: dois trilhos com vagões parados, plataforma com pilares e bilheteria
  place('Estação', 'station', {
    blocks: mirror([[9, 1, 1, 3], [9, 20, 1, 3], [1, 8, 2, 1], [1, 15, 2, 1]]),
    props: mirror([[4, 5, 7, 2, 'vagao'], [13, 5, 6, 2, 'vagao'], [7, 17, 8, 2, 'vagao'], [17, 17, 6, 2, 'locomotiva'],
      [6, 9, 1, 1, 'pilar'], [6, 14, 1, 1, 'pilar'], [13, 9, 1, 1, 'pilar'], [13, 14, 1, 1, 'pilar'],
      [9, 11, 2, 1, 'banco'], [15, 21, 2, 1, 'banco'], [5, 2, 2, 2, 'banca'], [18, 10, 4, 3, 'bilheteria']]),
    lanes: { rows: [[5, 6], [17, 18]], cols: [] },
    zones: [[19, 14], [20, 8], [10, 13], [29, 10]],
    pickups: [[3, 10], [36, 13], [19, 3], [20, 20], [16, 12]],
    sites: [[4, 12], [35, 11], [11, 3], [28, 20], [15, 8], [24, 15], [10, 15], [29, 8], [4, 20], [35, 3]],
  });
  // praia: mar raso em cima (dá para andar), calçadão embaixo, quiosques, guarda-sóis e coqueiros
  place('Praia', 'beach', {
    blocks: mirror([[15, 2, 2, 1], [1, 6, 2, 2], [3, 10, 2, 1]]),
    props: mirror([[6, 1, 4, 2, 'barco'], [5, 17, 3, 2, 'quiosque'], [18, 17, 4, 2, 'quiosque'], [19, 9, 2, 2, 'torre'],
      [4, 7, 2, 2, 'guardasol'], [10, 10, 2, 2, 'guardasol'], [14, 6, 2, 2, 'guardasol'], [7, 13, 2, 2, 'guardasol'],
      [15, 13, 2, 2, 'guardasol'], [12, 16, 1, 1, 'coqueiro'], [2, 16, 1, 1, 'coqueiro'], [17, 5, 1, 1, 'coqueiro'],
      [10, 6, 1, 1, 'castelo']]),
    lanes: { rows: [[20, 22]], cols: [] },
    sea: 3,
    zones: [[19, 6], [20, 14], [8, 10], [31, 12]],
    pickups: [[3, 14], [36, 9], [19, 2], [20, 19], [19, 12]],
    sites: [[6, 11], [33, 12], [13, 4], [26, 19], [17, 11], [22, 11], [9, 16], [30, 7], [4, 5], [35, 18]],
  });
  // cemitério à noite: capela, cripta, caminhos em cruz, lápides, túmulos e árvores secas
  place('Cemitério', 'cemetery', {
    blocks: mirror([[1, 9, 4, 1], [1, 15, 4, 1], [16, 8, 1, 2], [16, 14, 1, 2]]),
    props: mirror([[17, 2, 6, 4, 'capela'], [17, 18, 6, 3, 'cripta'], [19, 11, 2, 2, 'anjo'],
      [4, 4, 1, 1, 'lapide'], [6, 4, 1, 1, 'lapide'], [8, 4, 1, 1, 'lapide'], [14, 4, 1, 1, 'lapide'],
      [5, 6, 1, 1, 'lapide'], [7, 6, 1, 1, 'lapide'], [4, 18, 1, 1, 'lapide'], [6, 18, 1, 1, 'lapide'],
      [8, 18, 1, 1, 'lapide'], [14, 19, 1, 1, 'lapide'], [11, 9, 2, 1, 'tumulo'], [11, 14, 2, 1, 'tumulo'],
      [7, 16, 2, 1, 'tumulo'], [11, 6, 1, 1, 'arvore'], [9, 12, 1, 1, 'arvore'],
      [14, 17, 1, 1, 'abobora'], [6, 11, 1, 1, 'abobora']]),
    zones: [[19, 8], [20, 15], [8, 13], [31, 10]],
    pickups: [[3, 6], [36, 17], [12, 3], [27, 20], [19, 14]],
    sites: [[5, 12], [34, 11], [10, 3], [29, 20], [14, 11], [25, 12], [11, 18], [28, 5], [3, 20], [36, 3]],
  });
  // porto: contêineres empilhados, guindaste, caixas, tambores e uma avenida de asfalto
  place('Porto', 'port', {
    blocks: mirror([[1, 8, 2, 1], [1, 15, 2, 1], [16, 7, 1, 2], [16, 15, 1, 2]]),
    props: mirror([[3, 3, 5, 2, 'conteiner'], [3, 5, 5, 2, 'conteiner'], [11, 4, 2, 5, 'conteiner'],
      [3, 17, 5, 2, 'conteiner'], [14, 15, 2, 5, 'conteiner'], [8, 9, 4, 2, 'conteiner'], [18, 3, 4, 3, 'guindaste'],
      [17, 18, 6, 2, 'conteiner'], [7, 14, 2, 1, 'caixas'], [15, 10, 1, 1, 'caixas'], [7, 20, 2, 1, 'tambores'],
      [14, 2, 1, 1, 'tambores']]),
    lanes: { rows: [[11, 12]], cols: [] },
    zones: [[19, 8], [20, 15], [5, 12], [34, 11]],
    pickups: [[3, 10], [36, 13], [13, 2], [26, 21], [19, 13]],
    sites: [[6, 12], [33, 11], [9, 3], [30, 20], [14, 12], [25, 11], [10, 16], [29, 7], [4, 20], [35, 2]],
  });
  // parque de diversões: carrossel no centro, roda-gigante, tenda de circo, barracas e xícaras
  place('Parque', 'park', {
    blocks: mirror([[1, 9, 3, 1], [1, 15, 3, 1], [8, 8, 1, 2], [8, 14, 1, 2]]),
    props: mirror([[18, 10, 4, 4, 'carrossel'], [17, 2, 6, 3, 'roda'], [17, 19, 6, 3, 'tenda'],
      [4, 4, 3, 2, 'barraca'], [4, 18, 3, 2, 'barraca'], [12, 4, 3, 2, 'barraca'], [11, 11, 2, 2, 'xicara'],
      [13, 17, 2, 2, 'xicara'], [5, 11, 1, 1, 'balao'], [15, 8, 1, 1, 'balao'], [15, 14, 1, 1, 'lixeira']]),
    zones: [[19, 7], [20, 16], [8, 12], [31, 11]],
    pickups: [[3, 11], [36, 12], [10, 2], [29, 21], [19, 15]],
    sites: [[6, 7], [33, 16], [15, 11], [24, 12], [10, 16], [29, 7], [3, 6], [36, 17], [12, 20], [27, 3]],
  });
  // Mapas criados antes do esquema acima (fazenda e cidade): obstáculos sem espelho e pontos padrão.
  const lane2 = { rows: [[11, 12]], cols: [[19, 20]] };
  place('Fazenda', 'farm', {
    blocks: [[3,9,6,1],[6,10,1,3],[31,14,6,1],[33,11,1,3],[13,4,1,5],[26,15,1,5],
      [15,14,4,1],[21,9,4,1],[10,16,1,4],[29,4,1,4],[16,18,5,1],[19,5,5,1]],
    props: [[4,3,5,4,'celeiro'],[31,17,5,4,'celeiro'],[23,12,2,2,'fardos'],[15,10,2,2,'fardos'],[5,17,3,2,'fardos'],[32,5,3,2,'fardos']],
    lanes: lane2,
  });
  place('Cidade', 'city', {
    props: [[9,8,2,1,'carro'],[29,15,2,1,'carro'],[18,6,1,2,'carro'],[21,16,1,2,'carro'],[14,12,2,1,'carro'],[24,11,2,1,'carro'],[9,15,2,1,'carro'],[29,8,2,1,'carro'],
      [4,3,5,3,'predio'],[31,3,5,3,'predio'],[4,18,5,3,'predio'],[31,18,5,3,'predio'],
      [12,5,5,1,'barreira'],[23,18,5,1,'barreira'],[15,9,3,1,'barreira'],[22,14,3,1,'barreira'],[4,13,4,1,'barreira'],[32,10,4,1,'barreira'],
      [12,13,1,4,'floreira'],[27,7,1,4,'floreira'],[17,16,1,4,'floreira'],[22,4,1,4,'floreira'],[6,8,1,3,'floreira'],[33,13,1,3,'floreira']],
    lanes: {rows:[[8,8],[11,12],[15,15]],cols:[[18,21]]},
  });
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

  // Clima da partida (eventos do caos): muda a física de todos ao mesmo tempo.
  //   slip: escorregar (0 = normal; senão, quanto da velocidade-alvo o boneco alcança por segundo)
  //   jump: pulo de mola (multiplica duração e altura); speed: hora do café (multiplica a velocidade)
  // O servidor manda o clima em state.cl e o cliente aplica antes de prever, para a predição bater.
  C.CLIMA = { slip: 0, jump: 1, speed: 1 };
  // bexiga: raio do estouro, empurrão (px/s no centro), raio e duração da poça, escorregão dentro dela
  C.SPLASH = { r: 34, push: 230, puddle: 20, life: 8, slip: 3 };
  // "Completar com bots": total de jogadores que a sala mantém e os níveis.
  //   reacao: segundos entre ver e atirar; ritmo: vezes o tempo entre tiros da arma; erro: desvio máximo da mira (rad)
  C.BOT_TOTALS = [4, 6];
  C.BOT_LEVELS = [
    { id: 'facil', name: 'Fácil', reacao: 0.8, ritmo: 2.4, erro: 0.26 },
    { id: 'normal', name: 'Normal', reacao: 0.5, ritmo: 1.6, erro: 0.13 },
    { id: 'dificil', name: 'Difícil', reacao: 0.3, ritmo: 1.1, erro: 0.05 },
  ];
  // queimadura do lança-chamas (fogo.js): dura time s depois do último acerto e tira damage a cada every s
  C.BURN = { time: 1.5, every: 0.25, damage: 3 };
  C.puddles = [];                       // [[x, y, raio], ...]: o servidor manda em state.pd
  C.setPuddles = list => { C.puddles = list || []; };
  C.inPuddle = (x, y) => C.puddles.some(([px, py, r]) => (x - px) ** 2 + (y - py) ** 2 < r * r);
  C.clima = { ...C.CLIMA };
  C.climaBase = {};                     // clima da partida inteira (surpresa "gelo"); os eventos somam por cima
  C.setClima = cl => Object.assign(C.clima, C.CLIMA, C.climaBase, cl || {});
  C.climaNormal = () => C.clima.slip === 0 && C.clima.jump === 1 && C.clima.speed === 1;

  // Aplica um comando a um estado {x, y, jump, jcd, dc, vx, vy, kx, ky} (kx, ky = empurrão da bexiga).
  // Retorna true se começou um pulo neste passo.
  C.step = function (s, bits, dt) {
    const B = C.B;
    let jumped = false;
    // A rede transmite centésimos. Recupere o passo inteiro antes de prever o dash.
    const remaining = Math.round((s.dc || 0) / C.STEP);
    s.dc = Math.max(0, remaining - 1) * C.STEP;
    if (s.jump > 0) s.jump = Math.max(0, s.jump - dt);
    if (s.jcd > 0) s.jcd = Math.max(0, s.jcd - dt);
    if ((bits & B.JUMP) && s.jump <= 0 && s.jcd <= 0) { s.jump = C.JUMP_TIME * C.clima.jump; s.jcd = C.JUMP_COOLDOWN; jumped = true; }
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
      const sp = C.SPEED * C.clima.speed * ((bits & B.AIM) ? 0.55 : 1) * (s.jump > 0 ? 1.25 : 1) * (s.hv ? C.FLAG.slow : 1);
      mx = mx / len * sp; my = my / len * sp;
    }
    // velocidade: sem escorregar ela vira a velocidade-alvo na hora (igual a antes); no gelo, aos poucos
    const slip = C.clima.slip || (C.puddles.length && C.inPuddle(s.x, s.y) ? C.SPLASH.slip : 0);
    const k = slip ? 1 - Math.exp(-slip * dt) : 1;
    s.vx = (s.vx || 0) + (mx - (s.vx || 0)) * k;
    s.vy = (s.vy || 0) + (my - (s.vy || 0)) * k;
    if (Math.abs(s.vx) < 0.5 && !mx) s.vx = 0;
    if (Math.abs(s.vy) < 0.5 && !my) s.vy = 0;
    if (s.vx) { if (!C.boxHitsWall(s.x + s.vx * dt, s.y, C.RADIUS)) s.x += s.vx * dt; else s.vx = 0; }
    if (s.vy) { if (!C.boxHitsWall(s.x, s.y + s.vy * dt, C.RADIUS)) s.y += s.vy * dt; else s.vy = 0; }
    // empurrão: soma ao movimento e some rápido
    if (s.kx || s.ky) {
      if (!C.boxHitsWall(s.x + s.kx * dt, s.y, C.RADIUS)) s.x += s.kx * dt; else s.kx = 0;
      if (!C.boxHitsWall(s.x, s.y + s.ky * dt, C.RADIUS)) s.y += s.ky * dt; else s.ky = 0;
      const f = Math.exp(-7 * dt);
      s.kx *= f; s.ky *= f;
      if (Math.hypot(s.kx, s.ky) < 4) s.kx = s.ky = 0;
    }
    return jumped;
  };
  C.jumpHeight = j => {
    const T = C.JUMP_TIME * C.clima.jump;
    return j > 0 && j < T ? Math.sin(Math.PI * (1 - j / T)) * 10 * C.clima.jump : 0;
  };

  return C;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = createGame();
  module.exports.createGame = createGame;
} else window.GAME = createGame();
