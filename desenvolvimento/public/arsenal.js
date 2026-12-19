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
  const GUNS = [
    (g, c) => {                                            // 0 PISTOLA
      const { R, RR, L, D, layer } = g;
      layer(); L(6, 10, 4, 18, K, 4);                                   // cabo inclinado
      layer(); RR(1, 4, 20, 4, 1, M); R(6, 8, 4, 3, M);                 // armação + guarda
      layer(); RR(1, 2, 21, 4, 1, c);                                   // ferrolho na cor da arma
      for (let x = 3; x < 8; x += 2) D(x, 3, HD.mix(HD.hex2rgb(c), [40, 30, 40], 0.5));   // serrilhado
      D(20, 4, K); D(19, 2, GLOW);
    },
    (g, c) => {                                            // 1 ESCOPETA
      const { R, RR, L, D, layer } = g;
      layer(); L(1, 10, 9, 7, WD, 5);                                   // coronha de madeira
      layer(); RR(8, 3, 9, 7, 1, M);                                    // caixa
      layer(); R(15, 3, 17, 2, S); R(15, 5, 17, 2, S); D(31, 4, K);     // cano duplo
      layer(); RR(17, 7, 10, 3, 1, c);                                  // telha (pump) na cor da arma
      for (let x = 18; x < 26; x += 2) D(x, 8, HD.mul(HD.hex2rgb(c), 0.7));
      layer(); L(9, 10, 8, 15, K, 3);
    },
    (g, c) => {                                            // 2 SMG
      const { R, RR, L, D, layer } = g;
      layer(); R(0, 5, 4, 1, K); R(0, 5, 1, 5, K);                      // coronha dobrável (arame)
      layer(); L(7, 10, 6, 17, K, 3);                                   // cabo
      layer(); RR(11, 9, 4, 9, 1, c);                                   // pente na cor da arma
      layer(); RR(3, 3, 15, 7, 1, M); D(5, 5, S); D(6, 5, S);
      layer(); R(17, 5, 4, 2, S); D(20, 5, K);
    },
    (g, c) => {                                            // 3 PRECISÃO
      const { R, RR, L, D, E, layer } = g;
      layer(); L(1, 10, 9, 7, K, 5); R(0, 8, 2, 4, K);                 // coronha
      layer(); RR(8, 5, 12, 5, 1, M); L(11, 10, 10, 15, K, 3);
      layer(); R(19, 6, 22, 2, S); R(38, 5, 3, 4, M);                   // cano longo + freio de boca
      layer(); R(11, 2, 3, 3, K); R(16, 2, 3, 3, K);                    // trilho
      layer(); RR(9, 0, 13, 3, 1, c);                                   // luneta na cor da arma
      D(21, 1, '#bff4ff'); D(20, 1, '#5ec8ff'); D(10, 1, HD.mul(HD.hex2rgb(c), 0.6));
      E(13, 13, 1, 1, K);
    },
    (g, c) => {                                            // 4 RICOCHETE
      const { R, RR, L, D, E, layer } = g;
      layer(); L(6, 10, 5, 17, K, 4);
      layer(); RR(1, 2, 14, 8, 3, c);                                   // corpo arredondado
      layer(); R(13, 5, 9, 3, S);
      for (const x of [15, 18]) { layer(); R(x, 3, 2, 7, M); }           // anéis
      layer(); E(5, 5, 1.5, 1.5, '#ffffff', null, D); D(21, 6, K);
    },
    (g, c) => {                                            // 5 FUZIL
      const { R, RR, L, D, layer } = g;
      layer(); L(0, 9, 8, 7, K, 4);                                     // coronha
      layer(); L(14, 10, 16, 18, c, 4);                                 // pente curvo na cor da arma
      layer(); RR(7, 3, 15, 7, 1, M); L(9, 10, 8, 16, K, 3);
      layer(); R(21, 5, 10, 2, S); R(23, 3, 1, 2, K); D(30, 5, K);      // cano + massa de mira
      layer(); R(9, 1, 9, 2, K);                                        // alça de transporte
      D(11, 5, c); D(13, 5, c); D(15, 5, c);
    },
    (g, c) => {                                            // 6 REVÓLVER
      const { R, RR, L, D, E, layer } = g;
      layer(); L(5, 9, 2, 17, WD, 4); D(3, 14, WDD); D(4, 12, WDD);     // cabo de madeira
      layer(); RR(3, 3, 7, 7, 1, M);
      layer(); RR(8, 2, 7, 7, 2, c);                                    // tambor na cor da arma
      D(10, 4, HD.mul(HD.hex2rgb(c), 0.6)); D(12, 4, HD.mul(HD.hex2rgb(c), 0.6)); D(11, 6, HD.mul(HD.hex2rgb(c), 0.6));
      layer(); R(14, 3, 8, 3, S); R(20, 2, 1, 1, K);
      layer(); R(2, 1, 2, 2, K);                                        // cão
      E(7, 11, 1, 1, K);
    },
    (g, c) => {                                            // 7 BESTA
      const { R, RR, L, D, layer } = g;
      layer(); L(0, 9, 8, 7, WD, 4);
      layer(); RR(6, 5, 22, 4, 1, WD); D(10, 6, WDD); D(16, 6, WDD);
      layer(); L(18, 1, 21, 7, M, 3); L(21, 7, 18, 24, M, 3);         // arco
      L(18, 1, 11, 6, '#e8dcc0', 1, D); L(11, 7, 18, 24, '#e8dcc0', 1, D);            // corda
      layer(); R(10, 4, 17, 1, c); R(25, 3, 2, 3, c); D(27, 4, GLOW);   // virote na cor da arma
      layer(); L(8, 9, 7, 15, K, 3);
    },
    (g, c) => {                                            // 8 GÊMEAS (duas pistolas)
      const { RR, L, D, layer } = g;
      layer(); L(8, 15, 6, 22, K, 3);
      layer(); RR(3, 12, 17, 4, 1, M); RR(3, 11, 18, 3, 1, c); D(20, 12, K);   // a de trás, mais baixa
      layer(); L(6, 9, 4, 17, K, 4);
      layer(); RR(1, 4, 19, 4, 1, M);
      layer(); RR(1, 2, 20, 4, 1, c); D(19, 4, K); D(18, 2, GLOW);
    },
    (g, c) => {                                            // 9 PLASMA
      const { R, RR, L, D, E, layer } = g;
      layer(); L(5, 10, 4, 17, K, 4);
      layer(); RR(0, 3, 19, 8, 3, '#e6ecf5');                            // casco branco
      layer(); RR(4, 5, 10, 4, 1, c, D); R(5, 6, 7, 1, '#e8ffff', D);    // célula brilhando
      layer(); E(21, 7, 3, 3, M); E(22, 7, 1.4, 1.4, c, null, D);        // emissor
      layer(); R(2, 1, 8, 2, K);
    },
    (g, c) => {                                            // 10 CHINELO
      const { RR, L, D, layer } = g;
      layer(); RR(3, 3, 15, 8, 4, '#5a1838');                            // sola
      layer(); RR(3, 2, 15, 7, 4, c);
      L(9, 3, 12, 6, '#ffffff', 2); L(15, 3, 12, 6, '#ffffff', 2); D(12, 6, '#ffe36a');   // tira
    },
    (g, c) => {                                            // 11 LANÇA-CHAMAS
      const { R, RR, L, D, E, layer } = g;
      layer(); RR(0, 9, 13, 8, 3, '#c8321e'); D(3, 11, '#ff9a7a');      // tanque
      layer(); L(6, 10, 5, 16, K, 3);
      layer(); RR(4, 3, 15, 6, 2, M);
      layer(); R(17, 4, 10, 3, c); R(25, 3, 3, 5, K);                   // bico na cor da arma
      E(8, 6, 1, 1, '#ffd84a', null, D);
    },
    (g, c) => {                                            // 12 LANÇA-GRANADAS
      const { R, RR, L, D, E, layer } = g;
      layer(); L(0, 9, 7, 8, K, 4);
      layer(); E(10, 12, 5, 5, '#3b4a22');                               // tambor
      for (const [x, y] of [[8, 10], [12, 10], [10, 14]]) D(x, y, '#1d2a12');
      layer(); RR(5, 2, 13, 8, 2, M);
      layer(); RR(16, 1, 13, 8, 2, c); R(27, 2, 2, 6, HD.mul(HD.hex2rgb(c), 0.55), D);   // cano grosso na cor da arma
      D(18, 2, '#e8ffc4');
    },
    (g, c) => {                                            // 13 BEXIGA
      const { E, R, D, layer } = g;
      layer(); E(10, 6, 5, 5, c); R(3, 6, 3, 2, c);                     // bexiga + nó
      D(8, 3, '#e8fbff'); D(9, 3, '#e8fbff'); D(8, 4, '#c8efff');
    },
  ];
  const BLADES = {
    faca: (g) => {
      const { R, L, D, layer } = g;
      layer(); R(3, 10, 9, 5, '#805539'); D(5, 12, '#5a3a22'); D(8, 12, '#5a3a22');   // cabo
      layer(); R(11, 8, 2, 9, '#555865');                                // guarda
      layer(); R(13, 10, 15, 4, '#c9d3df'); L(27, 11, 30, 12, '#c9d3df', 2);   // lâmina
      R(13, 10, 14, 1, '#f5fbff', D);                                    // fio
    },
    espada: (g) => {
      const { R, RR, L, D, layer } = g;
      layer(); R(0, 10, 12, 5, '#3b2a4a'); D(3, 12, '#5d4870'); D(7, 12, '#5d4870');
      layer(); RR(12, 5, 5, 15, 1, '#e6b84a'); D(14, 12, '#c0392b');    // guarda dourada com rubi
      layer(); R(17, 10, 64, 6, '#8fa3c3'); L(80, 11, 86, 13, '#8fa3c3', 3);
      R(17, 10, 63, 1, '#eef5ff', D); R(19, 12, 56, 1, '#6c7f9c', D);   // fio e canaleta
    },
    serra0: g => saw(g, 0), serra1: g => saw(g, 1),
    chicote: (g) => {
      const { R, L, D, layer } = g;
      layer(); R(3, 10, 12, 4, '#5a3a22'); D(6, 11, '#c98a4b'); D(10, 11, '#c98a4b');
      layer(); L(15, 12, 22, 14, '#c98a4b', 2);
    },
    granada: (g) => {
      const { E, R, D, layer } = g;
      layer(); E(9, 13, 7, 8, '#4c6a2c'); for (const y of [9, 13, 17]) R(3, y, 13, 1, '#34491e', D);
      layer(); R(6, 3, 6, 3, '#8b94a8'); R(11, 1, 2, 7, '#8b94a8');     // cabeça e alavanca
      D(5, 9, '#a8c87a'); D(6, 8, '#a8c87a');
    },
  };
  function saw(g, run) {
    const { R, RR, D, layer } = g;
    layer(); RR(0, 3, 24, 18, 3, '#ff8a1e'); R(4, 6, 10, 2, '#ffd08a', D);    // motor
    layer(); R(3, 0, 12, 3, '#2a1a0c');                                 // alça
    layer(); RR(24, 7, 36, 10, 4, '#3d3f4a');                           // sabre
    layer(); RR(25, 9, 33, 6, 3, '#b9c0cc');
    for (let x = 25 + run * 2; x < 58; x += 4) { D(x, 7, '#1b1c22'); D(x + 1, 16, '#1b1c22'); }   // corrente correndo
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
    const out = HD.finish(grid(id, vflip));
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

  return { SUB, AY, LEN, grid, size, bbox, widthOf, hand, blade, ground, icon, drawIcon, url, colorOf };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Arsenal;
else window.Arsenal = Arsenal;
