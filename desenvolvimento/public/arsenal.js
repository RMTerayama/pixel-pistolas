// Pixel Pistolas — armas HD-2D (Etapa 3): as 14 armas, a faca, as lâminas da caixa e a granada.
//
// Cada arma é uma grade autoral em subpixels (3 por pixel do mundo, como os personagens) apontando
// para a direita, acabada por hd2d.js (luz de cima/esquerda, contorno colorido, AA manual).
// A peça na cor da arma (a mesma do HUD e da caixa) é sempre a parte mais visível.
//   hand(ctx, gun, flip)   — na mão: o game.js já girou o contexto para a mira (e espelhou se flip);
//                            a arma vira um sprite próprio espelhado na vertical, para a luz continuar vindo de cima.
//   blade(ctx, id, x0)     — faca/espada/motosserra deitadas no eixo x a partir de x0 (golpes e costas)
//   ground(ctx, id, x, y, t) — arma solta no chão (sombra, brilho passando)
//   icon(id)               — canvas da arma para HUD, feed de abates e tela inicial
// As grades são puras (rodam no Node: Arsenal.grid(id)).
const Arsenal = (() => {
  const HD = typeof window !== 'undefined' ? window.HD2D : require('./hd2d');
  const SUB = 3, AY = 12;                // linha da mão: y = 0 do mundo fica na linha 12 da grade
  const K = '#2b2a35', M = '#4b5062', S = '#8b94a8', WD = '#8b5a33', WDD = '#5f3b22', GLOW = '#ffffff';
  // largura (px do mundo) de cada arma, a mesma do desenho antigo: o cano termina no mesmo lugar
  const LEN = [6, 8, 6, 11, 7, 10, 6, 9, 7, 8, 5, 9, 8, 4];
  const colorOf = id => {
    const G = typeof window !== 'undefined' ? window.GAME : require('./shared');
    if (typeof id === 'number') return (G.GUNS[id] || G.GUNS[0]).color;
    return { faca: '#c9d3df', chicote: '#c98a4b', serra0: '#ff8a1e', serra1: '#ff8a1e', espada: '#b8d4ff', granada: '#ed5231' }[id] || '#ffffff';
  };

  // desenho de cada arma. g = grade; c = cor da arma. A mão fica em (3, AY).
  // Estilo dos mockups v2: aço com quinas claras, madeira com veio, parafusos, miras e serrilhados;
  // a peça na cor da arma continua sendo a parte mais visível.
  const ST = '#b4bccb', WDL = '#b07a48', SCREW = '#d8c08a';
  const dark = (c, f = 0.55) => HD.mul(HD.hex2rgb(c), f);
  const lite = (c, f = 0.45) => HD.mix(HD.hex2rgb(c), [255, 250, 235], f);
  const grain = (D, pts, c = WDD) => pts.forEach(([x, y]) => D(x, y, c));
  const GUNS = [
    (g, c) => {                                            // 0 PISTOLA (1911 com ferrolho na cor da arma)
      const { R, RR, L, D, layer } = g;
      layer(); L(7, 9, 4, 19, WD, 5); L(8, 10, 5, 19, WD, 3);           // empunhadura de madeira
      grain(D, [[6, 11], [5, 13], [7, 13], [6, 15], [4, 16], [6, 17]]); D(6, 12, SCREW); D(4, 18, SCREW);
      layer(); RR(2, 6, 20, 4, 1, M); R(9, 9, 1, 4, M); R(9, 12, 6, 1, M); R(14, 9, 1, 4, M);   // armação e guarda-mato
      D(11, 10, K); D(12, 11, K);                                        // gatilho
      layer(); RR(1, 2, 22, 5, 1, c);                                   // ferrolho
      for (let x = 3; x < 9; x += 2) { D(x, 3, dark(c)); D(x, 4, dark(c)); }   // serrilhado
      R(13, 3, 5, 1, dark(c, .4), D); D(13, 2, lite(c));                  // janela de ejeção
      R(1, 2, 22, 1, lite(c, .5), D);
      layer(); R(0, 3, 2, 2, K); D(2, 1, K); D(21, 1, K); D(22, 4, K);     // cão, alça e massa de mira, boca
    },
    (g, c) => {                                            // 1 ESCOPETA (pump)
      const { R, RR, L, D, layer } = g;
      layer(); L(1, 11, 9, 7, WD, 6); L(0, 13, 2, 10, WD, 3);           // coronha de madeira
      grain(D, [[2, 11], [4, 10], [6, 9], [3, 12], [7, 8]]); R(0, 10, 2, 4, WDD, D);   // soleira
      layer(); RR(8, 3, 10, 7, 1, M); R(10, 5, 5, 1, K, D); D(9, 4, ST);  // caixa da culatra com janela
      layer(); L(10, 10, 9, 15, K, 3); D(12, 11, K);                     // empunhadura e gatilho
      layer(); R(17, 3, 15, 2, S); R(17, 3, 15, 1, ST, D); D(31, 3, K); D(31, 4, K);   // cano
      layer(); R(17, 6, 12, 2, M); D(28, 6, K);                         // tubo do carregador
      layer(); RR(18, 6, 9, 4, 1, c);                                   // telha na cor da arma
      for (let x = 19; x < 26; x += 2) D(x, 8, dark(c, .65)); R(18, 6, 9, 1, lite(c), D);
      D(29, 2, K);                                                       // massa de mira
    },
    (g, c) => {                                            // 2 SMG (coronha retrátil, pente curvo na cor)
      const { R, RR, L, D, layer } = g;
      layer(); R(0, 4, 4, 1, K); R(0, 4, 1, 6, K); R(0, 9, 3, 1, K);     // coronha de arame
      layer(); L(7, 10, 6, 18, K, 3); D(6, 13, M); D(6, 15, M);          // empunhadura com estrias
      layer(); L(11, 9, 13, 18, c, 4); D(12, 11, lite(c)); D(13, 14, dark(c)); D(13, 16, dark(c));   // pente
      layer(); RR(3, 3, 15, 7, 1, M); R(4, 4, 13, 1, S, D); R(9, 6, 5, 1, K, D);   // caixa com janela
      D(5, 6, c); D(6, 6, c);                                            // seletor na cor da arma
      layer(); R(14, 2, 3, 1, K); R(5, 2, 2, 1, K);                     // alavanca e alça de mira
      layer(); RR(16, 4, 4, 5, 1, K); R(17, 5, 4, 2, S); D(20, 5, K); D(19, 3, K);   // guarda-mão e cano
    },
    (g, c) => {                                            // 3 PRECISÃO (fuzil de ferrolho com luneta)
      const { R, RR, L, D, E, layer } = g;
      layer(); L(1, 10, 10, 7, WD, 6); R(0, 8, 2, 5, WDD);              // coronha de madeira
      grain(D, [[3, 9], [5, 8], [7, 8], [4, 10], [8, 9]]); E(3, 10, 1, 1, WDL, null, D);
      layer(); RR(9, 5, 13, 5, 1, M); L(12, 10, 11, 15, K, 3); R(19, 9, 6, 2, WD); D(14, 11, K);
      layer(); R(21, 6, 18, 2, S); R(21, 6, 18, 1, ST, D);              // cano longo
      layer(); R(37, 5, 4, 4, M); D(40, 6, K); D(40, 7, K); D(38, 5, ST);  // freio de boca
      layer(); R(11, 3, 2, 2, K); R(18, 3, 2, 2, K);                    // anéis da luneta
      layer(); RR(9, 0, 14, 3, 1, c); R(8, 0, 2, 3, dark(c, .6)); R(22, 0, 2, 3, dark(c, .6));   // luneta
      R(10, 0, 11, 1, lite(c), D); D(23, 1, '#bff4ff'); D(22, 1, '#5ec8ff');
      layer(); R(15, 4, 4, 1, ST); D(19, 4, K); E(19, 4, .6, .6, K, null, D);   // ferrolho
    },
    (g, c) => {                                            // 4 RICOCHETE (pistola de ondas)
      const { R, RR, L, D, E, layer } = g;
      layer(); L(6, 10, 5, 17, K, 4); D(5, 13, M); D(5, 15, M);
      layer(); RR(1, 2, 14, 8, 3, c); R(3, 3, 9, 1, lite(c), D); R(3, 8, 10, 1, dark(c, .7), D);
      E(6, 6, 1.6, 1.6, '#ffffff', null, D); E(6, 6, .7, .7, lite(c, .2), null, D);   // núcleo
      layer(); R(13, 5, 9, 3, S); R(13, 5, 9, 1, ST, D); D(21, 6, K);
      for (const x of [14, 17, 20]) { layer(); R(x, 3, 2, 7, M); D(x, 3, ST); D(x + 1, 9, K); }   // bobinas
      D(10, 10, K); D(11, 11, K);
    },
    (g, c) => {                                            // 5 FUZIL (de assalto, pente curvo na cor)
      const { R, RR, L, D, layer } = g;
      layer(); L(0, 9, 8, 7, K, 5); R(0, 7, 1, 5, M); D(3, 8, M);       // coronha
      layer(); L(15, 10, 17, 18, c, 4); D(16, 11, lite(c)); D(17, 15, dark(c)); D(16, 13, dark(c));   // pente
      layer(); RR(7, 3, 12, 7, 1, M); L(10, 10, 9, 16, K, 3); R(11, 5, 4, 1, K, D); D(12, 11, K);
      layer(); RR(18, 4, 7, 5, 1, K); for (let x = 19; x < 25; x += 2) D(x, 5, M);   // guarda-mão ventilado
      layer(); R(24, 5, 7, 2, S); R(24, 5, 7, 1, ST, D); R(26, 3, 1, 2, K); D(30, 5, K); D(30, 6, K);   // cano e massa
      layer(); R(9, 1, 9, 2, K); R(9, 1, 1, 3, K); R(17, 1, 1, 3, K);  // alça de transporte
      D(8, 6, c); D(13, 7, c);
    },
    (g, c) => {                                            // 6 REVÓLVER (tambor na cor da arma)
      const { R, RR, L, D, E, layer } = g;
      layer(); L(5, 9, 2, 17, WD, 5); grain(D, [[4, 11], [3, 13], [5, 12], [2, 15]]); D(4, 13, SCREW);
      layer(); RR(3, 3, 7, 7, 1, M); R(6, 10, 5, 1, M); R(10, 9, 1, 2, M); D(8, 10, K);   // armação e guarda
      layer(); RR(8, 2, 7, 7, 2, c);                                    // tambor
      for (const [x, y] of [[10, 4], [12, 4], [11, 6], [13, 6]]) D(x, y, dark(c, .5));
      R(9, 2, 5, 1, lite(c), D);
      layer(); R(14, 3, 8, 3, S); R(14, 3, 8, 1, ST, D); R(14, 6, 6, 1, M); D(21, 2, K); D(21, 4, K);   // cano com vareta
      layer(); R(2, 1, 2, 2, K); D(4, 2, M);                            // cão
    },
    (g, c) => {                                            // 7 BESTA
      const { R, RR, L, D, layer } = g;
      layer(); L(0, 9, 8, 7, WD, 5); grain(D, [[2, 9], [4, 8], [6, 8]]);
      layer(); RR(6, 5, 22, 4, 1, WD); grain(D, [[10, 6], [15, 7], [20, 6], [24, 7]]); R(6, 5, 22, 1, WDL, D);
      layer(); L(19, 0, 22, 7, M, 3); L(22, 7, 19, 25, M, 3); D(21, 1, ST); D(21, 20, ST);   // arco de aço
      L(19, 1, 11, 6, '#e8dcc0', 1, D); L(11, 7, 19, 24, '#e8dcc0', 1, D);            // corda
      layer(); R(10, 4, 17, 1, c); R(25, 3, 2, 3, c); D(27, 4, GLOW); R(10, 3, 2, 3, lite(c));   // virote com pena
      layer(); L(8, 9, 7, 15, K, 3); D(10, 10, K);
      layer(); R(12, 2, 2, 2, M); D(12, 2, ST);                         // trava
    },
    (g, c) => {                                            // 8 GÊMEAS (duas pistolas)
      const { R, RR, L, D, layer } = g;
      layer(); L(8, 15, 6, 22, K, 3);
      layer(); RR(3, 12, 17, 4, 1, M); RR(3, 11, 18, 3, 1, c); D(20, 12, K);   // a de trás, mais baixa
      for (let x = 5; x < 9; x += 2) D(x, 12, dark(c));
      layer(); L(6, 9, 4, 17, WD, 4); grain(D, [[5, 12], [5, 14], [4, 16]]); D(5, 13, SCREW);
      layer(); RR(1, 4, 19, 4, 1, M); R(9, 8, 1, 3, M); R(9, 10, 5, 1, M); D(11, 9, K);
      layer(); RR(1, 2, 20, 4, 1, c); for (let x = 3; x < 8; x += 2) D(x, 3, dark(c));
      R(12, 3, 4, 1, dark(c, .4), D); R(1, 2, 20, 1, lite(c, .5), D); D(19, 4, K); D(19, 1, K);
    },
    (g, c) => {                                            // 9 PLASMA (casco branco, células brilhando)
      const { R, RR, L, D, E, layer } = g;
      layer(); L(5, 10, 4, 17, M, 4); D(4, 13, K); D(4, 15, K); R(6, 13, 2, 2, c, D);   // cabo com célula
      layer(); RR(0, 3, 19, 8, 3, '#e6ecf5'); R(2, 3, 14, 1, '#ffffff', D); R(1, 9, 17, 1, '#a8b4c8', D);
      layer(); RR(4, 5, 11, 4, 1, c, D); R(5, 6, 8, 1, '#e8ffff', D); D(14, 7, '#e8ffff');   // célula
      for (let x = 2; x < 4; x++) D(x, 7, '#5a6478');                    // respiro
      layer(); R(17, 5, 4, 4, M); R(17, 5, 4, 1, S, D);
      layer(); E(21, 7, 3, 3, M); E(22, 7, 1.6, 1.6, c, null, D); D(22, 6, '#ffffff');   // emissor
      layer(); R(2, 1, 9, 2, K); D(9, 1, c);                            // mira com led
    },
    (g, c) => {                                            // 10 CHINELO (listrado, tira escura)
      const { RR, R, L, D, layer } = g;
      layer(); RR(3, 4, 15, 7, 4, '#5a1838');                            // sola grossa
      layer(); RR(3, 2, 15, 7, 4, c);
      for (const x of [6, 10, 14]) R(x, 3, 1.5, 5, '#ffffff', D);         // listras
      R(4, 2, 12, 1, lite(c, .5), D);
      L(8, 3, 12, 6, '#2a4a8a', 1); L(16, 3, 12, 6, '#2a4a8a', 1); D(12, 6, '#ffe36a'); D(12, 5, '#2a4a8a');   // tira em V
    },
    (g, c) => {                                            // 11 LANÇA-CHAMAS (tanque, manômetro, bico na cor)
      const { R, RR, L, D, E, layer } = g;
      layer(); RR(0, 9, 13, 8, 3, '#c8321e'); R(2, 10, 8, 1, '#ff8a6a', D); R(1, 15, 11, 1, '#8a2014', D);   // tanque
      R(4, 9, 1, 8, '#7a1a10', D); R(9, 9, 1, 8, '#7a1a10', D);          // cintas
      layer(); L(6, 10, 5, 16, WD, 3); D(5, 13, WDD);
      layer(); RR(4, 3, 14, 6, 2, M); R(5, 4, 11, 1, S, D);
      layer(); E(8, 4, 2.4, 2.4, '#e8e4d8'); D(8, 4, K); D(9, 3, '#c0392b');   // manômetro
      layer(); R(17, 4, 9, 3, c); R(17, 4, 9, 1, lite(c), D); R(19, 7, 5, 1, dark(c));   // bico
      layer(); R(25, 3, 3, 5, K); D(26, 4, M); D(26, 6, M);
      layer(); L(14, 9, 22, 8, '#5a5e68', 1); D(22, 8, '#ffd84a');       // piloto
    },
    (g, c) => {                                            // 12 LANÇA-GRANADAS (tambor, cano grosso na cor)
      const { R, RR, L, D, E, layer } = g;
      layer(); L(0, 9, 7, 8, K, 5); R(0, 7, 1, 4, M);
      layer(); E(10, 12, 5, 5, '#4a5a2a'); E(10, 12, 2, 2, '#3b4a22', null, D);   // tambor
      for (const [x, y] of [[8, 9], [13, 10], [7, 14], [12, 15]]) { D(x, y, '#1d2a12'); D(x + 1, y, '#7a8a4a'); }
      layer(); RR(5, 2, 13, 8, 2, M); R(6, 3, 10, 1, S, D); L(8, 10, 7, 15, K, 3);
      layer(); RR(16, 1, 13, 8, 2, c); R(17, 2, 10, 1, lite(c), D); R(27, 2, 2, 6, dark(c), D);   // cano
      for (let x = 19; x < 26; x += 3) R(x, 7, 1, 2, dark(c, .7), D);
      layer(); R(9, 0, 4, 2, K); D(11, 0, '#ff4a3a');                     // mira com ponto vermelho
    },
    (g, c) => {                                            // 13 BEXIGA (balão de água)
      const { E, R, L, D, layer } = g;
      layer(); E(10, 6, 5, 5, c);
      E(11, 8, 3.4, 2.4, dark(c, .8), (x, y) => y >= 8, D);              // água balançando dentro
      D(8, 3, '#e8fbff'); D(9, 3, '#e8fbff'); D(8, 4, '#c8efff'); D(13, 9, '#c8efff');
      layer(); R(3, 6, 3, 2, c); D(2, 5, c); D(2, 8, c);                // nó
    },
  ];
  const BLADES = {
    faca: (g) => {
      const { R, L, D, layer } = g;
      layer(); R(3, 10, 9, 5, '#805539'); for (const x of [5, 7, 9]) D(x, 11, '#5a3a22'); D(6, 13, SCREW); D(10, 13, SCREW);   // cabo
      layer(); R(11, 8, 2, 9, '#555865'); D(11, 8, ST);                   // guarda
      layer(); R(13, 10, 15, 4, '#c9d3df'); L(27, 11, 30, 12, '#c9d3df', 2);   // lâmina
      R(13, 10, 14, 1, '#f5fbff', D); R(15, 12, 9, 1, '#9aa4b4', D);       // fio e canaleta
    },
    espada: (g) => {
      const { R, RR, L, D, E, layer } = g;
      layer(); E(2, 12.5, 2.5, 2.5, '#b8c0cc'); D(1, 11, '#ffffff');      // pomo
      layer(); R(3, 10, 9, 5, '#6a4024'); for (let x = 4; x < 12; x += 2) { D(x, 10, '#3a2214'); D(x + 1, 14, '#3a2214'); D(x, 12, '#8a5a34'); }   // cabo enrolado em couro
      layer(); RR(12, 4, 5, 17, 1, '#b8c0cc'); R(12, 4, 5, 1, '#ffffff', D); D(14, 12, '#c0392b'); D(14, 11, '#ff6a5a');   // guarda de aço com rubi
      layer(); R(17, 10, 64, 6, '#a8b8d0'); L(80, 11, 86, 13, '#a8b8d0', 3);
      R(17, 10, 63, 1, '#f4f8ff', D); R(19, 12, 56, 2, '#7a8ca8', D); R(17, 15, 63, 1, '#6a7a94', D);   // fio, canaleta e quina
      D(72, 11, '#ffffff'); D(73, 10, '#ffffff'); D(71, 10, '#ffffff');    // brilho
    },
    serra0: g => saw(g, 0), serra1: g => saw(g, 1),
    chicote: (g) => {
      const { R, L, D, layer } = g;
      layer(); R(3, 10, 12, 4, '#5a3a22'); for (let x = 4; x < 15; x += 2) D(x, 11, '#c98a4b'); D(3, 12, SCREW);
      layer(); L(15, 12, 19, 13, '#c98a4b', 2); L(19, 13, 23, 12, '#a86a38', 2); D(24, 11, '#e8c08a');
    },
    granada: (g) => {
      const { E, R, D, L, layer } = g;
      layer(); E(9, 13, 7, 8, '#4c6a2c');
      for (const y of [8, 12, 16, 19]) R(3, y, 13, 1, '#34491e', D);       // gomos
      for (const x of [6, 9, 12]) R(x, 7, 1, 14, '#34491e', D);
      D(5, 9, '#a8c87a'); D(6, 8, '#a8c87a'); D(5, 10, '#86a85a');
      layer(); R(6, 3, 6, 3, '#8b94a8'); R(6, 3, 6, 1, ST, D);            // cabeça
      layer(); L(11, 1, 14, 9, '#8b94a8', 2);                             // alavanca
      layer(); E(4, 3, 2, 2, '#d8c08a', (x, y) => Math.hypot(x - 4, y - 3) > 1, D);   // argola do pino
    },
  };
  function saw(g, run) {
    const { R, RR, D, E, layer } = g;
    layer(); RR(0, 3, 24, 18, 3, '#ff8a1e'); R(2, 5, 12, 2, '#ffd08a', D); R(1, 18, 22, 2, '#b85a10', D);   // motor
    for (let y = 9; y < 16; y += 2) R(15, y, 7, 1, '#2a1a0c', D);         // aletas do motor
    E(7, 12, 3, 3, '#3a2a1a', null, D); E(7, 12, 1.5, 1.5, '#8a8a90', null, D);   // arranque
    layer(); R(3, 0, 12, 3, '#2a1a0c'); R(3, 0, 1, 5, '#2a1a0c'); R(14, 0, 1, 5, '#2a1a0c');   // alça
    layer(); RR(24, 7, 36, 10, 4, '#3d3f4a');                           // sabre
    layer(); RR(25, 9, 33, 6, 3, '#b9c0cc'); R(26, 9, 30, 1, '#e8ecf2', D); D(56, 12, '#8a909c');
    for (let x = 25 + run * 2; x < 58; x += 4) { D(x, 7, '#1b1c22'); D(x + 1, 6, '#8a909c'); D(x + 1, 16, '#1b1c22'); D(x, 17, '#8a909c'); }   // dentes da corrente correndo
  }

  // tamanho da grade (subpixels) de cada peça
  const size = id => typeof id === 'number' ? [(LEN[id] + 7) * SUB, 27]
    : { faca: [32, 24], espada: [90, 24], serra0: [62, 24], serra1: [62, 24], chicote: [26, 24], granada: [19, 24] }[id];

  // grade pronta (pura). vflip: espelhada de cima para baixo antes da luz (arma apontando para a esquerda).
  function grid(id, vflip = false) {
    const [w, h] = size(id);
    const g = HD.grid(w, h);
    if (typeof id === 'number') (GUNS[id] || GUNS[0])(g, colorOf(id));
    else BLADES[id](g);
    if (!vflip) return g;
    const out = { w, h, px: new Array(w * h), reg: new Int16Array(w * h), det: new Uint8Array(w * h) };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = y * w + x, b = (h - 1 - y) * w + x;
      out.px[a] = g.px[b]; out.reg[a] = g.reg[b]; out.det[a] = g.det[b];
    }
    return out;
  }

  // ---------- navegador ----------
  const cache = new Map();
  function sprite(id, vflip) {
    const key = id + (vflip ? 'v' : '');
    let c = cache.get(key);
    if (c) return c;
    const out = HD.finish(HD.volume(grid(id, vflip)));
    c = document.createElement('canvas'); c.width = out.w; c.height = out.h;
    const cx = c.getContext('2d'), img = cx.createImageData(out.w, out.h);
    img.data.set(out.data); cx.putImageData(img, 0, 0);
    cache.set(key, c);
    return c;
  }
  // a grade começa em x = 4 do mundo (o "4" do desenho antigo) e a linha AY é o y = 0 (mão)
  function at(ctx, c, x0, vflip) {
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    const top = vflip ? (AY + 1) / SUB - c.height / SUB + 1 / SUB : -(AY + 1) / SUB;
    ctx.drawImage(c, x0 - 1 / SUB, top, c.width / SUB, c.height / SUB);
    ctx.imageSmoothingEnabled = prev;
  }
  function hand(ctx, gun, flip) {
    if (flip) { ctx.save(); ctx.scale(1, -1); }
    at(ctx, sprite(gun || 0, flip), 4, flip);
    if (gun === 11) {                                      // chama-piloto piscando na ponta
      const x = 4 + (LEN[11] + 1), y = (flip ? 1 : -1) * 0.7;
      ctx.fillStyle = Math.sin(performance.now() / 50) > 0 ? '#ffd84a' : '#4fa8ff';
      ctx.fillRect(x, y - 1 / 3, 2 / 3, 2 / 3);
    }
    if (flip) ctx.restore();
  }
  // ---------- clarão do tiro: [comprimento, largura, pétalas laterais, cor] em subpixels; null = arma sem fogo
  const CLARAO = [[17, 5, 0.4], [30, 13, 0.75], [16, 5, 0.45], [38, 5, 0.5], [18, 6, 0.4, '#bc9bff'], [25, 6, 0.5], [26, 8, 0.6], null, [17, 5, 0.4], [18, 9, 0.6, '#58f5ff'], null, null, [20, 11, 0.5], null];
  const RECUO = [2, 4, 1.4, 4.4, 2.2, 1.9, 3.6, 1.6, 1.8, 2.2, 1, 0.5, 3.8, 1];     // coice (pixels do mundo)
  const CLARAO_T = 0.075, FOGO = ['#d8401c', '#ff8a1e', '#ffc83a', '#fff08a', '#ffffff'];
  const ondeSai = new Map();                                // ponta do cano na grade: última coluna desenhada
  function ponta(gun) {
    let r = ondeSai.get(gun);
    if (!r) {
      const g = grid(gun), [w, h] = size(gun); let x = w - 1, ys = [];
      for (; x > 0 && !ys.length; x--) for (let y = 0; y < h; y++) if (g.px[y * w + x]) ys.push(y);
      ondeSai.set(gun, r = [4 + (x + 2) / SUB, ys.length ? (ys.reduce((a, b) => a + b, 0) / ys.length - AY + 0.5) / SUB : 0]);
    }
    return r;
  }
  // grade pura do clarão: quadro 0 = estouro, 1 = aberto, 2 = restos
  function fogo(gun, quadro) {
    const def = CLARAO[gun]; if (!def) return null;
    const [L, B, lateral, cor] = def, tons = cor ? [...HD.tons(cor).slice(1, 4), [255, 255, 255], [255, 255, 255]] : FOGO.map(HD.hex2rgb);
    const w = L + 6, h = B * 2 + 15, my = h >> 1, px = new Array(w * h).fill(null), k = [0.75, 1, 0.8][quadro], ab = [0.8, 1, 0.6][quadro];
    const petala = (x, y, a, comp, larg) => {               // quanto o ponto está dentro da labareda (1 = miolo)
      const u = (x * Math.cos(a) + y * Math.sin(a)) / comp, v = Math.abs(-x * Math.sin(a) + y * Math.cos(a));
      if (u < -0.12 || u > 1) return 0;
      return 1 - v / (larg * Math.sin(Math.PI * Math.min(1, Math.max(0.12, u + 0.12)) ** 0.62) + 0.01) - u * 0.25;
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = x - 3, Y = y - my, dente = Math.sin(x * 2.3 + y * 1.7 + quadro * 2) * 0.12;
      let v = petala(X, Y, 0, L * k, B * ab);
      for (const a of [-0.62, 0.62]) v = Math.max(v, petala(X, Y, a, L * lateral * k, B * 0.5 * ab));
      if (gun === 3 || gun === 5) for (const a of [-1.5, 1.5]) v = Math.max(v, petala(X - 1, Y, a, 6 * k, 2.4));   // freio de boca
      if (v > 0) v += dente - (quadro === 2 ? 0.28 + (X < L * 0.3 ? 0.3 : 0) : 0);
      if (v > 0) px[y * w + x] = tons[v > 0.62 ? 4 : v > 0.42 ? 3 : v > 0.24 ? 2 : v > 0.1 ? 1 : 0];
    }
    return { w, h, my, px };
  }
  const fogos = new Map();
  // no referencial da mira; idade em segundos desde o tiro
  function clarao(ctx, gun, idade, flip, leve) {
    if (!CLARAO[gun] || idade < 0 || idade >= CLARAO_T) return;
    const quadro = leve ? 2 : Math.floor(idade / CLARAO_T * 3), key = gun * 3 + quadro;
    let c = fogos.get(key);
    if (!c) {
      const g = fogo(gun, quadro);
      c = document.createElement('canvas'); c.width = g.w; c.height = g.h; c.my = g.my;
      const x = c.getContext('2d');
      g.px.forEach((v, i) => { if (v) { x.fillStyle = `rgb(${v.map(Math.round).join(',')})`; x.fillRect(i % g.w, (i / g.w) | 0, 1, 1); } });
      fogos.set(key, c);
    }
    const [x, y] = ponta(gun), prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, x - 3 / SUB, y - (c.my + 0.5) / SUB, c.width / SUB, c.height / SUB);
    ctx.imageSmoothingEnabled = prev;
  }

  // ---------- recarga da pistola (u de 0 a 1): levanta o cano, o pente cai, entra outro e o ferrolho volta
  function recarga(u) {
    const e = (a, b) => Math.max(0, Math.min(1, (u - a) / (b - a)));
    const volta = e(0.78, 0.86) * (1 - e(0.86, 0.94));
    return { giro: -0.65 * e(0, 0.14) * (1 - e(0.72, 0.8)) + 0.12 * volta, dx: -1.8 * volta, dy: 0.7 * (e(0.64, 0.68) - e(0.68, 0.76)) * -1,
      pente: u > 0.14 && u < 0.4 ? { y: e(0.14, 0.4) ** 2 * 11, mao: false, alfa: 1 - e(0.3, 0.4) } : u > 0.44 && u < 0.72 ? { y: 5 * (1 - e(0.44, 0.64)), mao: true, alfa: 1 } : null };
  }
  function pente(ctx, q, tom) {
    if (!q) return;
    const ga = ctx.globalAlpha, y = 2 + Math.round(q.y * 3) / 3, u = 1 / 3; ctx.globalAlpha = ga * q.alfa;
    ctx.fillStyle = '#1b1020'; ctx.fillRect(5, y, 2 + u, 4);
    ctx.fillStyle = '#8b94a8'; ctx.fillRect(5 + u, y + u, 1 + 2 * u, 3 + u); ctx.fillStyle = '#d5dbe8'; ctx.fillRect(5 + u, y + u, u, 3);
    ctx.fillStyle = '#ffd45a'; ctx.fillRect(5 + 2 * u, y, 1, u);
    if (q.mao) {                                              // punho arredondado segurando o pente
      const b = y + 2 + u;
      ctx.fillStyle = '#2b1d2a'; ctx.fillRect(5, b - u, 2 + u, 3 + 2 * u); ctx.fillRect(4 + u, b + u, 3 + 2 * u, 2 + u); ctx.fillRect(4 + 2 * u, b, 3, 3);
      ctx.fillStyle = tom; ctx.fillRect(5, b, 2 + u, 3); ctx.fillRect(4 + 2 * u, b + u, 3, 2 + u);
      ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(5, b + u, 1, u); ctx.fillStyle = 'rgba(60,20,40,.35)'; ctx.fillRect(5, b + 2 + 2 * u, 2 + u, u);
    }
    ctx.globalAlpha = ga;
  }
  // lâminas: x0 = onde começa o cabo (mesma convenção do desenho antigo); o golpe gira o contexto
  function blade(ctx, id, x0 = 5, flip = false) {
    if (id === 'serra') id = 'serra' + (Math.floor(performance.now() / 40) % 2);
    const c = sprite(id, flip);
    if (flip) { ctx.save(); ctx.scale(1, -1); }
    at(ctx, c, x0 - 1, flip);
    if (flip) ctx.restore();
  }
  // arma solta no chão: deitada, com sombra e um brilho passando de tempos em tempos
  function ground(ctx, id, x, y, t) {
    const c = sprite(id, false), w = c.width / SUB;
    HD.shadow(ctx, x, y + 3, w / 2 + 1, 0);
    const bob = Math.round(Math.sin(t * 3 + x) * 0.6 * SUB) / SUB;
    ctx.save(); ctx.translate(x - w / 2 - 3, y - 1 + bob); at(ctx, c, 4, false); ctx.restore();
    const k = (t * 0.6 + x * 0.01) % 1;                    // reflexo correndo pela arma
    if (k < 0.3) {
      const sx = x - w / 2 + w * (k / 0.3);
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.fillRect(Math.round(sx * 3) / 3, y - 4 + bob, 1 / 3, 3); ctx.fillRect(Math.round(sx * 3) / 3 + 1 / 3, y - 4 + bob, 1 / 3, 1);
    }
  }
  // canvas pronto (sem espelho) para o HUD, o feed e a tela inicial
  const icon = id => sprite(id, false);
  // caixa do desenho (sem o espaço vazio da grade), em pixels do sprite: [x0, y0, largura, altura]
  const boxes = new Map();
  function bbox(id) {
    let b = boxes.get(id);
    if (b) return b;
    const out = HD.finish(grid(id));
    let x0 = out.w, y0 = out.h, x1 = -1, y1 = -1;
    for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) if (out.data[(y * out.w + x) * 4 + 3]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    b = x1 < 0 ? [0, 0, out.w, out.h] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
    boxes.set(id, b);
    return b;
  }
  // largura do desenho em pixels do mundo (escala s)
  const widthOf = (id, s = 1) => bbox(id)[2] / SUB * s;
  // ícone com o desenho centralizado em (x, y), escala s (1 = tamanho do mundo)
  function drawIcon(ctx, id, x, y, s = 1) {
    const c = icon(id), [bx, by, bw, bh] = bbox(id), k = s / SUB;
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, bx, by, bw, bh, Math.round((x - bw * k / 2) * SUB) / SUB, Math.round((y - bh * k / 2) * SUB) / SUB, bw * k, bh * k);
    ctx.imageSmoothingEnabled = prev;
    return bw * k;
  }
  // imagem (data URL) para a tela inicial; '' sem canvas de verdade
  function url(id) {
    try {
      const [x0, y0, w, h] = bbox(id);                      // recorta o espaço vazio em volta do desenho
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(icon(id), -x0, -y0);
      return c.toDataURL('image/png') || '';
    } catch { return ''; }
  }

  return { CLARAO, CLARAO_T, RECUO, ponta, fogo, clarao, recarga, pente, SUB, AY, LEN, grid, size, bbox, widthOf, hand, blade, ground, icon, drawIcon, url, colorOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Arsenal;
else window.Arsenal = Arsenal;
