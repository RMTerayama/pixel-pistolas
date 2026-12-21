// Pixel Pistolas — personagens no estilo v2 (referência: mockups "modern indie" do pacote HD-2D v2).
// Mudanças em relação ao desenho antigo (personagem-procedural.js), no mesmo quadro 33 x 54:
//  - ombros largos com mangas e o braço de trás caído ao lado do corpo;
//  - cabeça um pouco menor e mais alta, rosto aberto sob o cabelo e o chapéu;
//  - pernas mais compridas (quadril fino), tênis maiores com sola grossa;
//  - sombra chapada em dois tons puxada para o roxo (como a rampa do hd2d.js), dobras de tecido e mechas.
// Não é usado pelo jogo: gera as folhas com  node ferramentas/exportar-personagens.js
'use strict';
const HD = require('../public/hd2d');
const SK = require('../public/skins');
const { slotGrid, SKIN_TONES, HAIR_COLORS, PANTS } = require('./personagem-procedural');
const { GW, GH } = SK;

const RGB = h => HD.hex2rgb(h);
const SHADE = [46, 34, 78], LIGHT = [255, 236, 200];
// cor * a + C * (1 - a) com um só arredondamento: o exportador acha a fórmula exata para os marcadores
const lin = (c, a, alvo, t) => RGB(c).map((v, i) => Math.max(0, Math.min(255, Math.round(v * a * (1 - t) + alvo[i] * t))));
const mix = (a, b, f) => lin(a, 1, RGB(b), f);
const sombra = (c, f = 1) => lin(c, 1 - 0.26 * f, SHADE, 0.2 * f);          // sombra chapada (puxa para o roxo)
const luz = (c, f = 1) => lin(c, 1 + 0.08 * f, LIGHT, 0.3 * f);              // brilho (puxa para o quente)
const LINE = '#2b1d2a', WHITE = '#fffaf0';


