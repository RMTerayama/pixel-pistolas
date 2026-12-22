// Pixel Pistolas — interface HD-2D (Etapa 3): painéis, barras, ícones do HUD e emblemas de conquistas e vexames.
//
//   panel(ctx, x, y, w, h, {accent})  — moldura de pixel art: contorno escuro harmonizado (nunca preto puro),
//                                        cantos com AA, luz em cima/esquerda e sombra embaixo, faixa na cor de destaque
//   bar(ctx, x, y, w, h, frac, cor, {ghost, segs}) — barra em três tons com brilho e marcas; ghost = rastro do dano
//   icon(ctx, nome, x, y, s)          — ícones do HUD (coração, escudo, munição, granada, dash, pulo, sinal, caveira...)
//   badge(chave, tipo) / drawBadge    — emblema de conquista ('ouro'), prêmio do vexame ('vexame') ou bloqueado ('apagado')
//   badgeUrl(chave, tipo)             — o mesmo emblema como imagem para a tela inicial
// Os ícones e emblemas são grades em subpixels (3 por pixel) acabadas por hd2d.js; as grades rodam no Node.
const Hud = (() => {
  const HD = typeof window !== 'undefined' ? window.HD2D : require('./hd2d');
  const SUB = 3;
  const rgb = a => `rgb(${a[0]},${a[1]},${a[2]})`;
  const rgba = (a, al) => `rgba(${a[0]},${a[1]},${a[2]},${al})`;
  const OUT = '#0a0712';                                   // contorno das molduras (roxo quase preto)

  // ---------- molduras e barras ----------
  // Estilo dos mockups v2: fundo azul-ardósia, moldura de bronze com luz em cima/esquerda, filete escuro por dentro
  // e cantoneiras douradas com rebite (só em painéis com altura para elas).
  const GOLD = { hi: '#ffe9a8', lt: '#e8bf62', md: '#b8863a', dk: '#6e4a1a', rivet: '#4a2e10' };
  // O painel é assado na resolução da tela na segunda vez que aparece no mesmo lugar e tamanho; daí em diante é
  // uma imagem só. O que anda pela tela (feed, avisos) muda de fração de pixel a cada quadro e segue desenhado direto.
  const paineis = new Map(), vistos = new Set();
  const PIXELS = 6e6;                                      // teto de memória dos painéis assados (~24 MB)
  let pixels = 0;
  function panel(ctx, x, y, w, h, opts = {}) {
    const m = typeof document !== 'undefined' && ctx.globalAlpha === 1 && ctx.getTransform ? ctx.getTransform() : null;
    if (!m || m.b || m.c || !(m.a > 0) || !(m.d > 0)) return moldura(ctx, x, y, w, h, opts);
    const X = m.a * (x - 1) + m.e, Y = m.d * (y - 1) + m.f, ix = Math.floor(X), iy = Math.floor(Y);
    const cw = Math.ceil(m.a * (w + 2)) + 2, ch = Math.ceil(m.d * (h + 2)) + 2;
    const key = [m.a.toFixed(4), m.d.toFixed(4), (X - ix).toFixed(2), (Y - iy).toFixed(2), w.toFixed(2), h.toFixed(2),
      opts.accent, opts.fill, opts.alpha].join('|');
    let cv = paineis.get(key);
    if (!cv) {
      if (!vistos.has(key)) {
        if (vistos.size > 400) vistos.clear();
        vistos.add(key);
        return moldura(ctx, x, y, w, h, opts);
      }
      if (pixels + cw * ch > PIXELS) { paineis.clear(); pixels = 0; }
      cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
      const g = cv.getContext('2d');
      g.setTransform(m.a, 0, 0, m.d, m.e - ix, m.f - iy);
      moldura(g, x, y, w, h, opts);
      paineis.set(key, cv); pixels += cw * ch;
    }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cv, ix, iy);
    ctx.restore();
  }
  function moldura(ctx, x, y, w, h, { accent = null, fill = '#1a2130', alpha = 0.94 } = {}) {
    const f = HD.hex2rgb(fill), u = 1 / SUB;
    ctx.save(); ctx.globalAlpha *= alpha;
    ctx.fillStyle = OUT; ctx.fillRect(x - 1, y, w + 2, h); ctx.fillRect(x, y - 1, w, h + 2);   // contorno sem os cantos
    ctx.fillStyle = rgba(HD.hex2rgb(OUT), 0.45);                                              // cantos meio transparentes (AA)
    ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + w, y - 1, 1, 1); ctx.fillRect(x - 1, y + h, 1, 1); ctx.fillRect(x + w, y + h, 1, 1);
    // moldura de bronze (2 subpixels) com luz em cima/esquerda e sombra embaixo/direita
    ctx.fillStyle = GOLD.md; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = GOLD.lt; ctx.fillRect(x, y, w, u); ctx.fillRect(x, y, u, h);
    ctx.fillStyle = GOLD.hi; ctx.fillRect(x + u, y, w - 2 * u, u);
    ctx.fillStyle = GOLD.dk; ctx.fillRect(x, y + h - u, w, u); ctx.fillRect(x + w - u, y, u, h);
    ctx.fillStyle = OUT; ctx.fillRect(x + 2 * u, y + 2 * u, w - 4 * u, h - 4 * u);              // filete escuro
    ctx.fillStyle = rgb(f); ctx.fillRect(x + 3 * u, y + 3 * u, w - 6 * u, h - 6 * u);
    ctx.fillStyle = rgb(HD.mix(f, HD.LIGHT, 0.14)); ctx.fillRect(x + 3 * u, y + 3 * u, w - 6 * u, u);   // luz por dentro
    ctx.fillStyle = rgb(HD.mix(HD.mul(f, 0.7), HD.SHADE, 0.3)); ctx.fillRect(x + 3 * u, y + h - 4 * u, w - 6 * u, u);
    if (accent) {
      const a = HD.hex2rgb(accent);
      ctx.fillStyle = rgb(a); ctx.fillRect(x + 3 * u, y + 3 * u, w - 6 * u, u);
      ctx.fillStyle = rgba(a, 0.35); ctx.fillRect(x + 3 * u, y + 4 * u, w - 6 * u, u);
    }
    if (h >= 11 && w >= 14) {                                                                  // cantoneiras em L com rebite
      const k = h >= 30 ? 15 : 10, t = 3;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const ox = sx > 0 ? x - u : x + w + u - k * u, oy = sy > 0 ? y - u : y + h + u - k * u;   // caixa k x k do canto
        const hx = ox, hy = sy > 0 ? oy : oy + (k - t) * u, vx = sx > 0 ? ox : ox + (k - t) * u, vy = oy;
        ctx.fillStyle = OUT; ctx.fillRect(hx - u * .0, hy, k * u, t * u); ctx.fillRect(vx, vy, t * u, k * u);
        ctx.fillStyle = GOLD.md; ctx.fillRect(hx + u, hy + u, k * u - 2 * u, t * u - 2 * u); ctx.fillRect(vx + u, vy + u, t * u - 2 * u, k * u - 2 * u);
        ctx.fillStyle = GOLD.hi; ctx.fillRect(hx + u, hy + u, k * u - 2 * u, u * .0 + u); ctx.fillRect(vx + u, vy + u, u, k * u - 2 * u);
        const rx = sx > 0 ? ox + u : ox + (k - 4) * u, ry = sy > 0 ? oy + u : oy + (k - 4) * u;       // rebite no canto
        ctx.fillStyle = OUT; ctx.fillRect(rx - u, ry - u, 5 * u, 5 * u);
        ctx.fillStyle = GOLD.lt; ctx.fillRect(rx, ry, 3 * u, 3 * u);
        ctx.fillStyle = GOLD.hi; ctx.fillRect(rx, ry, 2 * u, u); ctx.fillStyle = GOLD.dk; ctx.fillRect(rx + 2 * u, ry + u, u, 2 * u);
      }
    }
    ctx.restore();
  }
  // faixa de título com pontas (como nos mockups): centro cx, topo y; o texto vai por cima, por conta de quem chama
  function ribbon(ctx, cx, y, w, h, { fill = '#1a2130', alpha = 0.96 } = {}) {
    const u = 1 / SUB, n = Math.round(h * SUB), e = h / 2;
    ctx.save(); ctx.globalAlpha *= alpha;
    const shape = (k, color, from = 0, to = n) => {          // hexágono encolhido k subpixels
      ctx.fillStyle = color;
      for (let i = Math.max(k, from); i < Math.min(n - k, to); i++) {
        const hw = w / 2 + e - Math.abs(i + 0.5 - n / 2) * u - k * u * 1.4;
        if (hw > 0) ctx.fillRect(Math.round((cx - hw) * SUB) / SUB, y + i * u, Math.round(hw * 2 * SUB) / SUB, u);
      }
    };
    const f = HD.hex2rgb(fill);
    shape(-1, OUT);
    shape(0, GOLD.dk); shape(0, GOLD.md, 0, Math.ceil(n * 0.75)); shape(0, GOLD.lt, 0, Math.ceil(n * 0.3));
    shape(1, GOLD.md, 1, 2); shape(1, GOLD.hi, 1, 2);
    shape(2, OUT);
    shape(3, rgb(f));
    shape(3, rgb(HD.mix(f, HD.LIGHT, 0.14)), 3, 4);
    shape(3, rgb(HD.mix(HD.mul(f, 0.7), HD.SHADE, 0.3)), n - 4, n - 3);
    for (const sx of [-1, 1]) {                               // rebite em cada ponta
      const rx = cx + sx * (w / 2 + e * 0.35) - 1.5 * u, ry = y + h / 2 - 1.5 * u;
      ctx.fillStyle = OUT; ctx.fillRect(rx - u, ry - u, 5 * u, 5 * u);
      ctx.fillStyle = GOLD.lt; ctx.fillRect(rx, ry, 3 * u, 3 * u);
      ctx.fillStyle = GOLD.hi; ctx.fillRect(rx, ry, 2 * u, u);
    }
    ctx.restore();
  }
  // barra: calha funda + preenchimento com luz em cima e sombra embaixo; segs = marcas; ghost = rastro claro
  function bar(ctx, x, y, w, h, frac, color, { ghost = null, segs = 0, t = null } = {}) {
    const c = HD.hex2rgb(color), u = 1 / SUB;
    frac = Math.max(0, Math.min(1, frac || 0));
    ctx.fillStyle = OUT; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#121624'; ctx.fillRect(x + u, y + u, w - 2 * u, h - 2 * u);
    ctx.fillStyle = '#1e2438'; ctx.fillRect(x + u, y + h - 2 * u, w - 2 * u, u);
    const iw = w - 2 * u;
    if (ghost !== null && ghost > frac) {
      ctx.fillStyle = 'rgba(255,236,200,.55)'; ctx.fillRect(x + u + iw * frac, y + u, iw * (Math.min(1, ghost) - frac), h - 2 * u);
    }
    const fw = Math.round(iw * frac * SUB) / SUB;
    if (fw > 0) {
      ctx.fillStyle = rgb(c); ctx.fillRect(x + u, y + u, fw, h - 2 * u);
      ctx.fillStyle = rgb(HD.mix(c, HD.LIGHT, 0.45)); ctx.fillRect(x + u, y + u, fw, u);
      ctx.fillStyle = rgb(HD.mix(HD.mul(c, 0.7), HD.SHADE, 0.3)); ctx.fillRect(x + u, y + h - 2 * u, fw, u);
      if (h >= 3) { ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x + u, y + 2 * u, fw, u); }        // brilho de vidro
      ctx.fillStyle = rgb(HD.mix(c, [255, 255, 255], 0.6)); ctx.fillRect(x + u + fw - u, y + u, u, h - 2 * u);   // ponta acesa
      const gx = t === null ? Infinity : ((t * 0.4) % 1.6) * iw;   // reflexo correndo de vez em quando (só com t)
      if (gx < fw - u) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x + u + Math.round(gx * SUB) / SUB, y + u, u, h - 2 * u); }
    }
    if (segs > 1) {
      ctx.fillStyle = rgba(HD.hex2rgb(OUT), 0.65);
      for (let i = 1; i < segs; i++) ctx.fillRect(x + u + Math.round(iw * i / segs * SUB) / SUB, y + u, u, h - 2 * u);
    }
  }

  // ---------- ícones do HUD (grade 27 x 27 = 9 x 9 pixels) ----------
  const ICONS = {
    vida: g => { g.layer(); g.E(8, 10, 6, 6, '#ff4d6d'); g.E(18, 10, 6, 6, '#ff4d6d'); g.L(3, 13, 13, 23, '#ff4d6d', 5); g.L(23, 13, 13, 23, '#ff4d6d', 5); g.D(7, 7, '#ffd0da'); g.D(8, 7, '#ffd0da'); g.D(7, 8, '#ffd0da'); },
    escudo: g => { g.layer(); g.RR(4, 2, 19, 12, 3, '#3cc8f0'); g.L(5, 12, 13, 24, '#3cc8f0', 5); g.L(21, 12, 13, 24, '#3cc8f0', 5); g.R(12, 5, 3, 15, '#c8f6ff', g.D); g.R(7, 9, 13, 3, '#c8f6ff', g.D); },
    bala: g => { g.layer(); g.RR(9, 10, 9, 14, 1, '#c98a2a'); g.layer(); g.E(13, 9, 4.5, 6, '#e8c070'); g.R(9, 21, 9, 2, '#8a5a1a', g.D); g.D(11, 6, '#fff4d0'); },
    granada: g => { g.layer(); g.E(13, 15, 8, 9, '#4c6a2c'); g.R(6, 14, 15, 1, '#34491e', g.D); g.layer(); g.R(10, 3, 7, 4, '#8b94a8'); g.R(16, 2, 2, 8, '#8b94a8'); g.D(9, 11, '#a8c87a'); },
    dash: g => { g.layer(); g.RR(8, 6, 11, 13, 2, '#2ad6b8'); g.RR(8, 15, 17, 6, 2, '#2ad6b8'); g.R(8, 21, 17, 2, '#e8fff8', g.D);
      for (const y of [8, 13, 18]) g.R(1, y, 5, 1, '#c8fff2', g.D); },
    pulo: g => { g.layer(); g.L(13, 4, 4, 14, '#b07cff', 4); g.L(13, 4, 22, 14, '#b07cff', 4); g.R(11, 8, 5, 12, '#b07cff');
      g.layer(); g.R(5, 22, 17, 3, '#7a5ac8'); g.D(12, 6, '#f0e6ff'); },
    sinal: g => { g.layer(); [[3, 18, 5], [9, 13, 10], [15, 8, 15], [21, 3, 20]].forEach(([x, y, h]) => g.R(x, y, 4, h, '#9db8da')); },
    faca: g => { g.layer(); g.L(4, 23, 10, 17, '#805539', 4); g.layer(); g.L(8, 19, 12, 23, '#555865', 2); g.layer(); g.L(11, 16, 23, 4, '#c9d3df', 4); g.L(12, 14, 22, 4, '#f5fbff', 1, g.D); },
    caveira: g => { g.layer(); g.E(13, 11, 9, 8, '#f4efe4'); g.R(8, 17, 11, 6, '#f4efe4'); g.E(9, 12, 2.5, 2.5, '#2a2030', null, g.D); g.E(17, 12, 2.5, 2.5, '#2a2030', null, g.D);
      g.D(13, 16, '#2a2030'); g.R(10, 21, 1, 2, '#2a2030', g.D); g.R(13, 21, 1, 2, '#2a2030', g.D); g.R(16, 21, 1, 2, '#2a2030', g.D); },
    emote: g => { g.layer(); g.RR(2, 3, 23, 16, 5, '#f4efe4'); g.L(7, 18, 5, 24, '#f4efe4', 3); g.R(8, 9, 2, 3, '#2a2030', g.D); g.R(17, 9, 2, 3, '#2a2030', g.D); g.L(9, 14, 17, 14, '#2a2030', 1, g.D); },
    som: g => { g.layer(); g.R(3, 9, 6, 9, '#c9c2db'); g.L(8, 9, 15, 3, '#c9c2db', 3); g.L(8, 17, 15, 23, '#c9c2db', 3); g.R(13, 4, 3, 19, '#c9c2db');
      g.L(18, 9, 24, 17, '#ff6175', 2, g.D); g.L(24, 9, 18, 17, '#ff6175', 2, g.D); },
    trofeu: g => { g.layer(); g.RR(6, 2, 15, 12, 3, '#ffd84a'); g.E(5, 7, 3, 4, '#ffd84a', (x) => x < 7); g.E(21, 7, 3, 4, '#ffd84a', (x) => x > 19);
      g.layer(); g.R(11, 14, 5, 5, '#d8a020'); g.layer(); g.RR(6, 19, 15, 5, 1, '#8a5a1a'); g.D(9, 4, '#fff6c2'); g.D(9, 5, '#fff6c2'); },
  };
  const icache = new Map();
  function toCanvas(out) {
    const c = document.createElement('canvas'); c.width = out.w; c.height = out.h;
    const cx = c.getContext('2d'), img = cx.createImageData(out.w, out.h);
    img.data.set(out.data); cx.putImageData(img, 0, 0);
    return c;
  }
  function iconGrid(name) { const g = HD.grid(27, 27); (ICONS[name] || ICONS.trofeu)(g); return g; }
  function icon(ctx, name, x, y, s = 1) {
    let c = icache.get(name);
    if (!c) { c = toCanvas(HD.finish(iconGrid(name))); icache.set(name, c); }
    const w = c.width / SUB * s, h = c.height / SUB * s;
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    ctx.imageSmoothingEnabled = prev;
  }

  // ---------- emblemas (grade 42 x 42 = 14 x 14 pixels) ----------
  // moldura: medalha dourada (conquista) ou placa amassada roxa (vexame); o desenho do meio é o MOTIF
  const MOTIF = {
    'primeiro-sangue': g => { g.layer(); g.E(21, 25, 7, 7, '#e0283c'); g.L(21, 11, 15, 22, '#e0283c', 3); g.L(21, 11, 27, 22, '#e0283c', 3); g.R(17, 21, 2, 4, '#ff9aa8', g.D); },
    chinelada: g => { g.layer(); g.RR(12, 9, 18, 25, 7, '#ff5fa2'); g.L(15, 13, 21, 19, '#ffffff', 2); g.L(27, 13, 21, 19, '#ffffff', 2); g.D(21, 19, '#ffe36a'); },
    churrasco: g => { g.layer(); g.E(21, 25, 9, 8, '#ff7a1a'); g.L(21, 9, 14, 24, '#ff7a1a', 5); g.L(21, 9, 28, 24, '#ff7a1a', 5); g.layer(); g.E(21, 27, 5, 5, '#ffd84a'); g.L(21, 18, 21, 26, '#ffd84a', 3); },
    banho: g => { for (const [x, y, r] of [[14, 20, 5], [26, 16, 5], [21, 27, 5]]) { g.layer(); g.E(x, y, r, r, '#4fc3ff'); g.L(x, y - r - 4, x, y - r, '#4fc3ff', 3); g.D(x - 2, y - 2, '#e8fbff'); } },
    troco: g => { g.layer(); for (let a = 0.3; a < 2.9; a += 0.15) g.E(21 + Math.cos(a) * 9, 21 - Math.sin(a) * 9, 1.3, 1.3, '#ffd84a');
      g.L(8, 18, 12, 25, '#ffd84a', 3); g.L(12, 25, 17, 19, '#ffd84a', 3);
      g.layer(); for (let a = 3.4; a < 6.0; a += 0.15) g.E(21 + Math.cos(a) * 9, 21 - Math.sin(a) * 9, 1.3, 1.3, '#ff7587');
      g.L(34, 24, 30, 17, '#ff7587', 3); g.L(30, 17, 25, 23, '#ff7587', 3); },
    regicida: g => { g.layer(); g.R(10, 18, 22, 10, '#ffd84a'); for (const x of [10, 19, 28]) g.L(x + 2, 18, x + 2, 10, '#ffd84a', 4); g.D(21, 22, '#e0283c');
      g.L(24, 12, 19, 22, '#2a2030', 1, g.D); g.L(19, 22, 23, 28, '#2a2030', 1, g.D); },
    'tiro-no-pe': g => { g.layer(); g.RR(12, 12, 9, 16, 2, '#805539'); g.RR(12, 22, 18, 8, 3, '#805539'); g.layer();
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; g.L(28, 13, 28 + Math.cos(a) * 6, 13 + Math.sin(a) * 6, '#ffb43d', 2); } g.E(28, 13, 2, 2, '#fff4c0', null, g.D); },
    ceu: g => { g.layer(); g.E(15, 13, 6, 4, '#e8eef8'); g.E(24, 12, 7, 5, '#e8eef8'); g.layer(); g.E(21, 28, 5, 6, '#4c6a2c'); g.R(19, 20, 4, 3, '#8b94a8'); for (const x of [14, 28]) g.L(x, 21, x, 25, '#ffd84a', 1, g.D); },
    soneca: g => { g.layer(); g.E(16, 22, 9, 9, '#ffe9a6', (x, y) => (x - 21) ** 2 + (y - 18) ** 2 > 45); g.layer();
      g.R(24, 8, 7, 2, '#9fd2ff'); g.L(30, 10, 24, 15, '#9fd2ff', 2); g.R(24, 15, 7, 2, '#9fd2ff'); g.R(30, 20, 4, 1, '#9fd2ff', g.D); g.L(33, 21, 30, 24, '#9fd2ff', 1, g.D); g.R(30, 24, 4, 1, '#9fd2ff', g.D); },
    chapeleiro: g => { g.layer(); g.RR(13, 11, 16, 14, 2, '#c0c8d4'); g.layer(); g.RR(9, 24, 24, 5, 2, '#9aa4b2'); g.R(13, 19, 16, 3, '#e0283c'); g.D(15, 13, '#ffffff'); g.D(16, 13, '#ffffff'); },
    imparavel: g => { g.layer(); g.L(25, 7, 15, 22, '#ffd84a', 5); g.L(15, 22, 27, 21, '#ffd84a', 4); g.L(27, 21, 17, 35, '#ffd84a', 5); g.D(23, 10, '#fffbe8'); },
    coral: g => { for (const [x, y] of [[13, 26], [27, 22]]) { g.layer(); g.E(x, y, 4, 3, '#c79bff'); g.R(x + 3, y - 14, 2, 14, '#c79bff'); } g.layer(); g.L(17, 12, 31, 8, '#c79bff', 3); },
    queijo: g => { g.layer(); g.L(8, 28, 33, 28, '#ffd84a', 1); for (let y = 12; y <= 28; y++) g.R(8 + Math.round((28 - y) * 0.2), y, 26 - Math.round((28 - y) * 1.2), 1, '#ffd84a');
      for (const [x, y, r] of [[14, 23, 2.5], [22, 21, 2], [26, 25, 1.6], [18, 17, 1.5]]) g.E(x, y, r, r, '#c89a1a', null, g.D); },
    pacifista: g => { g.layer(); g.E(21, 21, 11, 11, '#e8eef8'); g.E(21, 21, 8, 8, '#3a5a8a', null, g.D);
      g.L(21, 13, 21, 29, '#e8eef8', 2, g.D); g.L(21, 22, 15, 27, '#e8eef8', 2, g.D); g.L(21, 22, 27, 27, '#e8eef8', 2, g.D); },
    lanterna: g => { g.layer(); g.R(18, 6, 6, 3, '#5a4a3a'); g.L(17, 6, 21, 3, '#5a4a3a', 1); g.L(25, 6, 21, 3, '#5a4a3a', 1); g.layer(); g.RR(13, 9, 16, 22, 3, '#c8a040');
      g.RR(16, 12, 10, 16, 2, '#ffd84a', g.D); g.E(21, 21, 2, 3, '#fff6c2', null, g.D); g.layer(); g.R(12, 31, 18, 3, '#5a4a3a'); },
    sobrevivente: g => { g.layer(); g.RR(13, 16, 16, 18, 2, '#7fb069'); for (const x of [13, 17, 21, 25]) g.RR(x, 7 + (x === 21 ? -1 : x === 13 ? 4 : 0), 4, 12, 2, '#7fb069');
      g.D(17, 24, '#4a6a3a'); g.D(22, 27, '#4a6a3a'); g.layer(); g.R(12, 32, 18, 3, '#6a4a2a'); },
    veterano: g => { g.layer(); const pts = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 6 : 13; pts.push([21 + Math.cos(a) * r, 22 + Math.sin(a) * r]); }
      for (let y = 8; y < 36; y++) for (let x = 7; x < 36; x++) { let inside = false; for (let i = 0, j = 9; i < 10; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; } if (inside) g.P(x, y, '#ffd84a'); }
      g.D(18, 14, '#fff6c2'); g.D(19, 13, '#fff6c2'); },
    // prêmios do vexame (fim de partida) e categorias do Hall da Vergonha
    peneira: g => { g.layer(); g.E(21, 21, 12, 12, '#8b94a8'); for (const [x, y] of [[16, 15], [24, 14], [14, 23], [21, 21], [28, 22], [18, 28], [26, 28]]) g.E(x, y, 1.6, 1.6, '#1a1424', null, g.D);
      g.layer(); g.L(31, 30, 37, 37, '#805539', 3); },
    alface: g => { g.layer(); g.E(21, 24, 12, 10, '#6fcf5a'); g.layer(); g.E(21, 22, 8, 7, '#9be36a'); g.L(21, 14, 21, 32, '#d8f8b0', 1, g.D); g.L(21, 22, 15, 18, '#d8f8b0', 1, g.D); g.L(21, 25, 27, 20, '#d8f8b0', 1, g.D); },
    tatu: g => { g.layer(); g.RR(10, 7, 22, 14, 4, '#3cc8f0'); g.L(11, 18, 21, 34, '#3cc8f0', 6); g.L(31, 18, 21, 34, '#3cc8f0', 6); for (const y of [12, 18, 24]) g.R(13, y, 16, 1, '#1d6a8a', g.D); },
    coveiro: g => { g.layer(); g.RR(12, 9, 18, 24, 8, '#8d8b96'); g.R(18, 15, 6, 2, '#5a5860', g.D); g.R(20, 13, 2, 8, '#5a5860', g.D); g.layer(); g.R(8, 31, 26, 4, '#5a4030'); },
    'faca-de-pau': g => { g.layer(); g.L(10, 32, 16, 26, '#5a3a22', 5); g.layer(); g.L(15, 27, 31, 10, '#b07a45', 6); g.D(24, 17, '#7a5030'); g.D(27, 14, '#7a5030'); },
    'rei-do-chapeu': g => { g.layer(); g.RR(14, 15, 14, 12, 2, '#c0c8d4'); g.RR(10, 25, 22, 5, 2, '#9aa4b2'); g.layer(); g.R(14, 9, 14, 5, '#ffd84a'); for (const x of [14, 20, 26]) g.L(x + 1, 9, x + 1, 5, '#ffd84a', 3); },
    lanterninha: g => MOTIF.lanterna(g),
    colecionador: g => { g.layer(); g.RR(12, 7, 18, 14, 4, '#8a7a5a'); g.layer(); g.R(18, 21, 6, 6, '#6a5a3a'); g.layer(); g.RR(12, 27, 18, 6, 1, '#4a3a2a'); g.D(16, 11, '#5a8a5a'); g.D(24, 15, '#5a8a5a'); g.D(19, 9, '#5a8a5a'); },
    'pior-kd': g => { g.layer(); g.L(10, 10, 22, 22, '#ff6175', 4); g.L(22, 22, 26, 17, '#ff6175', 4); g.L(26, 17, 32, 28, '#ff6175', 4); g.L(32, 28, 26, 30, '#ff6175', 3); g.L(32, 28, 33, 22, '#ff6175', 3); },
    'mira-torta': g => { g.layer(); for (let a = 0; a < 6.3; a += 0.12) g.P(22 + Math.cos(a) * 10, 20 + Math.sin(a) * 9, '#ff7587'); g.L(9, 14, 34, 27, '#ff7587', 2); g.L(18, 32, 26, 8, '#ff7587', 2); g.E(14, 26, 2, 2, '#ffd84a', null, g.D); },
    'camisa-zumbi': g => { g.layer(); g.R(12, 12, 18, 20, '#5a7a4a'); g.L(12, 12, 6, 20, '#5a7a4a', 5); g.L(30, 12, 36, 20, '#5a7a4a', 5); g.R(18, 10, 6, 3, '#3a2a30'); g.D(15, 20, '#3a2a30'); g.D(24, 26, '#3a2a30'); g.L(20, 30, 23, 27, '#3a2a30', 1, g.D); },
  };
  // título do prêmio/categoria (texto do servidor) -> desenho
  const BY_TITLE = {
    'PENEIRA DE CHUMBO': 'peneira', 'MÃO DE ALFACE': 'alface', 'TATU DO ESCUDO': 'tatu', 'COVEIRO': 'coveiro', 'FACA DE PAU': 'faca-de-pau',
    'REI DO CHAPÉU': 'rei-do-chapeu', 'PENEIRA ETERNA': 'peneira', 'LANTERNINHA': 'lanterninha', 'COLECIONADOR DE VEXAMES': 'colecionador',
    'PIOR K/D': 'pior-kd', 'MIRA TORTA': 'mira-torta', 'CAMISA DE ZUMBI': 'camisa-zumbi',
  };
  const keyOf = k => MOTIF[k] ? k : BY_TITLE[k] || 'veterano';
  // aro com bisel (luz em cima/esquerda), filete fundo e face; conquista = ouro com tachas, vexame = cobre amassado
  // com azinhavre, bloqueado = tudo cinza
  const FRAME = {
    ouro: { rim: '#e0a828', hi: '#fff0a8', dk: '#7a4a10', stud: '#fff6c8', face: '#4a2a6a', glow: '#fff1a8' },
    vexame: { rim: '#b0623a', hi: '#f0a878', dk: '#5a2a18', stud: '#4f8a78', face: '#3a2630', glow: '#ffb0c0' },
    apagado: { rim: '#4a4a5a', hi: '#6a6a7a', dk: '#2a2a34', stud: '#5a5a6a', face: '#22222c', glow: null },
  };
  function badgeGrid(key, kind = 'ouro') {
    const g = HD.grid(42, 42), f = FRAME[kind] || FRAME.ouro;
    g.layer();
    g.E(20.5, 20.5, 20, 20, f.rim);
    for (let a = 0; a < Math.PI * 2; a += 0.02) {                      // bisel do aro
      const k = Math.cos(a + Math.PI * 0.75), x = 20.5 + Math.cos(a) * 19.3, y = 20.5 + Math.sin(a) * 19.3;
      if (k > 0.5) g.D(x, y, f.hi); else if (k < -0.5) g.D(x, y, f.dk);
    }
    if (kind === 'vexame') {                                           // amassados, rachadura e azinhavre
      for (const [x, y] of [[1, 13], [1, 14], [2, 14], [40, 27], [40, 28], [39, 28], [29, 1], [30, 1], [30, 2]]) g.X(x, y);
      g.L(7, 10, 10, 13, f.dk, 1, g.D); g.L(10, 13, 9, 15, f.dk, 1, g.D);
      for (const [x, y] of [[6, 30], [7, 31], [33, 8], [35, 31], [34, 32]]) g.D(x, y, f.stud);
    } else for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + Math.PI / 12; g.D(20.5 + Math.cos(a) * 18, 20.5 + Math.sin(a) * 18, f.stud); }
    g.layer(); g.E(20.5, 20.5, 16.5, 16.5, f.dk);                     // filete fundo
    g.layer(); g.E(20.5, 20.5, 15.5, 15.5, f.face);
    MOTIF[keyOf(key)](g);
    if (kind === 'apagado') {                    // bloqueada: tudo vira cinza azulado
      for (let i = 0; i < g.px.length; i++) if (g.px[i]) { const [r, gg, b] = g.px[i], m = (r + gg + b) / 3; g.px[i] = HD.mix([m, m, m * 1.08], [40, 40, 52], 0.55); }
    } else if (f.glow) { g.D(11, 9, f.glow); g.D(12, 8, f.glow); g.D(10, 11, f.glow); }
    return g;
  }
  const bcache = new Map();
  function badge(key, kind = 'ouro') {
    const k = keyOf(key) + '|' + kind;
    let c = bcache.get(k);
    if (!c) { c = toCanvas(HD.finish(badgeGrid(key, kind))); bcache.set(k, c); }
    return c;
  }
  function drawBadge(ctx, key, kind, x, y, s = 1) {
    const c = badge(key, kind), w = c.width / SUB * s, h = c.height / SUB * s;
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
    ctx.imageSmoothingEnabled = prev;
  }
  function badgeUrl(key, kind = 'ouro') {
    try { return badge(key, kind).toDataURL('image/png') || ''; } catch { return ''; }
  }

  // ---------- tela inicial ----------
  // fundo: um mapa do jogo sorteado (com as sombras da Etapa 2), escurecido e passeando devagar (CSS);
  // lista de suprimentos com o desenho de cada arma e lâmina
  function home() {
    const G = window.GAME, login = document.getElementById('login');
    if (!G || !login || document.getElementById('homebg')) return;
    try {
      const i = Math.floor(Math.random() * G.MAPS.length), def = G.MAPS[i];
      const c = document.createElement('canvas'); c.id = 'homebg'; c.width = 640; c.height = 384;
      const pinta = () => {
      if (typeof Ambiente !== 'undefined') Ambiente.preview(c, i);
      if (typeof Cenario !== 'undefined' && c.getContext) {
        const g = c.getContext('2d');
        Cenario.finish(g, { MAP: def.rows, TILE: G.TILE || 16, MAP_W: def.rows[0].length, MAP_H: def.rows.length, MAPS: G.MAPS, mapIndex: i });
      }
      };
      if (window.Objetos) Objetos.aquece([G.MAPS[+localStorage.getItem('pp_map') || 0] || G.MAPS[0], ...G.MAPS], def, pinta); else pinta();
      login.insertBefore ? login.insertBefore(c, login.firstChild) : login.prepend(c);
    } catch (e) { /* fundo é só enfeite */ }
    try {
      if (!window.Arsenal) return;
      const BL = ['faca', 'chicote', 'serra0', 'espada'];
      for (const st of document.querySelectorAll('.arsenal p strong')) {
        const name = st.textContent.trim();
        let id = G.GUNS.findIndex(g => g.name === name);
        if (id < 0) { const b = G.BLADES.findIndex(b => b.name === name); id = b > 0 ? BL[b] : null; }
        if (id === null || id === undefined) continue;
        const src = Arsenal.url(id);
        if (!src) continue;
        const img = document.createElement('img'); img.className = 'wpn'; img.alt = ''; img.src = src;
        st.parentNode.insertBefore(img, st);
      }
    } catch (e) { /* idem */ }
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (document.readyState === 'loading' && document.addEventListener) document.addEventListener('DOMContentLoaded', home);
    else setTimeout(home, 0);
  }

  // cores da vida escolhidas para daltonismo: verde-azulado, amarelo-limão e laranja diferem também no claro/escuro.
  // Com pouca vida (<= 25%) a cor pulsa devagar (1,5 vez por segundo, sem piscar forte): aviso que não depende de cor.
  const HP_COLORS = ['#36d3c0', '#fff35a', '#f2661c'];
  function hpColor(frac, t = 0) {
    if (frac > 0.5) return HP_COLORS[0];
    if (frac > 0.25) return HP_COLORS[1];
    const k = frac > 0 ? 0.5 + 0.5 * Math.sin(t * Math.PI * 3) : 0;
    return '#' + HD.mix(HD.hex2rgb(HP_COLORS[2]), HD.hex2rgb('#ffe2cf'), 0.55 * k).map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  }
  const api = { hpColor, HP_COLORS, panel, ribbon, GOLD, bar, icon, iconGrid, badge, badgeGrid, drawBadge, badgeUrl, home, ICONS, MOTIF, BY_TITLE, keyOf, OUT };
  if (typeof window !== 'undefined') window.Hud = api;
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Hud;
