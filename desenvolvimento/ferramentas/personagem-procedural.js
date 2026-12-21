// Pixel Pistolas — desenho procedural dos personagens (o código de antes das folhas PNG), separado em camadas.
// Não é usado pelo jogo: serve só para gerar as folhas iniciais (ferramentas/exportar-personagens.js) e para
// conferir que a montagem por PNG reproduz o desenho antigo. As cores de pele, cabelo e roupa entram prontas.
'use strict';
const HD = require('../public/hd2d');
const SK = require('../public/skins');
const { GW, GH } = SK;
const SKIN_TONES = ['#ffdcb8', '#f2c79a', '#e0a878', '#c18555', '#9a6238', '#6e4326', '#4a2c19'];
const HAIR_COLORS = ['#1d1a1c', '#4b2f1d', '#8a5a2b', '#e3c26b', '#c4532c', '#dedede', '#3a7bd5', '#e06aa8', '#4fbf62', '#8c52d9'];
const PANTS = ['#2f4a7a', '#1f1f27', '#8c7a52', '#4b5a37', '#e4e4e4', '#6b2a2a', '#3d3d48'];
const LINE = '#2b1d2a', WHITE = '#fffaf0';
const RGB = h => HD.hex2rgb(h);
const sh = (h, f) => { const [r, g, b] = RGB(h); const c = v => Math.max(0, Math.min(255, Math.round(v * f))); return [c(r), c(g), c(b)]; };
const tint = (h, f) => sh(h, f);
const blend = (a, b, f) => HD.mix(RGB(a), RGB(b), f);

// Grade com camadas: cada slot(nome) passa a pintar num quadro próprio (cor + "detalhe" por pixel).
// P = pixel de material (recebe luz no acabamento), D = detalhe (cor exata).
function slotGrid(w, h) {
  const slots = new Map();
  let cur = null, lay = 0;                // lay = número da peça (cada layer() começa uma peça com luz própria)
  // det: 0 = material, 1 = detalhe pintado sobre material desta mesma camada, 2 = detalhe solto
  const slot = name => { if (!slots.has(name)) slots.set(name, { px: new Array(w * h).fill(null), det: new Uint8Array(w * h), lay: new Int32Array(w * h) }); cur = slots.get(name); };
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const P = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (!inside(x, y) || !c) return; const i = y * w + x; cur.px[i] = RGB(c); cur.det[i] = 0; cur.lay[i] = lay; };
  const D = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (!inside(x, y) || !c) return; const i = y * w + x; cur.det[i] = cur.px[i] && cur.det[i] < 2 ? 1 : 2; cur.px[i] = RGB(c); if (cur.det[i] === 2) cur.lay[i] = lay; };
  const base = HD.grid(w, h);          // reaproveita as formas (R, E, RR, L) trocando só o pincel
  const R = (x, y, ww, hh, c, f = P) => base.R(x, y, ww, hh, c, f);
  const E = (cx, cy, rx, ry, c, keep, f = P) => base.E(cx, cy, rx, ry, c, keep, f);
  const RR = (x, y, ww, hh, r, c, f = P) => base.RR(x, y, ww, hh, r, c, f);
  const L = (x0, y0, x1, y1, c, thick = 1, f = P) => base.L(x0, y0, x1, y1, c, thick, f);
  return { w, h, slots, P, D, R, E, RR, L, layer: () => { lay++; }, slot };
}