function buildSlots(sk, cores, pose) {
  const [, hair, , beard, outfit, pants, acc, hat, shoes, back] = sk;
  const g = slotGrid(GW, GH), { P, D, R, E, RR, L, layer, slot } = g;
  const k = pose.k, f = pose.f | 0;
  const skin = cores.pele, skD = sombra(skin), skL = luz(skin, 0.6);
  const hc = cores.cabelo, hD = sombra(hc), hDD = sombra(hc, 1.8), hL = luz(hc);
  const cl = cores.roupa, clD = sombra(cl), clDD = sombra(cl, 1.7);
  const pc = PANTS[pants], pD = sombra(pc);

  // ---- pose (mesma tabela do desenho antigo, com o braço partindo do ombro novo)
  let by = 0, lean = 0, hdy = 0;
  let near = { dx: 0, lift: 0 }, far = { dx: 0, lift: 0 }, hand = [8, 37], armFront = false;
  switch (k) {
    case 'idle': by = f; hand = [7, 37 + f]; break;
    case 'walk': {
      const s = [[2, -2, 0, 0, 0], [0, 0, 0, 2, -1], [-2, 2, 0, 0, 0], [0, 0, 2, 0, -1]][f];
      near = { dx: s[0], lift: s[2] }; far = { dx: s[1], lift: s[3] }; by = s[4];
      hand = [[10, 36], [7, 37], [4, 35], [7, 37]][f]; break;
    }
    case 'jump': by = -1; near = { dx: 1, lift: 4 }; far = { dx: -1, lift: 3 }; hand = [5, 24]; break;
    case 'fall': near = { dx: 2, lift: 0 }; far = { dx: -2, lift: 1 }; hand = [4, 30]; break;
    case 'dash': lean = 2; by = 1; near = { dx: 4, lift: 0 }; far = { dx: -4, lift: 1 }; hand = [2, 34]; break;
    case 'up': by = -f; hand = [4, 4 - f]; break;
    case 'laugh': by = f; hdy = f ? 0 : -1; hand = [17, 35]; armFront = true; break;
    case 'dance': by = f; lean = f ? 1 : -1; near = { dx: 1, lift: f ? 2 : 0 }; far = { dx: -1, lift: f ? 0 : 2 }; hand = f ? [5, 22] : [11, 38]; break;
    case 'sad': hdy = 2; by = 1; hand = [22, 20]; armFront = true; break;
  }
  const hx = 17 + lean, hy = 14 + by + hdy;       // centro da cabeça
  const tx = 10 + lean, ty = 25 + by;             // canto do tronco (15 x 12)
  const RX = 9.4, RY = 9.6;
  const inHead = (x, y) => ((x - hx) / (RX + 0.35)) ** 2 + ((y - hy) / (RY + 0.35)) ** 2 <= 1;

  // ================= costas
  slot('costas'); layer();
  switch (back) {
    case 1: {                                                                               // capa: abre para baixo, com dobras
      const capa = sombra(cl, 1.2), dobra = sombra(cl, 2);
      const larg = y => 3 + Math.floor((y - ty) / 2.2), fim = 49 + by;
      for (let y = ty + 1; y <= fim; y++) R(tx + 4 - larg(y), y, larg(y) + 2, 1, capa);
      for (let y = ty + 5; y <= fim; y++) { D(tx + 1 - Math.floor((y - ty) / 4), y, dobra); if (y > ty + 9) D(tx - 2 - Math.floor((y - ty) / 2.8), y, dobra); }
      R(tx + 4 - larg(fim), fim, larg(fim) + 2, 1, dobra, D);
      break;
    }
    case 2:                                                                                 // mochila
      RR(tx - 5, ty + 1, 8, 12, 2, '#8a5e34');
      R(tx - 5, ty + 7, 8, 1, '#6e4826', D); for (let y = ty + 2; y < ty + 13; y++) D(tx - 5, y, '#a8794a');
      layer(); RR(tx - 4, ty + 8, 5, 4, 1, '#70492a'); D(tx - 2, ty + 9, '#e0bd5a');
      for (let y = ty + 9; y < ty + 12; y++) D(tx, y, '#5a3a20');
      break;
    case 3:                                                                                 // asas: penas em leque
      for (let i = 0; i < 4; i++) E(tx - 3 - i, ty - 3 + i * 4, 4.4 - i * 0.4, 3, '#f6f6fb');
      layer(); for (let i = 0; i < 4; i++) { D(tx - 6 - i, ty + 1 + i * 4, '#c9cce0'); D(tx - 5 - i, ty + 2 + i * 4, '#c9cce0'); D(tx - 2 - i, ty - 4 + i * 4, '#ffffff'); }
      break;
    case 4:                                                                                 // jetpack (solta fogo no ar)
      RR(tx - 5, ty, 7, 13, 2, '#8e93a3'); for (let y = ty + 1; y < ty + 12; y++) D(tx - 5, y, '#b4b8c6');
      for (let y = ty + 2; y < ty + 12; y++) D(tx, y, '#6a6e80');
      layer(); RR(tx - 4, ty + 3, 4, 3, 1, '#d8473b'); D(tx - 4, ty + 3, '#f07a6a');
      layer(); R(tx - 4, ty + 13, 4, 2, '#3d3d48'); D(tx - 3, ty + 13, '#5a5a68');
      if (k === 'jump' || k === 'fall' || k === 'dash') { layer(); for (const [x, y, c] of [[-4, 15, '#ffe08a'], [-3, 15, '#fff2c0'], [-4, 16, '#ffb347'], [-3, 16, '#ffe08a'], [-4, 17, '#ff7a3d'], [-3, 18, '#ffb347'], [-4, 19, '#ff6a3d']]) D(tx + x, ty + y, c); }
      break;
  }

  // ================= cabelo de trás
  slot('cabeloTras'); layer();
  if (hair === 3) {                                                            // black power: nuvem atrás
    E(hx - 1, hy - 2, 12.5, 11.5, hc);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; D(Math.round(hx - 1 + Math.cos(a) * 10), Math.round(hy - 2 + Math.sin(a) * 9.5), i % 2 ? hD : hL); }
    for (let y = hy - 2; y <= hy + 9; y++) for (let x = hx - 14; x <= hx - 4; x++) if (((x - hx + 1) / 12.5) ** 2 + ((y - hy + 2) / 11.5) ** 2 > 0.72 && (x + y) % 3 === 0) D(x, y, hD);
  }
  if (hair === 5) {                                                                         // rabo de cavalo
    E(hx - 11, hy + 4, 2.8, 7.5, hc); P(hx - 10, hy - 2, hc); P(hx - 11, hy - 1, hc);
    for (let y = hy; y <= hy + 10; y++) { D(hx - 12, y, hL); if (y % 3) D(hx - 10, y, hD); }
    layer(); R(hx - 12, hy - 3, 3, 2, '#d64545'); D(hx - 12, hy - 3, '#f07a7a');
  }
  if (hair === 4) {                                                            // longo: até o meio das costas
    RR(hx - 11, hy - 5, 12, 23, 4, hc);
    for (const [x, n] of [[-11, 1], [-10, 3], [-9, 2], [-8, 4], [-7, 2], [-6, 3], [-5, 1]]) for (let j = 0; j < n; j++) P(hx + x, hy + 17 + j, hc);
    for (let y = hy - 3; y <= hy + 19; y++) { D(hx - 10, y, hL); if ((y + 1) % 4) D(hx - 7, y, hD); if (y > hy + 4 && y % 3) D(hx - 4, y, hD); }
    for (let y = hy + 6; y <= hy + 19; y++) D(hx - 2, y, hDD);
  }

  slot('capuz');
  if (outfit === 4) { layer(); E(hx - 6, hy + 10, 6, 4.5, clD); D(hx - 8, hy + 9, clDD); D(hx - 7, hy + 10, clDD); D(hx - 6, hy + 11, clDD); }   // moletom: capuz caído

  // ================= pernas e pés
  const foot = (x, y, s) => {                       // (x, y) = canto de cima do pé; bico para a direita
    const S = c => s ? sombra(c, 0.8) : RGB(c);
    switch (shoes) {
      case 0:                                                                               // sapato social
        RR(x, y, 8, 3, 1, S('#4a3326')); R(x, y + 2, 8, 1, S('#2a1e18'), D); D(x + 5, y, S('#8a6a54')); D(x + 6, y, S('#7a5a44')); D(x + 2, y, S('#3a281e'));
        break;
      case 3:                                                                               // chinelo (pé de fora)
        RR(x, y + 1, 7, 2, 1, s ? sombra(skin, 0.8) : RGB(skin)); D(x + 6, y + 1, s ? sombra(skin, 1.4) : sombra(skin, 0.6));
        layer(); R(x, y + 2, 8, 1, S('#3a7bd5')); D(x + 7, y + 2, S('#2a5aa0')); D(x + 3, y + 1, S('#3a7bd5')); D(x + 2, y + 1, S('#5a98e8'));
        break;
      case 4: {                                                                             // coturno
        RR(x - 1, y - 4, 6, 6, 1, S('#2a2a33')); RR(x, y - 1, 8, 4, 1, S('#2a2a33'));
        for (let j = y - 3; j < y + 1; j += 2) { D(x + 1, j, S('#7a7a88')); D(x + 2, j + 1, S('#7a7a88')); }
        R(x - 1, y + 2, 9, 1, S('#101016'), D); D(x + 7, y + 2, S('#101016')); D(x + 6, y, S('#4a4a58')); R(x - 1, y - 4, 6, 1, S('#3e3e4a'), D);
        break;
      }
      case 2: {                                                                             // bota de couro
        RR(x - 1, y - 4, 6, 6, 1, S('#7a4e2c')); RR(x, y - 1, 8, 4, 1, S('#7a4e2c'));
        R(x - 1, y - 4, 6, 1, S('#9a6a40'), D); R(x - 1, y + 2, 9, 1, S('#3b2a22'), D); D(x + 7, y + 2, S('#3b2a22'));
        D(x + 3, y - 2, S('#5e3a1e')); D(x + 3, y, S('#5e3a1e')); D(x + 5, y, S('#a87a4c'));
        break;
      }
      default: {                                                                            // tênis (1) e tênis colorido (5)
        const cano = S(shoes === 5 ? cl : '#f2f0ea'), bico = S('#f4f2ec');
        RR(x, y - 1, 7, 3, 1, cano); D(x + 1, y + 1, shoes === 5 ? S(clD) : S('#c9c4b8'));
        layer(); RR(x + 3, y, 5, 2, 1, bico);
        layer(); R(x, y + 2, 8, 1, S('#f6f2e8')); D(x, y + 2, S('#cfc8b8')); D(x + 7, y + 2, S('#cfc8b8'));
        D(x + 2, y - 1, S('#ffffff')); D(x + 3, y, S('#ffffff'));                          // cadarço
        if (shoes === 1) { D(x + 1, y, S(cl)); D(x + 2, y + 1, S(cl)); }
      }
    }
  };
  const leg = (cx, o, tras, sp, sf) => {
    slot(sp); layer();
    const col = tras ? pD : RGB(pc);
    const top = 39 + by, footTop = 50 - o.lift;
    const mx = cx - 2 + Math.round(o.dx / 2), bx = cx - 2 + o.dx;
    R(mx, top, 5, Math.max(2, footTop - top - 1), col);
    R(bx, footTop - 3, 5, 4, col);
    // volume: lado de trás da perna na sombra, dobra do joelho
    for (let y = top + 1; y < footTop; y++) D((y > footTop - 4 ? bx : mx) + 4, y, sombra(col, 0.9));
    if (footTop - top > 6) { D(mx + 1, top + 5, sombra(col, 0.7)); D(mx + 2, top + 6, sombra(col, 0.7)); }
    if (pants === 0) {                                                                      // jeans: desbotado e barra virada
      const claro = mix(col, '#d8e6ff', 0.2);
      for (let y = top + 2; y < footTop - 3; y++) if ((y + cx) % 4) D(mx + 2, y, claro);
      R(bx, footTop, 5, 1, mix(col, '#d8e6ff', 0.28), D);
    } else if (pants === 2 || pants === 4) for (let y = top + 1; y < footTop; y += 2) D(mx + 2, y, sombra(col, 0.5));   // vinco
    else if (pants === 3 && footTop - top > 6) { R(mx, top + 3, 3, 3, sombra(col, 0.6), D); D(mx, top + 3, sombra(col)); }  // bolso
    slot(sf); layer(); foot(bx, footTop + 1, tras);
  };
  leg(14, far, true, 'pernaTras', 'peTras');

  // ================= braço de trás (com manga), caído ao lado do corpo
  const curta = outfit === 0 || outfit === 6 || outfit === 7, regata = outfit === 1;
  const backArm = () => {
    slot('manga'); layer();
    const sx = tx - 1, sy = ty + 2.5, hx2 = hand[0] + lean, hy2 = hand[1] + (k === 'up' || k === 'sad' || k === 'laugh' ? 0 : by);
    const fim = regata ? 0 : curta ? 0.38 : 0.82, mx = sx + (hx2 - sx) * fim, my = sy + (hy2 - sy) * fim;
    const c = armFront ? RGB(cl) : sombra(cl, 0.8);
    if (!regata) {
      L(sx, sy, mx, my, c, 4);
      D(Math.round(mx), Math.round(my), sombra(c, 0.8));
      D(Math.round(mx) - 1, Math.round(my), sombra(c, 0.8));
      if (outfit === 5) D(Math.round(mx), Math.round(my) + 1, '#f2f0ea');                          // punho da camisa
      if (outfit === 6) D(Math.round(sx + (mx - sx) * 0.5), Math.round(sy + (my - sy) * 0.5), mix(c, '#ffffff', 0.55));
    }
    slot('mao'); layer();
    const pele = armFront ? RGB(skin) : sombra(skin, 0.6);
    L(mx, my, hx2, hy2, pele, 3);
    layer(); E(hx2, hy2, 1.9, 1.9, pele); D(Math.round(hx2) + 1, Math.round(hy2) + 1, sombra(pele, 0.8));
  };
  if (!armFront) backArm();

  leg(20, near, false, 'pernaFrente', 'peFrente');

  // ================= quadril e cinto
  slot('quadril');
  layer(); RR(tx + 1, 37 + by, 13, 4, 1, pc); R(tx + 1, 40 + by, 13, 1, pD, D); D(tx + 7, 40 + by, sombra(pc, 1.6)); D(tx + 7, 39 + by, sombra(pc, 1.3));
  layer(); R(tx + 1, 37 + by, 13, 1, '#2e221a'); D(tx + 10, 37 + by, '#e0bd5a'); D(tx + 11, 37 + by, '#a8862e');

  // ================= tronco
  slot('tronco');
  const tronco = (c, d1 = sombra(c), d2 = sombra(c, 1.7)) => {
    layer();
    RR(tx, ty, 15, 13, 3, c);
    if (regata) { layer(); R(tx + 12, ty, 3, 3, skin); for (let y = ty + 1; y <= ty + 4; y++) { P(tx + 15, y, skin); if (y > ty + 1) P(tx + 16, y, skin); } D(tx + 16, ty + 4, skD); layer(); }
    else { for (let y = ty + 1; y <= ty + 4; y++) { P(tx + 15, y, c); if (y > ty + 1) P(tx + 16, y, c); } D(tx + 16, ty + 4, d2); D(tx + 15, ty + 4, d1); }   // manga da frente
    // sombra chapada: lado direito, sob o peito e a barra
    for (let y = ty + 5; y <= ty + 11; y++) { D(tx + 13, y, d1); D(tx + 12, y, d1); if (y > ty + 7) D(tx + 11, y, d1); }
    D(tx + 14, ty + 5, d1); for (let y = ty + 6; y <= ty + 11; y++) D(tx + 14, y, d2);
    D(tx + 4, ty + 7, d1); D(tx + 5, ty + 8, d1); D(tx + 6, ty + 8, d1); D(tx + 9, ty + 9, d1);   // dobras
    R(tx + 1, ty + 12, 13, 1, d2, D);
    for (let x = tx + 2; x <= tx + 6; x++) D(x, ty + 1, luz(c, 0.7));                                 // ombro na luz
  };
  switch (outfit) {
    case 1:                                                                                  // regata: decote fundo, ombros de fora
      tronco(cl);
      layer(); E(tx + 9.5, ty, 3, 2.6, skin, (x, y) => y >= ty); R(tx, ty, 3, 3, skin);
      for (let y = ty + 2; y <= ty + 3; y++) D(tx + 7 + (y - ty - 2), y, clD);
      break;
    case 3:                                                                                  // colete tático sobre a camiseta
      tronco(cl);
      layer(); RR(tx, ty + 1, 15, 12, 2, '#4a5048');
      for (let y = ty + 2; y <= ty + 12; y++) { D(tx + 13, y, '#3a3f38'); D(tx + 12, y, '#3e443c'); D(tx, y, '#5e665a'); }
      R(tx, ty + 12, 15, 1, '#2e322c', D);
      layer(); RR(tx + 2, ty + 6, 4, 4, 1, '#3a3f38'); RR(tx + 8, ty + 6, 4, 4, 1, '#3a3f38');
      D(tx + 2, ty + 6, '#5e665a'); D(tx + 8, ty + 6, '#5e665a'); R(tx + 2, ty + 7, 4, 1, '#2a2e28', D); R(tx + 8, ty + 7, 4, 1, '#2a2e28', D);
      D(tx + 7, ty + 1, cl); D(tx + 7, ty + 2, cl); D(tx + 8, ty + 1, cl);                   // camiseta na gola
      R(tx + 3, ty + 3, 8, 1, '#5e665a', D);
      break;
    case 4:                                                                                  // moletom: bolso canguru e cordão
      tronco(cl);
      layer(); RR(tx + 3, ty + 7, 9, 4, 1, clD); R(tx + 3, ty + 7, 9, 1, sombra(cl, 0.5), D); D(tx + 3, ty + 8, clDD); D(tx + 11, ty + 8, clDD);
      D(tx + 8, ty + 1, '#f0f0f0'); D(tx + 8, ty + 2, '#f0f0f0'); D(tx + 11, ty + 1, '#f0f0f0'); D(tx + 11, ty + 3, '#f0f0f0');
      R(tx + 7, ty, 6, 1, clDD, D);
      break;
    case 6:                                                                                  // listrada
      tronco(cl);
      for (let y = ty + 2; y < ty + 12; y += 3) for (let x = tx; x <= tx + 16; x++) D(x, y, x >= tx + 11 ? mix(sombra(cl), '#ffffff', 0.5) : mix(cl, '#ffffff', 0.6));
      layer(); E(tx + 9.5, ty, 2.4, 1.4, skin, (x, y) => y >= ty);
      break;
    case 7:                                                                                  // havaiana: gola aberta e flores
      tronco(cl);
      for (const [x, y] of [[2, 3], [9, 4], [12, 8], [4, 8], [7, 10], [1, 10], [13, 2]]) { D(tx + x, ty + y, '#ffe08a'); D(tx + x + 1, ty + y, '#ff8fa3'); D(tx + x, ty + y + 1, '#ff8fa3'); D(tx + x - 1, ty + y, '#ff8fa3'); D(tx + x, ty + y - 1, '#ff8fa3'); }
      layer(); for (let y = ty; y <= ty + 3; y++) R(tx + 8 + Math.floor((y - ty) / 2), y, 4 - (y - ty), 1, skin);
      D(tx + 7, ty + 1, clDD); D(tx + 8, ty + 3, clDD); D(tx + 12, ty + 1, clDD);
      break;
    case 2:                                                                                  // jaqueta aberta com camiseta
      tronco(cl);
      layer(); R(tx + 8, ty + 1, 4, 12, '#ecebe6'); for (let y = ty + 2; y <= ty + 12; y++) D(tx + 11, y, '#c9c6bd');
      for (let y = ty + 1; y <= ty + 12; y++) { D(tx + 7, y, clDD); D(tx + 12, y, clDD); }
      D(tx + 8, ty + 1, clD); D(tx + 11, ty + 1, clD);                                       // gola
      D(tx + 3, ty + 8, clDD); D(tx + 4, ty + 8, clDD);                                       // bolso
      break;
    case 5:                                                                                  // terno: lapela, camisa e gravata
      tronco(cl);
      layer(); E(tx + 9.5, ty + 2, 2.6, 4, '#f2f0ea', (x, y) => y >= ty);
      layer(); R(tx + 9, ty + 1, 2, 6, '#b52f2f'); D(tx + 10, ty + 3, '#8a2020'); D(tx + 9, ty + 7, '#7d1b1b'); D(tx + 10, ty + 7, '#7d1b1b');
      for (const [x, y] of [[7, 1], [7, 2], [8, 3], [8, 4], [12, 1], [12, 2], [11, 3], [11, 4]]) D(tx + x, ty + y, clDD);
      D(tx + 9, ty + 9, '#e8e3d3'); D(tx + 9, ty + 11, '#e8e3d3');
      break;
    default:                                                                                 // camiseta: gola redonda
      tronco(cl);
      layer(); E(tx + 9.5, ty, 2.4, 1.4, skin, (x, y) => y >= ty);
      D(tx + 7, ty, clD); D(tx + 12, ty, clD); R(tx + 8, ty + 1, 4, 1, clD, D);
  }
  slot('alca');
  if (back === 2) { layer(); R(tx + 2, ty + 1, 2, 11, '#4a321c'); D(tx + 2, ty + 6, '#c9a24a'); }
  if (back === 4) { layer(); R(tx + 2, ty + 1, 2, 9, '#5a5e6a'); D(tx + 2, ty + 7, '#b4b8c6'); }
  g.ombro = [tx + 10, ty];
  slot('barbaPeito');
  if (beard === 5) {                                                                         // lenhador: barba sobre o peito
    layer(); RR(hx - 4, ty - 2, 11, 7, 3, hc);
    for (let x = hx - 3; x <= hx + 5; x += 2) { D(x, ty + 3, hD); D(x + 1, ty + 4, hD); }
    for (let y = ty - 1; y <= ty + 3; y++) D(hx + 5, y, hD);
  }

  // ================= cabeça
  slot('cabeca');
  layer(); R(hx - 1, hy + 8, 5, 4, skD); D(hx + 3, hy + 10, sombra(skin, 1.5));                         // pescoço
  layer(); E(hx, hy, RX, RY, skin);
  for (let y = hy + 4; y <= hy + 8; y++) for (let x = hx - 8; x <= hx - 3; x++) if (inHead(x, y) && !inHead(x - 1, y + 1)) D(x, y, skD);   // queixo na sombra
  const ey = hy + 2 + (pose.look | 0), closed = k === 'laugh' || k === 'sad';
  slot('olhos');
  for (const ex of [hx - 1, hx + 4]) {
    if (closed) { D(ex, ey + 1, LINE); D(ex + 1, ey + 1, LINE); D(ex - (k === 'sad' ? 0 : 1), ey + 2, LINE); continue; }
    R(ex, ey, 2, 3, LINE, D); D(ex, ey, WHITE); D(ex + 1, ey + 2, '#5a4a6a');
  }
  R(hx - 2, ey - 2, 3, 1, hD, D); R(hx + 4, ey - 2, 3, 1, hD, D);
  slot('cabeca');
  D(hx + 7, hy + 6, mix(skin, '#ff6f6f', 0.3)); D(hx - 3, hy + 6, mix(skin, '#ff6f6f', 0.25));          // bochechas
  D(hx + 2, hy + 5, skD); D(hx + 3, hy + 5, skD);                                                        // nariz
  if (k === 'laugh') { R(hx, hy + 7, 4, 2, '#5a1f28', D); R(hx + 1, hy + 8, 2, 1, '#e0707a', D); }
  else if (k === 'sad') R(hx + 1, hy + 8, 3, 1, '#6a2f2f', D);
  else { R(hx + 1, hy + 8, 3, 1, '#7a3434', D); D(hx, hy + 7, '#7a3434'); D(hx + 4, hy + 7, '#7a3434'); }   // sorriso

  slot('barba');
  const rosto = (x, y) => inHead(x, y);
  switch (beard) {
    case 1: layer(); R(hx, hy + 6, 5, 1, hc); D(hx - 1, hy + 7, hc); D(hx + 5, hy + 7, hc); D(hx + 4, hy + 6, hD); break;          // bigode
    case 2: layer(); R(hx, hy + 6, 5, 1, hc); D(hx + 4, hy + 6, hD);                                                                 // cavanhaque
      layer(); RR(hx, hy + 9, 5, 2, 1, hc); D(hx + 4, hy + 10, hD); D(hx + 1, hy + 9, hL); break;
    case 3: for (let y = hy + 4; y <= hy + 9; y++) for (let x = hx - 7; x <= hx + 8; x++)                                           // por fazer
      if ((x + y) % 2 === 0 && rosto(x, y) && !(y >= hy + 7 && y <= hy + 8 && x >= hx && x <= hx + 4)) D(x, y, sombra(skin, 0.9)); break;
    case 4: case 5: layer(); E(hx + 1, hy + 6, 9.5, 4.6, hc, (x, y) => rosto(x, y) && y >= hy + 4 && x >= hx - 7);                  // cheia
      for (let x = hx - 5; x <= hx + 7; x += 3) D(x, hy + 9, hD); D(hx + 7, hy + 6, hD); D(hx + 7, hy + 7, hD);
      R(hx + 1, hy + 8, 3, 1, '#7a3434', D); R(hx, hy + 6, 5, 1, hD, D); break;
    case 6: layer(); R(hx - 1, hy + 6, 7, 2, hc); D(hx - 2, hy + 8, hc); D(hx + 6, hy + 8, hc); D(hx - 2, hy + 7, hc); D(hx + 6, hy + 7, hc);   // bigodão
      R(hx - 1, hy + 7, 7, 1, hD, D); D(hx, hy + 6, hL); break;
    case 7: layer(); R(hx - 6, hy - 1, 2, 8, hc); D(hx - 6, hy + 6, hD); layer(); R(hx + 7, hy, 2, 5, hc); D(hx + 8, hy + 4, hD); break;          // costeletas
  }

  // ================= cabelo da frente
  slot('cabelo');
  const cap = (front, backY, c = hc) => {
    layer();
    E(hx, hy - 1, RX + 0.9, RY + 0.9, c, (x, y) => {
      const u = Math.max(0, Math.min(1, (x - (hx - 9)) / 4));           // rosto de frente: a linha do cabelo desce só atrás da orelha
      return y <= hy + backY + (front - backY) * u;
    });
  };
  const mechas = (y0, x0, x1) => { for (let x = x0; x <= x1; x += 3) { D(x, y0, hD); D(x + 1, y0 + 1, hD); } };
  const brilho = (y, x0, x1) => { for (let x = x0; x <= x1; x++) D(x, y + (x === x0 || x === x1 ? 1 : 0), hL); };
  switch (hair) {
    case 0: D(hx - 2, hy - 7, luz(skin)); D(hx - 1, hy - 7, luz(skin)); break;                                         // careca
    case 1: cap(-4, 4); for (let i = 0; i < 3; i++) P(hx + 6 + i, hy - 4 + (i === 2 ? 1 : 0), hc); brilho(hy - 8, hx - 4, hx + 1); mechas(hy - 5, hx - 6, hx + 3); break;
    case 2: layer(); RR(hx - 2, hy - 14, 5, 9, 2, hc); for (let y = hy - 13; y < hy - 6; y += 2) D(hx - 1, y, hL);                    // moicano
      for (let y = hy - 12; y < hy - 6; y++) D(hx + 2, y, hD);
      for (let x = hx - 8; x <= hx + 7; x += 2) if (inHead(x, hy - 5) && Math.abs(x - hx) > 2) D(x, hy - 5, sombra(skin, 0.5)); break;
    case 3: cap(-3, 4); brilho(hy - 10, hx - 6, hx); mechas(hy - 6, hx - 7, hx + 4); break;
    case 5: cap(-4, 3); brilho(hy - 8, hx - 4, hx + 1); mechas(hy - 5, hx - 6, hx + 3); break;                         // rabo de cavalo
    case 6: cap(-4, 4); layer(); E(hx + 3, hy - 9, 8, 4, hc, (x, y) => y <= hy - 6 || x > hx + 5);                    // topete
      brilho(hy - 12, hx - 1, hx + 5); for (let x = hx + 4; x <= hx + 9; x += 2) D(x, hy - 7, hD); D(hx + 10, hy - 8, hD); break;
    case 7: cap(-1, 4); layer(); for (let x = hx - 6; x <= hx + 8; x++) if (inHead(x, hy - 1)) P(x, hy - 1 + (x % 3 === 0 ? 1 : 0), hc);     // franja
      for (let x = hx - 5; x <= hx + 7; x += 3) { D(x, hy - 2, hD); D(x, hy - 3, hD); }
      brilho(hy - 8, hx - 4, hx + 1); break;
    case 8: layer(); for (const [dx, dy] of [[-7, -4], [-3, -8], [1, -9], [5, -8], [8, -5], [-9, 0], [-9, 4]]) E(hx + dx, hy + dy, 3.4, 3.4, hc);   // cacheado
      for (const [dx, dy] of [[-8, -5], [-4, -9], [0, -10], [4, -9], [7, -6], [-10, -1], [-10, 3]]) D(hx + dx, hy + dy, hL);
      for (const [dx, dy] of [[-6, -2], [-2, -6], [2, -7], [6, -6], [9, -3], [-8, 2], [-8, 6]]) D(hx + dx, hy + dy, hD); break;
    case 4:                                                                                                              // longo
      cap(-3, 6); P(hx + 7, hy - 3, hc); P(hx + 8, hy - 3, hc); brilho(hy - 8, hx - 4, hx + 1);
      for (const x of [hx - 6, hx - 2, hx + 3]) { D(x, hy - 4, hD); D(x + 1, hy - 3, hD); }
      layer(); for (let y = hy - 4; y <= hy + 9; y++) { P(hx - 6, y, hc); P(hx - 5, y, hc); if (y > hy + 2) P(hx - 7, y, hc); if (y < hy + 3) P(hx - 4, y, hc); }   // mecha sobre a orelha
      for (let y = hy - 2; y <= hy + 9; y += 2) D(hx - 5, y, hD); D(hx - 6, hy + 9, hDD);
      layer(); for (let y = hy - 3; y <= hy + 5; y++) { P(hx + 8, y, hc); if (y < hy + 3) P(hx + 7, y, hc); }               // mecha do outro lado do rosto
      D(hx + 8, hy + 1, hD); D(hx + 8, hy + 3, hD);
      break;
  }
  slot('orelha');
  { layer(); E(hx - 7, hy + 2, 1.6, 2.2, skin); D(hx - 7, hy + 2, skD); D(hx - 8, hy + 1, skL); }

  // ================= chapéu
  slot('chapeu');
  switch (hat) {
    case 1: {                                                                                                            // boné
      cap(-4, -1);
      for (let i = 0; i < 6; i++) D(hx - 1 + i, hy - 10 + Math.floor(i * 1.2), hD);
      D(hx - 1, hy - 11, hDD); D(hx, hy - 11, hDD);
      for (let x = hx - 9; x <= hx + 5; x++) if (inHead(x, hy - 4)) D(x, hy - 4, hD);
      for (let x = hx - 7; x <= hx - 3; x++) D(x, hy - 9, hL);
      layer(); RR(hx + 4, hy - 6, 12, 3, 1, hD); R(hx + 5, hy - 6, 10, 1, hc, D); D(hx + 15, hy - 4, hDD);
      for (let x = hx + 1; x <= hx + 9; x++) if (inHead(x, hy - 3)) D(x, hy - 3, skD);                                // sombra da aba
      break;
    }
    case 2:                                                                                                              // gorro
      cap(-3, 0); for (let x = hx - 7; x <= hx + 5; x += 3) for (let y = hy - 9; y < hy - 4; y += 2) D(x, y, hD);
      layer(); RR(hx - 10, hy - 5, 21, 4, 1, hD); for (let x = hx - 9; x <= hx + 9; x += 2) D(x, hy - 4, hDD); R(hx - 10, hy - 5, 21, 1, hc, D);
      layer(); E(hx, hy - 12, 2.4, 2.2, WHITE); D(hx + 1, hy - 11, '#d8d4e0'); break;
    case 3:                                                                                                              // bandana
      layer(); E(hx, hy - 4, 10.6, 3.2, hc, (x, y) => inHead(x, y + 1)); for (let x = hx - 8; x <= hx + 8; x += 3) D(x, hy - 3, WHITE);
      R(hx - 9, hy - 2, 18, 1, hD, D);
      layer(); L(hx - 9, hy - 4, hx - 14, hy, hc, 2); L(hx - 9, hy - 3, hx - 13, hy + 3, hD, 2); break;
    case 4: {                                                                                                            // coroa
      const o = '#f1c40f', oD = '#c0901a', oL = '#ffe680';
      layer(); R(hx - 7, hy - 11, 15, 4, o);
      for (const x of [hx - 7, hx - 1, hx + 5]) { R(x, hy - 14, 3, 3, o); D(x + 1, hy - 15, oL); D(x + 2, hy - 13, oD); }
      R(hx - 7, hy - 8, 15, 1, oD, D); for (let y = hy - 11; y < hy - 7; y++) D(hx + 7, y, oD); R(hx - 6, hy - 11, 5, 1, oL, D);
      D(hx, hy - 10, '#e74c3c'); D(hx - 5, hy - 10, '#3498db'); D(hx + 5, hy - 10, '#2ecc71'); D(hx, hy - 9, '#a02c20'); break;
    }
    case 5: {                                                                                                            // capacete militar
      const c = '#55663e';
      cap(-2, 1, c); for (let x = hx - 7; x <= hx - 2; x++) D(x, hy - 9, '#7a8c5c'); for (let y = hy - 7; y < hy - 1; y++) D(hx + 8, y, '#3c4a2c');
      D(hx - 3, hy - 6, '#3c4a2c'); D(hx + 3, hy - 8, '#3c4a2c');
      layer(); RR(hx - 11, hy - 3, 23, 2, 1, '#3c4a2c'); R(hx - 10, hy - 3, 21, 1, '#4a5a34', D); break;
    }
    case 6: {                                                                                                            // cartola
      const top = Math.max(0, hy - 15);
      layer(); RR(hx - 6, top, 13, hy - 7 - top, 1, '#22222b'); for (let y = top + 1; y < hy - 9; y++) { D(hx - 5, y, '#3a3a48'); D(hx + 5, y, '#16161c'); }
      layer(); R(hx - 6, hy - 10, 13, 2, cl); R(hx - 6, hy - 9, 13, 1, clD, D);
      layer(); RR(hx - 10, hy - 8, 21, 2, 1, '#22222b'); R(hx - 9, hy - 8, 19, 1, '#3a3a48', D); break;
    }
    case 7: {                                                                                                            // caubói
      const c = '#9a6634', cD = sombra(c), cL = luz(c);
      layer(); RR(hx - 6, Math.max(0, hy - 15), 13, hy - 6 - Math.max(0, hy - 15), 3, c);
      D(hx, Math.max(0, hy - 15), cD); D(hx, Math.max(0, hy - 14), cD);                                                  // vinco da copa
      for (let y = Math.max(0, hy - 13); y < hy - 8; y++) { D(hx - 5, y, cL); D(hx + 5, y, cD); }
      layer(); R(hx - 6, hy - 9, 13, 2, '#4b2f1d'); D(hx + 2, hy - 9, '#c9a24a');
      layer(); RR(hx - 14, hy - 7, 29, 2, 1, '#8a5a2b'); P(hx - 14, hy - 8, '#8a5a2b'); P(hx + 14, hy - 8, '#8a5a2b');
      R(hx - 13, hy - 6, 27, 1, sombra('#8a5a2b'), D);
      for (let x = hx - 5; x <= hx + 8; x++) if (inHead(x, hy - 5)) D(x, hy - 5, skD);                                // sombra da aba
      break;
    }
  }

  // ================= acessório
  slot('acessorio');
  switch (acc) {
    case 1: layer();                                                                                                   // óculos escuros
      RR(hx - 3, ey - 1, 5, 4, 1, '#16161c'); RR(hx + 3, ey - 1, 5, 4, 1, '#16161c'); R(hx + 2, ey - 1, 1, 1, '#16161c');
      R(hx - 3, ey - 1, 11, 1, '#24242c'); R(hx - 7, ey, 4, 1, '#24242c');
      for (const lx of [hx - 2, hx + 4]) { D(lx, ey, '#6a7890'); D(lx + 1, ey + 1, '#3a4252'); D(lx + 2, ey + 1, '#2a3140'); }
      break;
    case 3: for (const ex of [hx - 1, hx + 4]) for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [-1, 1], [-1, 2], [2, 0], [2, 1], [2, 2], [-1, 3], [0, 3], [1, 3], [2, 3]]) D(ex + x, ey + y, '#d4b04a');
      R(hx - 6, ey, 4, 1, '#d4b04a', D); D(hx + 2, ey, '#d4b04a'); D(hx - 2, ey - 1, '#fff0b0'); D(hx + 3, ey - 1, '#fff0b0'); break;
  }
  switch (acc) {
    case 2: layer(); RR(hx + 3, ey - 1, 4, 4, 1, '#16161c'); D(hx + 4, ey, '#3a3a48');                                    // tapa-olho
      L(hx + 3, ey - 1, hx - 8, hy - 3, '#16161c'); break;
    case 4: for (let i = 0; i < 5; i++) D(hx - 3 + i, ey - 3 + i, i % 2 ? '#b04a4a' : '#d07070'); D(hx - 2, ey - 1, '#d07070'); break;   // cicatriz
    case 5: layer(); for (let a = 0; a <= 14; a++) { const ang = Math.PI * (1.02 + a / 14 * 0.96); P(hx + Math.cos(ang) * 10.6, hy - 1 + Math.sin(ang) * 10.6, '#2a2a33'); }   // fone
      layer(); RR(hx - 9, hy - 1, 4, 6, 1, cl); R(hx - 9, hy, 1, 4, luz(cl), D); R(hx - 6, hy, 1, 4, clDD, D); break;
    case 6: layer(); E(hx + 1, hy + 7, 9.5, 3.8, cl, (x, y) => inHead(x, y) && y >= hy + 4 && x >= hx - 7);              // máscara
      R(hx - 2, hy + 6, 8, 1, clD, D); R(hx - 1, hy + 8, 6, 1, clD, D); R(hx - 7, hy + 4, 1, 2, clDD, D); break;
    case 7: D(hx - 7, hy + 4, '#f1c40f'); D(hx - 7, hy + 5, '#ffe680'); D(hx - 8, hy + 5, '#c0901a'); break;               // brinco
  }
  if (armFront) backArm();
  g.ombro = [tx + 10, ty];
  return g;
}

module.exports = { buildSlots, SKIN_TONES, HAIR_COLORS, PANTS };