function buildSlots(sk, cores, pose) {
  const [tone, hair, hcol, beard, outfit, pants, acc, hat, shoes, back] = sk;
  const g = slotGrid(GW, GH), { P, D, R, E, RR, L, layer, slot } = g;
  const k = pose.k, f = pose.f | 0, look = pose.look | 0;
  const skin = cores.pele, skD = tint(skin, 0.8);
  const hc = cores.cabelo, hD = tint(hc, 0.72), hL = blend(hc, '#fff4dc', 0.35);
  const cl = cores.roupa, clD = tint(cl, 0.72), clL = blend(cl, '#ffffff', 0.25);
  const pc = PANTS[pants], pD = tint(pc, 0.7);

  // ---- pose: deslocamentos do tronco, cabeça, pernas e do braço de trás
  let by = 0, lean = 0, hdy = 0;
  let near = { dx: 0, lift: 0 }, far = { dx: 0, lift: 0 }, hand = [9, 41], armFront = false;
  switch (k) {
    case 'idle': by = f; hand = [9, 41 + f]; break;
    case 'walk': {
      const s = [[2, -2, 0, 0, 0], [0, 0, 0, 2, -1], [-2, 2, 0, 0, 0], [0, 0, 2, 0, -1]][f];
      near = { dx: s[0], lift: s[2] }; far = { dx: s[1], lift: s[3] }; by = s[4];
      hand = [[11, 40], [9, 40], [6, 40], [9, 40]][f]; break;
    }
    case 'jump': by = -1; near = { dx: 1, lift: 4 }; far = { dx: -1, lift: 3 }; hand = [7, 28]; break;
    case 'fall': near = { dx: 2, lift: 0 }; far = { dx: -2, lift: 1 }; hand = [5, 33]; break;
    case 'dash': lean = 2; by = 1; near = { dx: 4, lift: 0 }; far = { dx: -4, lift: 1 }; hand = [3, 38]; break;
    case 'up': by = -f; hand = [4, 7 - f]; break;
    case 'laugh': by = f; hdy = f ? 0 : -1; hand = [17, 38]; armFront = true; break;
    case 'dance': by = f; lean = f ? 1 : -1; near = { dx: 1, lift: f ? 2 : 0 }; far = { dx: -1, lift: f ? 0 : 2 }; hand = f ? [6, 25] : [11, 42]; break;
    case 'sad': hdy = 2; by = 1; hand = [23, 24]; armFront = true; break;
  }
  const hx = 17 + lean, hy = 16 + by + hdy;       // centro da cabeça
  const tx = 10 + lean, ty = 28 + by;             // canto do tronco (15 x 14)
  const inHead = (x, y) => ((x - hx) / 10.35) ** 2 + ((y - hy) / 9.85) ** 2 <= 1;

  slot('costas');
  // ---- costas (atrás de tudo; o personagem olha para a direita, então ficam à esquerda)
  layer();
  switch (back) {
    case 1: { // capa que abre para baixo
      const cape = tint(cl, 0.55);
      for (let y = ty + 1; y <= 47; y++) { const w = 3 + Math.floor((y - ty) / 3); R(tx + 2 - w, y, w + 2, 1, cape); }
      layer(); for (let y = ty + 4; y <= 46; y += 4) D(tx + 1 - Math.floor((y - ty) / 3), y, tint(cl, 0.42));
      break;
    }
    case 2: RR(tx - 5, ty + 1, 8, 12, 2, '#7a5430'); layer(); RR(tx - 4, ty + 6, 5, 4, 1, '#62401f'); D(tx - 2, ty + 7, '#e0bd5a'); break;   // mochila
    case 3: { // asas
      for (let i = 0; i < 4; i++) { E(tx - 4 - i, ty - 2 + i * 4, 4.2 - i * 0.4, 3, '#f6f6fb'); }
      layer(); for (let i = 0; i < 4; i++) D(tx - 6 - i, ty + 1 + i * 4, '#cdd0e0');
      break;
    }
    case 4: { // jetpack (solta fogo no ar)
      RR(tx - 5, ty, 7, 13, 2, '#8e93a3'); layer(); RR(tx - 4, ty + 3, 4, 3, 1, '#d8473b'); layer(); R(tx - 4, ty + 13, 4, 2, '#3d3d48');
      if (k === 'jump' || k === 'fall' || k === 'dash') { layer(); for (const [x, y, c] of [[-4, 15, '#ffe08a'], [-3, 15, '#ffb347'], [-4, 16, '#ff7a3d'], [-3, 17, '#ffb347'], [-4, 18, '#ff6a3d']]) D(tx + x, ty + y, c); }
      break;
    }
  }
  slot('cabeloTras');
  // ---- cabelo de trás (longo, rabo, black power) fica atrás do tronco
  layer();
  if (hair === 3) E(hx - 1, hy - 3, 13.5, 12, hc);
  if (hair === 4) { RR(hx - 12, hy - 4, 10, 25, 4, hc); layer(); for (let y = hy; y < hy + 18; y += 3) D(hx - 9, y, hD); }
  if (hair === 5) { E(hx - 12, hy + 5, 3, 8, hc); layer(); R(hx - 12, hy - 2, 3, 2, '#d64545'); }
  slot('capuz');
  // moletom: capuz caído atrás da cabeça
  if (outfit === 4) { layer(); E(hx - 7, hy + 9, 6, 5, clD); }

  // ---- perna e pé de trás (mais escuros)
  const leg = (cx, o, col, shoeTint, sp, sf) => {
    slot(sp); layer();
    const top = 42 + by, footTop = 50 - o.lift;
    R(cx - 2 + Math.round(o.dx / 2), top, 5, Math.max(2, footTop - top + 1), col);
    R(cx - 2 + o.dx, footTop - 2, 5, 3, col);
    slot(sf); layer(); foot(cx - 2 + o.dx, footTop + 1, shoeTint);
  };
  const foot = (x, y, f) => {         // (x, y) = canto de cima do pé; 7 x 3, bico para a direita
    const S = c => f === 1 ? c : tint(c, f);
    switch (shoes) {
      case 1: RR(x, y, 7, 3, 1, S('#f2f2f2')); layer(); R(x, y + 2, 7, 1, S('#a2a2b0'), D); D(x + 2, y, S(cl)); D(x + 3, y + 1, S(cl)); break;   // tênis
      case 2: RR(x - 1, y - 4, 6, 5, 1, S('#6b4428')); RR(x, y, 7, 3, 1, S('#6b4428')); layer(); R(x, y + 2, 7, 1, S('#3b2a22'), D); break;     // bota
      case 3: RR(x, y + 1, 7, 2, 1, S(skin)); layer(); R(x, y + 2, 7, 1, S('#3a7bd5'), D); D(x + 3, y + 1, S('#3a7bd5')); break;               // chinelo
      case 4: RR(x - 1, y - 4, 6, 5, 1, S('#25252e')); RR(x, y, 7, 3, 1, S('#25252e')); layer(); for (let j = y - 3; j < y; j += 2) D(x + 1, j, S('#6a6a78')); R(x, y + 2, 7, 1, S('#101016'), D); break; // coturno
      case 5: RR(x, y, 7, 3, 1, S(cl)); layer(); R(x, y + 2, 7, 1, S('#f4f4f4'), D); D(x + 5, y, S(clL)); break;                               // tênis colorido
      default: RR(x, y, 7, 3, 1, S('#4a3326')); layer(); D(x + 5, y, S('#7a5a44')); R(x, y + 2, 7, 1, S('#2a1e18'), D);                       // sapato
    }
  };
  leg(14, far, pD, 0.8, 'pernaTras', 'peTras');

  // ---- braço de trás (atrás do tronco; na risada e no "mão no rosto" vem por cima, depois da cabeça)
  const sleeve = outfit === 1 ? skin : outfit === 3 ? '#4a5048' : cl;
  const backArm = () => {
    slot('manga'); layer();
    const sx = tx + 2, sy = ty + 2, [hx2, hy2] = [hand[0] + lean, hand[1] + (k === 'up' || k === 'sad' || k === 'laugh' ? 0 : by)];
    const mx = sx + (hx2 - sx) * 0.45, my = sy + (hy2 - sy) * 0.45;
    L(sx, sy, mx, my, armFront ? sleeve : tint(sleeve, 0.8), 4);
    slot('mao'); layer(); L(mx, my, hx2, hy2, armFront ? skin : skD, 3);
    layer(); E(hx2, hy2, 1.8, 1.8, armFront ? skin : skD);
  };
  if (!armFront) backArm();

  // ---- perna da frente, quadril e cinto
  leg(20, near, pc, 1, 'pernaFrente', 'peFrente');
  slot('quadril');
  layer(); RR(tx + 1, 39 + by, 13, 5, 1, pc);
  layer(); R(tx + 1, 39 + by, 13, 1, '#2a2018'); D(tx + 9, 39 + by, '#e0bd5a');

  slot('tronco');
  // ---- tronco e roupa
  layer();
  const torso = c => RR(tx, ty, 15, 12, 3, c);
  switch (outfit) {
    case 1: torso(cl); layer(); R(tx + 1, ty, 3, 3, skin); R(tx + 11, ty, 3, 3, skin); break;                        // regata
    case 2: torso(cl); layer(); R(tx + 8, ty + 1, 3, 11, '#ecebe6'); layer(); L(tx + 7, ty + 1, tx + 7, ty + 11, tint(cl, 0.6)); L(tx + 11, ty + 1, tx + 11, ty + 11, tint(cl, 0.6)); break; // jaqueta aberta
    case 3: torso(cl); layer(); RR(tx, ty + 1, 15, 11, 2, '#4a5048'); layer(); RR(tx + 2, ty + 5, 4, 4, 1, '#3a3f38'); RR(tx + 9, ty + 5, 4, 4, 1, '#3a3f38'); D(tx + 7, ty + 2, cl); D(tx + 7, ty + 3, cl); break; // colete tático
    case 4: torso(cl); layer(); RR(tx + 4, ty + 7, 8, 4, 1, clD); D(tx + 9, ty + 1, '#f0f0f0'); D(tx + 9, ty + 2, '#f0f0f0'); D(tx + 11, ty + 1, '#f0f0f0'); D(tx + 11, ty + 3, '#f0f0f0'); break; // moletom
    case 5: torso(cl); layer(); E(tx + 9.5, ty + 2, 2.4, 3, '#f2f0ea', (x, y) => y >= ty); layer(); R(tx + 9, ty + 1, 2, 6, '#b52f2f'); D(tx + 9, ty + 7, '#7d1b1b'); D(tx + 7, ty + 9, '#e8e3d3'); break;   // terno
    case 6: torso(cl); for (let y = ty + 2; y < ty + 12; y += 3) R(tx, y, 15, 1, clL, D); break;                       // listrada
    case 7: torso(cl); for (const [x, y] of [[2, 2], [9, 3], [12, 7], [4, 7], [7, 10], [1, 10], [11, 1]]) { D(tx + x, ty + y, '#ffe08a'); D(tx + x + 1, ty + y, '#ff8fa3'); D(tx + x, ty + y + 1, '#ff8fa3'); } break; // havaiana
    default: torso(cl); layer(); E(tx + 9.5, ty, 2.2, 1.3, skin, (x, y) => y >= ty); break;                            // camiseta (gola)
  }
  slot('alca');
  if (back === 2) { layer(); R(tx + 2, ty + 1, 2, 10, '#4a321c'); }                                                   // alça da mochila
  g.ombro = [tx + 10, ty];                                                                                         // faixa do time (desenhada pelo jogo)
  slot('barbaPeito');
  if (beard === 5) { layer(); RR(hx + 1, ty - 2, 8, 6, 2, hc); }                                                      // barba de lenhador sobre o peito

  slot('cabeca');
  // ---- pescoço e cabeça
  layer(); R(hx - 2, ty - 3, 5, 4, skD);
  layer(); E(hx, hy, 10, 9.5, skin);
  // rosto (3/4 olhando para a direita): olhos grandes, brilho, bochecha, boca
  const ey = hy + 1 + look, closed = k === 'laugh' || k === 'sad';
  slot('olhos');
  for (const ex of [hx + 1, hx + 6]) {
    if (closed) { D(ex, ey + 1, LINE); D(ex + 1, ey + 1, LINE); D(ex - (k === 'sad' ? 0 : 1), ey + (k === 'sad' ? 2 : 2), LINE); continue; }
    R(ex, ey, 2, 3, LINE, D); D(ex, ey, WHITE); D(ex + 1, ey + 2, '#5a4a6a');
  }
  R(hx + 1, ey - 2, 2, 1, hD, D); R(hx + 6, ey - 2, 3, 1, hD, D);                                                     // sobrancelhas
  slot('cabeca');
  D(hx + 8, hy + 4, blend(skin, '#ff6f6f', 0.3)); D(hx - 1, hy + 4, blend(skin, '#ff6f6f', 0.22));                     // bochechas
  D(hx + 9, hy + 3, skD);                                                                                            // nariz
  if (k === 'laugh') { R(hx + 3, hy + 5, 4, 2, '#5a1f28', D); R(hx + 4, hy + 6, 2, 1, '#e0707a', D); }
  else if (k === 'sad') R(hx + 4, hy + 7, 3, 1, '#6a2f2f', D);
  else { R(hx + 4, hy + 6, 3, 1, '#7a3434', D); D(hx + 7, hy + 5, '#7a3434'); }

  slot('barba');
  // ---- barba (antes do cabelo)
  const face = (x, y) => inHead(x, y);
  switch (beard) {
    case 1: layer(); R(hx + 3, hy + 5, 6, 1, hc); D(hx + 2, hy + 6, hc); D(hx + 8, hy + 6, hc); break;                                  // bigode
    case 2: layer(); R(hx + 3, hy + 5, 6, 1, hc); layer(); RR(hx + 4, hy + 7, 4, 3, 1, hc, (x, y, c) => face(x, y) && P(x, y, c)); break; // cavanhaque
    case 3: for (let y = hy + 3; y <= hy + 10; y++) for (let x = hx - 3; x <= hx + 10; x++) if ((x + y) % 2 === 0 && face(x, y) && !(y === hy + 6 && x >= hx + 4 && x <= hx + 6)) D(x, y, skD); break; // por fazer
    case 4: case 5: layer(); E(hx + 3, hy + 6, 8, 4.5, hc, (x, y) => face(x, y) && y >= hy + 3 && x >= hx - 4); R(hx + 4, hy + 6, 3, 1, '#7a3434', D); break; // cheia
    case 6: layer(); R(hx + 2, hy + 5, 8, 2, hc); D(hx + 1, hy + 4, hc); D(hx + 10, hy + 4, hc); D(hx, hy + 3, hD); break;              // bigodão
    case 7: layer(); R(hx - 4, hy - 1, 3, 7, hc); break;                                                                              // costeletas
  }

  slot('cabelo');
  // ---- cabelo (frente)
  // calota: dentro da elipse do crânio e acima de uma linha que desce de trás (nuca) para a frente (testa)
  const cap = (front, backY, c = hc) => {
    layer();
    E(hx, hy - 1, 10.8, 10.4, c, (x, y) => {
      const u = Math.max(0, Math.min(1, (x - (hx - 5)) / 9));
      return y <= hy + backY + (front - backY) * u;
    });
  };
  const shine = (y, x0, x1) => { for (let x = x0; x <= x1; x++) D(x, y + (x === x0 || x === x1 ? 1 : 0), hL); };
  switch (hair) {
    case 0: D(hx - 2, hy - 7, blend(skin, '#ffffff', 0.4)); D(hx - 1, hy - 7, blend(skin, '#ffffff', 0.4)); break;                       // careca: brilho
    case 1: cap(-4, 4); for (let i = 0; i < 3; i++) P(hx + 6 + i, hy - 4 + (i === 2 ? 1 : 0), hc); shine(hy - 8, hx - 4, hx + 1); break;     // curto
    case 2: layer(); RR(hx - 3, hy - 15, 6, 9, 2, hc); for (let y = hy - 14; y < hy - 7; y += 2) D(hx - 1, y, hL);                         // moicano
      for (let x = hx - 8; x <= hx + 6; x += 2) if (inHead(x, hy - 5)) D(x, hy - 5, tint(skin, 0.86)); break;
    case 3: cap(-3, 4); shine(hy - 11, hx - 6, hx); for (let i = 0; i < 9; i++) D(hx - 11 + (i * 7) % 22, hy - 11 + (i * 5) % 12, (i % 2) ? hL : hD); break; // black power
    case 4: cap(-3, 6); P(hx + 7, hy - 3, hc); P(hx + 8, hy - 3, hc); shine(hy - 8, hx - 4, hx + 1); break;                               // longo
    case 5: cap(-4, 3); shine(hy - 8, hx - 4, hx + 1); break;                                                                             // rabo de cavalo
    case 6: cap(-4, 4); layer(); E(hx + 3, hy - 9, 8, 4, hc, (x, y) => y <= hy - 6 || x > hx + 5); shine(hy - 12, hx - 1, hx + 5); break;  // topete
    case 7: cap(-1, 4); layer(); for (let x = hx + 1; x <= hx + 9; x++) if (inHead(x, hy - 2)) P(x, hy - 1 + (x % 3 === 0 ? 1 : 0), hc);    // franja
      shine(hy - 8, hx - 4, hx + 1); break;
    case 8: layer(); for (const [dx, dy] of [[-7, -3], [-4, -7], [0, -8], [4, -7], [7, -6], [-9, 1], [-9, 5]]) E(hx + dx, hy + dy, 3.4, 3.4, hc);   // cacheado (cachos atrás e em cima, rosto livre)
      for (const [dx, dy] of [[-8, -4], [-4, -8], [1, -9], [5, -8], [8, -5]]) D(hx + dx, hy + dy, hL); break;
  }

  // orelha por cima da calota (escondida pelo black power, cabelo longo, gorro e capacete)
  slot('orelha');
  { layer(); E(hx - 5, hy + 1, 1.6, 2.2, skin); D(hx - 5, hy + 1, skD); }
  slot('chapeu');
  // ---- chapéu (boné, gorro e bandana na cor do cabelo, como antes)
  switch (hat) {
    case 1: cap(-4, -1); layer(); RR(hx + 4, hy - 5, 11, 3, 1, hD); D(hx, hy - 8, WHITE); D(hx + 1, hy - 8, WHITE); break;                // boné
    case 2: cap(-3, 0); layer(); RR(hx - 10, hy - 4, 21, 4, 1, hD); layer(); E(hx, hy - 12, 2.4, 2.2, WHITE); break;                   // gorro
    case 3: layer(); E(hx, hy - 3, 10.6, 3.2, hc, (x, y) => inHead(x, y + 1)); layer(); L(hx - 9, hy - 3, hx - 14, hy + 1, hc, 2); L(hx - 9, hy - 2, hx - 13, hy + 4, hD, 2); D(hx + 2, hy - 4, WHITE); D(hx + 6, hy - 4, WHITE); break; // bandana
    case 4: { // coroa
      layer(); R(hx - 7, hy - 12, 15, 4, '#f1c40f');
      for (const x of [hx - 7, hx - 1, hx + 5]) { R(x, hy - 15, 3, 3, '#f1c40f'); D(x + 1, hy - 16, '#ffe680'); }
      D(hx, hy - 10, '#e74c3c'); D(hx - 5, hy - 10, '#3498db'); D(hx + 5, hy - 10, '#2ecc71'); break;
    }
    case 5: cap(-2, 1, '#55663e'); layer(); RR(hx - 11, hy - 3, 23, 2, 1, '#3c4a2c'); D(hx - 3, hy - 9, '#7a8c5c'); D(hx - 2, hy - 9, '#7a8c5c'); break; // capacete
    case 6: layer(); RR(hx - 6, Math.max(0, hy - 18), 13, hy - 7 - Math.max(0, hy - 18), 1, '#22222b'); layer(); R(hx - 6, hy - 10, 13, 2, cl); layer(); RR(hx - 10, hy - 8, 21, 2, 1, '#22222b'); break; // cartola
    case 7: layer(); RR(hx - 6, Math.max(0, hy - 15), 13, hy - 7 - Math.max(0, hy - 15), 3, '#9a6634'); layer(); R(hx - 6, hy - 9, 13, 1, '#4b2f1d');
      layer(); RR(hx - 14, hy - 7, 29, 2, 1, '#8a5a2b'); P(hx - 14, hy - 8, '#8a5a2b'); P(hx + 14, hy - 8, '#8a5a2b'); break;            // caubói
  }

  slot('acessorio');
  // ---- acessório
  switch (acc) {
    case 1: layer(); R(hx, ey - 1, 9, 4, '#16161c'); R(hx - 5, ey, 5, 1, '#16161c'); D(hx + 1, ey - 1, '#7a7a90'); D(hx + 6, ey - 1, '#7a7a90'); R(hx + 3, ey + 2, 2, 1, '#16161c', D); break; // óculos escuros
    case 2: layer(); RR(hx + 5, ey - 1, 4, 4, 1, '#16161c'); L(hx + 5, ey - 1, hx - 4, hy - 5, '#16161c'); break;                       // tapa-olho
    case 3: for (const ex of [hx + 1, hx + 6]) { for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [-1, 1], [-1, 2], [2, 0], [2, 1], [2, 2], [-1, 3], [0, 3], [1, 3], [2, 3]]) D(ex + x, ey + y, '#d4b04a'); } R(hx - 4, ey, 4, 1, '#d4b04a', D); break; // óculos redondos
    case 4: for (let i = 0; i < 5; i++) D(hx + 4 + i, ey - 3 + i, i % 2 ? '#b04a4a' : '#c96060'); break;                            // cicatriz
    case 5: layer(); for (let a = 0; a <= 12; a++) { const ang = Math.PI * (1.05 + a / 12 * 0.9); P(hx + Math.cos(ang) * 10.5, hy - 1 + Math.sin(ang) * 10.5, '#2a2a33'); }
      layer(); RR(hx - 8, hy - 1, 4, 6, 1, cl); break;                                                                             // fone
    case 6: layer(); E(hx + 3, hy + 6, 8, 3.6, cl, (x, y) => inHead(x, y) && y >= hy + 3 && x >= hx - 4); R(hx - 4, hy + 4, 4, 1, clD, D); break; // máscara
    case 7: D(hx - 5, hy + 4, '#f1c40f'); D(hx - 5, hy + 5, '#ffe680'); break;                                                     // brinco
  }
  if (armFront) backArm();
  return g;
}

module.exports = { buildSlots, slotGrid, SKIN_TONES, HAIR_COLORS, PANTS };
