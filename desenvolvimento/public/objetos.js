// Pixel Pistolas — objetos do cenário com volume em 5 tons (o mesmo motor dos personagens, volume.js).
// Cada objeto é uma grade de 3 subpixels por pixel do mundo, com margem em volta para folhas e telhados que passam do
// tamanho de colisão (que não muda: vem da grade do mapa). temas.js pede o desenho pronto com pinta(); o que ainda não
// está aqui continua desenhado lá. As funções de desenho são puras: rodam no Node.
(() => {
  const node = typeof window === 'undefined';
  const HD = node ? require('./hd2d') : window.HD2D, V = node ? require('./volume') : window.Volume;
  const SUB = 3, M = 24;                                     // margem em subpixels (8 px do mundo)
  const rnd = (x, y = 0) => { const v = Math.sin(77 * x + 19 * y + 3.7) * 7351; return v - Math.floor(v); };
  const rampas = new Map();
  const tons = c => { if (Array.isArray(c)) return c; let r = rampas.get(c); if (!r) rampas.set(c, r = HD.tons(c, { l: 0.28, h: 0.52 })); return r; };

  // tela com a origem no canto do objeto (a margem fica do lado de fora)
  function quadro(W, H) {
    const w = W + 2 * M, h = H + 2 * M, t = V.tela(w, h); t.slot('o');
    const fora = f => (x, y) => f(x - M, y - M);
    const o = {
      W, H,
      // formas
      E: (cx, cy, rx, ry, e) => V.elip(cx + M, cy + M, rx, ry, e),
      C: (x0, y0, r0, x1, y1, r1) => V.caps(x0 + M, y0 + M, r0, x1 + M, y1 + M, r1),
      // chapa com quinas chanfradas (b) e cantos redondos (r); n = para onde a face olha
      B: (x, y, bw, bh, { b = 1.5, r = 0, n = [0, 0, 1] } = {}) => {
        const f = (X, Y) => {
          const u = X - M - x + 0.5, v = Y - M - y + 0.5; if (u < 0 || v < 0 || u > bw || v > bh) return null;
          if (r) { const cx = Math.max(r - u, u - bw + r, 0), cy = Math.max(r - v, v - bh + r, 0); if (cx * cx + cy * cy > r * r) return null; }
          if (v < b) return [0, -1, 0.35]; if (bh - v < b) return [0, 1, 0.1]; if (u < b) return [-1, 0, 0.7]; if (bw - u < b) return [1, 0, 0.45];
          return n;
        };
        f.caixa = [x + M, y + M, x + bw + M, y + bh + M]; return f;
      },
      // cilindro em pé (barriga = quanto o meio é mais largo) ou deitado
      Cil: (x, y, bw, bh, barriga = 0) => {
        const f = (X, Y) => { const v = (Y - M - y + 0.5) / bh, m = bw / 2 + barriga * Math.sin(Math.PI * Math.max(0, Math.min(1, v))), u = (X - M - x - bw / 2 + 0.5) / m; return v < 0 || v > 1 || Math.abs(u) > 1 ? null : [u, 0, Math.sqrt(1 - u * u)]; };
        f.caixa = [x - barriga + M, y + M, x + bw + barriga + M, y + bh + M]; return f;
      },
      Deit: (x, y, bw, bh) => {
        const f = (X, Y) => { const u = X - M - x + 0.5, v = (Y - M - y + 0.5) / bh * 2 - 1; return u < 0 || u > bw || Math.abs(v) > 1 ? null : [0, v, Math.sqrt(1 - v * v)]; };
        f.caixa = [x + M, y + M, x + bw + M, y + bh + M]; return f;
      },
      uni: V.uniao, corta: (f, ok) => V.corta(f, fora(ok)),
      // pintura
      part: (f, c, q = {}) => t.part(f, tons(c), { ...q, textura: q.textura && fora(q.textura), outra: q.outra && [tons(q.outra[0]), fora(q.outra[1])],
        dobras: q.dobras && q.dobras.map(([a, b, c2, d, f2]) => [a + M, b + M, c2 + M, d + M, f2]) }),
      p: (x, y, c) => t.p(x + M, y + M, c), sobre: (x, y, c) => t.sobre(x + M, y + M, c),
      fila: (x0, x1, y, c) => t.fila(x0 + M, x1 + M, y + M, c, t.sobre), col: (x, y0, y1, c) => { for (let y = Math.round(y0); y <= y1; y++) t.sobre(x + M, y + M, c); },
      fim: () => { const s = t.slots.get('o'); return { w, h, px: s.px, reg: new Int16Array(w * h), det: new Uint8Array(w * h).fill(1) }; },
    };
    return o;
  }

  // letras 5x7 para as placas
  const LETRA = { S: '01111100001000001110000010000111110', A: '01110100011000111111100011000110001', L: '10000100001000010000100001000011111', O: '01110100011000110001100011000101110', N: '10001110011010110011100011000110001',
    X: '10001100010101000100010101000110001', E: '11111100001000011110100001000011111', R: '11110100011000111110101001001010001', I: '11111001000010000100001000010011111', F: '11111100001000011110100001000010000', B: '11110100011000111110100011000111110', P: '11110100011000111110100001000010000', '.': '00000000000000000000000000110001100',
    G: '01110100011000010111100011000101110', T: '11111001000010000100001000010000100', D: '11110100011000110001100011000111110', C: '01110100011000010000100001000101110', V: '10001100011000110001100010101000100' };
  function letreiro(o, s, cx, y, cor, k = 2, luz = null) {
    const passo = 6 * k, x0 = Math.round(cx - (s.length * passo - k) / 2);
    [...s].forEach((l, i) => { const d = LETRA[l] || ''; for (let a = 0; a < 35; a++) if (d[a] === '1') for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) {
      const px = x0 + i * passo + (a % 5) * k + u, py = y + ((a / 5) | 0) * k + v;
      if (luz) o.sobre(px + 1, py + 1, luz); } });
    [...s].forEach((l, i) => { const d = LETRA[l] || ''; for (let a = 0; a < 35; a++) if (d[a] === '1') for (let u = 0; u < k; u++) for (let v = 0; v < k; v++) o.sobre(x0 + i * passo + (a % 5) * k + u, y + ((a / 5) | 0) * k + v, cor); });
  }
  // texturas
  const tabuas = (larg, s = 0) => (x, y) => { const q = Math.floor(x / larg), u = x - q * larg; return u < 1 ? -0.5 : (rnd(q, s) - 0.5) * 0.3 + (u < 2 ? 0.12 : 0) + (u > 2 && u < larg - 1 && rnd(Math.floor(x), Math.floor((y + rnd(x) * 11) / 11) + s) > 0.88 ? -0.24 : 0); };
  const deitadas = (alt, s = 0) => (x, y) => { const q = Math.floor(y / alt), v = y - q * alt; return v < 1 ? -0.5 : (rnd(q, s) - 0.5) * 0.26 + (v < 2 ? 0.14 : 0) + (v > 2 && rnd(Math.floor((x + rnd(y) * 13) / 13), Math.floor(y) + s) > 0.88 ? -0.24 : 0); };
  // telhado de ripas desencontradas: cada ripa tem um tom, a ponta de baixo faz sombra
  const ripas = (alt, larg, RH) => (x, y) => {
    const j = Math.floor(y / alt), v = y - j * alt, q = Math.floor((x + (j % 2 ? larg / 2 : 0) + rnd(j) * 5) / larg), u = x + (j % 2 ? larg / 2 : 0) + rnd(j) * 5 - q * larg, k = rnd(q, j);
    return 0.12 - y / RH * 0.3 + (v >= alt - 2 ? -0.42 : v < 1 ? -0.1 : v < 2.5 ? 0.16 : 0) + (u < 1 ? -0.45 : 0) + (k > 0.8 ? 0.2 : k < 0.18 ? -0.26 : 0);
  };
  const palha = (alt, s = 0) => (x, y) => { const j = Math.floor((y + Math.sin(x * 0.5 + s) * 1.6) / alt), v = y - j * alt; return (v > alt - 3 ? -0.4 : v < 3 ? 0.18 : 0) + (rnd(x, j + s) - 0.5) * 0.55; };

  // ---------- peças comuns das casas
  function janela(o, x, y, w, h, folha) {                    // acesa, com venezianas e peitoril
    if (folha) for (const s of [x - 7, x + w + 1]) o.part(o.B(s, y - 1, 6, h + 2, { b: 1 }), folha, { textura: (a, b) => (b % 3 === 0 ? -0.35 : 0) });
    o.part(o.B(x - 2, y - 2, w + 4, h + 4, { b: 1 }), '#6b4426');
    o.part(o.B(x, y, w, h, { b: 0 }), '#ffb93e', { linha: false, textura: (a, b) => 0.38 - (b - y) / h * 0.55 + ((a - x + b - y) % 11 < 3 ? 0.2 : 0) });
    o.col(x + (w >> 1), y, y + h - 1, '#5a3418'); o.fila(x, x + w - 1, y + (h >> 1), '#5a3418');
    o.part(o.B(x - 3, y + h + 1, w + 6, 3, { b: 1 }), '#c08a52');
  }
  function porta(o, x, y, w, h, cor) {
    o.part(o.B(x - 2, y - 2, w + 4, h + 2, { b: 1 }), '#5a3418');
    o.part(o.B(x, y, w, h, { b: 1 }), cor, { textura: tabuas(5, x) });
    for (const b of [y + 4, y + h - 6]) o.fila(x + 1, x + w - 2, b, '#4a2c18');
    o.p(x + w - 4, y + h / 2, '#ffe89a'); o.p(x + w - 4, y + h / 2 + 1, '#c08a1a');
  }
  function poste(o, x, y, h, cor) { o.part(o.Cil(x, y, 5, h), cor); o.part(o.B(x - 1, y, 7, 3, { b: 1 }), cor); o.part(o.B(x - 1, y + h - 3, 7, 3, { b: 1 }), cor); }
  function lampiao(o, x, y) { o.part(o.B(x - 2, y - 3, 6, 2, { b: 0 }), '#4a4a5a'); o.part(o.B(x - 2, y - 1, 6, 7, { b: 0 }), '#ffd23e', { d: 0.3 }); o.p(x, y + 1, '#ffffff'); o.p(x + 1, y + 1, '#ffffff'); o.part(o.B(x - 2, y + 6, 6, 2, { b: 0 }), '#4a4a5a'); }
  // casa de madeira: telhado de ripas em cima, fachada com varanda embaixo. Devolve a altura em que a fachada começa
  function casaBase(o, telha, frente, RH) {
    const { W, H } = o;
    o.part(o.B(2, RH - 4, W - 4, H - RH - 4, { b: 0 }), frente, { textura: (x, y) => tabuas(9, W)(x, y) - (y < RH + 9 ? 0.34 : y < RH + 12 ? 0.14 : 0) });   // tábuas, com a sombra do beiral
    o.part(o.B(0, H - 11, W, 6, { b: 1, n: [0, -0.6, 0.8] }), frente, { textura: (x, y) => (x % 12 < 1 ? -0.5 : 0.05) });                             // piso da varanda
    o.part(o.B(0, H - 5, W, 5, { b: 1 }), frente, { d: -0.42, textura: tabuas(18, 3) });
    o.part(o.B(-3, 0, W + 6, RH, { b: 0, n: [0, -0.2, 0.95] }), telha, { textura: ripas(9, 21, RH) });
    o.part(o.Deit(-4, RH - 4, W + 8, 7), telha, { d: -0.1, textura: x => ((x + 60) % 24 < 1 ? -0.4 : 0) });                                              // beiral
    o.part(o.Deit(-4, -4, W + 8, 8), telha, { d: 0.12, textura: x => ((x + 60) % 16 < 1 ? -0.5 : 0) });                                                  // cumeeira
  }
  function chamine(o, x, y) {
    o.part(o.B(x, y, 18, 24, { b: 1 }), '#b4583e', { textura: (a, b) => (b % 5 === 0 || (a + (Math.floor(b / 5) % 2 ? 4 : 0)) % 8 === 0 ? -0.42 : 0) });
    o.part(o.B(x - 2, y - 4, 22, 6, { b: 1.5 }), '#a8a0a0'); o.part(o.B(x + 3, y - 3, 12, 3, { b: 0 }), '#3a2430', { linha: false });
  }

  const D = {};
  // ================= Velho Oeste
  D.casa = (o, idx) => {
    const { W, H } = o, RH = H - 58, telha = ['#c4553a', '#7f8a4c', '#a8485c'][idx % 3], frente = ['#d08a4c', '#b8a070', '#c08a5c'][idx % 3], folha = ['#3f9a6a', '#c8503c', '#4a7ac0'][idx % 3];
    casaBase(o, telha, frente, RH);
    chamine(o, W - 52, 8);
    porta(o, W / 2 - 10, H - 42, 20, 31, '#8a4e2c');
    for (const x of [26, W - 50]) janela(o, x, H - 41, 24, 16, folha);
    for (const x of [26, W - 50]) { o.part(o.B(x - 1, H - 20, 26, 6, { b: 1 }), '#a86038'); for (let i = 0; i < 6; i++) { o.part(o.E(x + 2 + i * 4, H - 22, 2.2, 2.2), i % 2 ? '#4f9a3e' : '#69b84a', { linha: false }); } for (let i = 0; i < 6; i++) { const c = ['#ff5a7a', '#ffd84a', '#ffffff'][i % 3]; o.p(x + 2 + i * 4, H - 24 + i % 2, c); o.p(x + 3 + i * 4, H - 24 + i % 2, c); } }   // floreira
    for (const x of [3, W - 8]) poste(o, x, RH + 2, H - RH - 8, frente);
    lampiao(o, W / 2 + 18, H - 38);
  };
  D.saloon = o => {
    const { W, H } = o, RH = H - 62;
    casaBase(o, '#8a5a34', '#c8743c', RH);
    // letreiro grande em cima do beiral, com topo recortado
    o.part(o.uni(o.B(20, RH - 27, W - 40, 32, { b: 2 }), o.B(W / 2 - 60, RH - 33, 120, 10, { b: 2, r: 4 })), '#a8382e');
    o.part(o.B(26, RH - 22, W - 52, 22, { b: 1.5 }), '#ffd878');
    letreiro(o, 'SALOON', W / 2, RH - 18, '#8a2418', 2, '#fff6cc');
    for (const x of [38, W - 39]) { const e = '#e0982a'; o.part(o.E(x, RH - 11, 5, 5), e); o.p(x - 1, RH - 13, '#fff6cc'); }
    // portas de vaivém no vão escuro
    o.part(o.B(W / 2 - 19, H - 48, 38, 38, { b: 0 }), '#5a2c2a', { d: -0.5 });
    for (const x of [W / 2 - 17, W / 2 + 1]) { o.part(o.B(x, H - 38, 16, 21, { b: 1.5, r: 3 }), '#d88a40', { textura: (a, b) => (b % 4 === 0 ? -0.4 : 0.05) }); o.p(x + (x < W / 2 ? 13 : 2), H - 27, '#ffe89a'); }
    for (const x of [30, 70, W - 94, W - 54]) janela(o, x, H - 44, 24, 18, x === 30 || x === W - 54 ? '#a8382e' : null);
    for (const x of [3, W / 2 - 30, W / 2 + 25, W - 8]) poste(o, x, RH + 3, H - RH - 9, '#e0a060');
    for (const [a, b] of [[8, W / 2 - 30], [W / 2 + 30, W - 8]]) { o.part(o.Deit(a, H - 21, b - a, 3), '#e0a060'); for (let x = a + 4; x < b - 2; x += 8) o.part(o.B(x, H - 18, 2, 8, { b: 0 }), '#c8743c'); }   // guarda-corpo
    lampiao(o, W / 2 - 24, H - 47); lampiao(o, W / 2 + 23, H - 47);
  };
  D.xerife = o => {
    const { W, H } = o, RH = H - 62, cx = 66, cy = RH - 12;
    casaBase(o, '#66688a', '#a89a88', RH);
    o.part(o.B(36, RH - 25, W - 72, 28, { b: 2 }), '#6a4a34'); o.part(o.B(41, RH - 21, W - 82, 20, { b: 1.5 }), '#f0e4c4');
    letreiro(o, 'XERIFE', W / 2 + 16, RH - 18, '#4a2c28', 2, '#ffffff');
    // estrela de seis pontas com volume
    const tri = s => (x, y) => { const v = (y - cy) * s; return v < 5.6 && v > -11 && Math.abs(x - cx) < (v + 11) * 0.6; };
    const estrela = o.corta(o.E(cx, cy, 12, 12, 2.6), (x, y) => tri(1)(x, y) || tri(-1)(x, y));
    o.part(estrela, '#f5b820'); for (let a = 0; a < 6; a++) o.part(o.E(cx + Math.sin(a * Math.PI / 3) * 10.4, cy - Math.cos(a * Math.PI / 3) * 10.4, 1.7, 1.7), '#ffd23e'); o.part(o.E(cx, cy, 3.4, 3.4), '#ffe070');
    porta(o, W / 2 - 11, H - 45, 22, 35, '#7a4a30');
    janela(o, 34, H - 42, 26, 18, '#5a6a9a');
    // cela com grade
    o.part(o.B(W - 74, H - 46, 40, 26, { b: 2 }), '#8a8494'); o.part(o.B(W - 71, H - 43, 34, 20, { b: 0 }), '#3a2c48', { d: -0.4 });
    for (let x = W - 69; x < W - 38; x += 6) o.part(o.Cil(x, H - 43, 3, 20), '#b8c0d0');
    o.part(o.B(96, H - 40, 16, 18, { b: 1 }), '#f0e0b0'); for (const y of [H - 37, H - 25]) o.fila(99, 108, y, '#8a5a3a'); o.part(o.E(103.5, H - 31, 3, 3.4), '#c89060'); o.fila(100, 107, H - 34, '#5a3418');                 // cartaz de procurado
    for (const x of [3, W - 8]) poste(o, x, RH + 3, H - RH - 9, '#c0b09a');
  };
  D.barris = o => {
    for (let b = 0; b < o.W; b += 48) {
      const x = b + 24;
      o.part(o.uni(o.Cil(b + 6, 7, 36, 36, 3), o.E(x, 42, 18, 4.5)), '#c47838', { textura: (a, c) => { const u = Math.asin(Math.max(-1, Math.min(1, (a - x + 0.5) / 21))); return (Math.abs(u * 4.4 - Math.round(u * 4.4)) < 0.1 ? -0.42 : 0); } });
      for (const y of [15, 35]) o.part(o.corta(o.E(x, y, 21.5, 5.6, 2.2), (a, c) => c > y + 1.4 && (((a - x) / 21.5) ** 2 + ((c - y - 1) / 5) ** 2 > 0.62 || c > y + 3)), '#8a92a8', { d: 0.12 });       // aros
      o.part(o.E(x, 7.5, 18, 6.4), '#a05c2c'); o.part(o.E(x, 7.5, 15.4, 4.8), '#e0a058', { linha: false, th: [-0.9, -0.6, 0.35, 0.95], textura: a => (Math.round(a - x + 50) % 7 === 0 ? -0.7 : 0) });
      o.part(o.E(x + 3, 8, 2, 1.3), '#5a2c1c', { linha: false });
      o.p(x - 12, 22, '#fff0c0'); o.p(x - 12, 23, '#fff0c0'); o.p(x - 11, 28, '#ffe0a0');
    }
  };
  D.carroca = o => {
    const { W } = o;
    o.part(o.C(-19, 58, 2, 8, 62, 2.4), '#a8683a'); o.part(o.C(-19, 51, 1.7, -19, 65, 1.7), '#a8683a');                       // varal
    o.part(o.B(8, 52, W - 14, 26, { b: 2 }), '#c8743c', { textura: deitadas(8, 5) });                                         // caixa
    for (const x of [14, W / 2, W - 16]) o.part(o.B(x, 52, 5, 26, { b: 1 }), '#8a4e2c');
    for (const x of [30, W - 30]) o.part(o.E(x, 79, 13, 13), '#5a3424', { d: -0.3 });
    // lona estufada, com arcos por baixo do pano e a boca aberta na frente
    const lona = o.corta(o.E(W / 2 + 2, 48, W / 2 - 4, 47, 4), (x, y) => y < 56 + Math.sin(x * 0.26) * 1.5);
    o.part(lona, '#f2e2c0', { th: [-0.05, 0.3, 0.6, 0.93], textura: (x, y) => { const u = (x - 10) % 30; return u < 2 ? 0.22 : u > 24 ? -0.24 : u > 20 ? -0.1 : 0; } });
    for (let x = 14; x < W - 8; x += 10) { o.p(x, 53, '#8a5a34'); o.p(x + 1, 54, '#8a5a34'); }                                  // amarras
    o.part(o.E(12, 34, 7, 19, 2.4), '#d8c498'); o.part(o.E(12.5, 35, 4.4, 15.5, 2.4), '#5a2c3a', { d: -0.45 });
    o.part(o.B(W / 2 + 18, 24, 15, 13, { b: 1, r: 2 }), '#d8a468'); o.fila(W / 2 + 21, W / 2 + 29, 30, '#a06a3a'); o.col(W / 2 + 25, 27, 33, '#a06a3a');  // remendo
    // rodas de raios
    for (const x of [30, W - 30]) {
      const aro = (a, r1, r2) => o.corta(o.E(x, 79, a, a), (u, v) => { const d = Math.hypot(u - x, v - 79); return d >= r1 && d <= r2; });
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.2; o.part(o.C(x, 79, 1.4, x + Math.cos(a) * 14, 79 + Math.sin(a) * 14, 1.2), '#d8944c'); }
      o.part(aro(17, 13, 17), '#b8642e'); o.part(aro(18, 16.4, 18.2), '#8a92a8'); o.part(o.E(x, 79, 4.4, 4.4), '#e0a058'); o.part(o.E(x, 79, 1.8, 1.8), '#8a92a8');
    }
  };
  D.cacto = (o, idx) => {
    const c = '#4aa644', gomo = (x0, f = 2.4) => (x, y) => { const u = Math.abs(((x - x0) / f) % 2); return u < 0.5 ? -0.26 : u > 1 && u < 1.5 ? 0.12 : 0; };
    if (idx % 2) { o.part(o.uni(o.C(38, 29, 5, 27, 33, 5), o.C(39, 14, 5, 39, 28, 5)), c, { textura: gomo(39) }); }
    else o.part(o.uni(o.C(39, 26, 5, 27, 30, 5), o.C(40, 8, 5, 40, 25, 5)), c, { textura: gomo(40) });
    o.part(o.uni(o.C(9, 32, 4.8, 20, 36, 4.8), o.C(8, 17, 4.8, 8, 31, 4.8)), c, { d: 0.04, textura: gomo(8) });
    o.part(o.C(24, 3, 8.6, 24, 41, 9), c, { textura: gomo(24, 2.8) });
    for (const [x, y] of [[21, 6], [27, 12], [19, 18], [25, 23], [30, 30], [20, 32], [26, 38], [8, 20], [6, 28], [40, 17], [38, 24]]) { o.sobre(x, y, '#fff6c8'); o.sobre(x + 1, y - 1, '#fff6c8'); }
    const flor = (x, y, cor) => { for (const [a, b] of [[-2.6, 0.4], [2.6, 0.4], [-1.5, -2], [1.5, -2]]) o.part(o.E(x + a, y + b, 2.1, 2.1), cor); o.part(o.E(x, y, 1.4, 1.4), '#ffe04a', { linha: false }); };
    flor(24, -6, '#ff5a96'); flor(idx % 2 ? 39 : 40, idx % 2 ? 8 : 2, '#ffa03a');
    for (const [x, r] of [[13, 3.4], [34, 4], [40, 2.6]]) o.part(o.E(x, 46, r, r * 0.7), '#b08a70');                              // pedrinhas no pé
  };
  const fio = s => (x, y) => (rnd(Math.round(x * 0.5 + y * 0.15), Math.round(y / 4) + s) - 0.5) * 0.62;
  const fardo = (o, x, y, w, h, s) => {
    o.part(o.B(x, y + 9, w, h - 9, { b: 1.5, r: 2 }), '#dca82e', { d: -0.12, textura: fio(s) });
    o.part(o.B(x, y, w, 11, { b: 1, r: 2, n: [0, -0.6, 0.8] }), '#eec04a', { textura: fio(s + 9) });
    for (const u of [w * 0.28, w * 0.72]) { o.part(o.B(x + u, y, 3, h, { b: 0 }), '#c0503a', { textura: (a, b) => (b % 3 === 0 ? -0.35 : 0.1) }); }
    for (let i = 0; i < w; i += 5) { const v = rnd(i, s); o.p(x + i, y - 1 - v * 2, '#ffe28a'); o.p(x + i + 1, y - 1, '#d89a2a'); if (v > 0.5) { o.p(x + i, y + h, '#c88a24'); o.p(x + i + 1, y + h + 1, '#ffd86a'); } }
  };
  D.feno = o => {
    const { W } = o;
    fardo(o, 1, 12, W / 2 - 3, 35, 1); fardo(o, W / 2 + 2, 12, W / 2 - 3, 35, 4);
    fardo(o, W / 2 - 25, -6, 50, 28, 7);
  };
  D.poco = o => {
    const pedra = (x, y) => { const j = Math.floor(y / 8), q = (x + (j % 2 ? 7 : 0)) % 14; return y - j * 8 < 1 || q < 1 ? -0.55 : (rnd(Math.floor((x + (j % 2 ? 7 : 0)) / 14), j) - 0.5) * 0.36; };
    o.part(o.uni(o.Cil(7, 50, 82, 30), o.E(48, 79, 41, 14)), '#a8a2a8', { textura: pedra });
    // borda de pedras com a água dentro
    for (let a = 0; a < 18; a++) { const g = a / 18 * Math.PI * 2 - Math.PI / 2, s = a % 2 ? a : 18 - a; const h = s / 18 * Math.PI * 2 - Math.PI / 2; o.part(o.E(48 + Math.cos(h) * 35, 50 + Math.sin(h) * 18, 7.6, 5.6, 2.6), rnd(s, 2) > 0.5 ? '#c4bec0' : '#aeb0bc'); }
    o.part(o.E(48, 50, 29, 13.4), '#2a4a78', { d: -0.6 }); o.part(o.E(48, 53, 26, 10), '#2f8ad0', { linha: false, th: [-0.8, -0.3, 0.55, 0.96], textura: (x, y) => (Math.sin(x * 0.34 + y * 1.3) > 0.86 ? 0.5 : 0) });
    // madeirame, corda e balde
    for (const x of [4, 84]) { o.part(o.Cil(x, 12, 8, 52), '#b06a38'); o.p(x + 3, 60, '#ffe0a0'); }
    o.part(o.Deit(4, 20, 88, 6), '#c88048'); o.part(o.Deit(38, 18, 20, 10), '#d8b478', { textura: x => (Math.round(x) % 3 === 0 ? -0.4 : 0) });
    for (let y = 27; y < 37; y++) o.p(48 + (y % 4 < 2 ? 0 : 1), y, y % 2 ? '#e8cc94' : '#a8844c');
    o.part(o.corta(o.E(48, 37, 6, 6), (x, y) => y < 37 && Math.hypot(x - 48, y - 37) > 4.4), '#8a92a8');
    o.part(o.uni(o.Cil(40, 38, 16, 11), o.E(48, 49, 7.4, 2.6)), '#a85c30', { textura: x => (Math.round(x) % 4 === 0 ? -0.35 : 0) }); o.part(o.Cil(39, 41, 18, 3), '#98a2b8'); o.part(o.E(48, 38, 8, 2.6), '#5a3040', { d: -0.3 });
    // telhadinho
    o.part(o.B(-4, -6, 104, 24, { b: 0, n: [0, -0.2, 0.95] }), '#c4553a', { textura: ripas(8, 15, 24) }); o.part(o.Deit(-6, 15, 108, 5), '#a04430'); o.part(o.Deit(-6, -9, 108, 6), '#d86a48');
  };

  // ================= Praia
  D.barco = o => {
    const { W, H } = o, cy = H / 2 - 5, L = W - 8, casco = (f, e) => { const g = (X, Y) => {
      const x = X - M, y = Y - M, u = (x - 2) / L; if (u < 0 || u > 1) return null;
      const meia = (H / 2 - 9 - e) * (u < 0.16 ? 0.66 + 0.34 * Math.sin(u / 0.16 * Math.PI / 2) : u > 0.55 ? Math.sqrt(Math.max(0, 1 - ((u - 0.55) / 0.45) ** 2.1)) : 1) , v = (y - cy) / meia;
      if (x < 2 + e || Math.abs(v) > 1 || u > 1 - e / L * 1.3) return null; return f(v, u); }; g.caixa = [M, M - 4, M + W, M + H]; return g; };
    const desce = casco((v, u) => [0.1 + u * 0.3, 0.12, 0.8], 0); desce.caixa[1] += 9;
    const baixo = (X, Y) => desce(X, Y - 9); baixo.caixa = [M, M, M + W, M + H + 9];
    o.part(baixo, '#e0483a', { d: -0.08 }); const faixa = (X, Y) => desce(X, Y - 5); faixa.caixa = baixo.caixa; o.part(faixa, '#fff4e0', { d: 0.06 });
    o.part(casco((v, u) => [u > 0.6 ? 0.3 : 0, v, 0.55], 0), '#c8803e', { textura: x => (Math.round(x) % 26 === 0 ? -0.4 : 0) });               // borda
    o.part(casco(v => [0, -v * 0.9, 0.7], 7), '#8a4e2e', { d: -0.22, textura: deitadas(7, 2) });                                            // fundo, com a borda de cima fazendo sombra
    for (const x of [26, 72, 118]) o.part(o.B(x, cy - 28, 13, 56, { b: 2 }), '#e0a45c', { textura: tabuas(6, x) });
    o.part(o.C(54, cy - 40, 2, 96, cy + 34, 2), '#f0c888'); o.part(o.E(99, cy + 39, 5, 8), '#f0c888'); o.part(o.C(108, cy - 38, 2, 60, cy + 32, 2), '#f0c888'); o.part(o.E(57, cy + 37, 5, 8), '#f0c888');   // remos
    o.part(o.corta(o.E(146, cy + 2, 10, 10), (x, y) => Math.hypot(x - 146, y - cy - 2) > 4.6), '#fff4e0', { outra: ['#ff5a3a', (x, y) => { const a = Math.atan2(y - cy - 2, x - 146) + Math.PI; return Math.floor(a / (Math.PI / 4)) % 2 === 0; }] });   // boia
  };
  D.quiosque = o => {
    const { W, H } = o, RH = H - 34;
    o.part(o.B(3, RH - 8, W - 6, 30, { b: 0 }), '#5a2c3a', { d: -0.4 });                                                      // interior na sombra
    for (let x = 12, i = 0; x < W - 14; x += 9, i++) {                                                                     // garrafas e frutas na prateleira
      if (i % 3 === 2) o.part(o.E(x + 2, RH + 9, 4, 4), ['#ff8a2a', '#ffd23e', '#5ac04a'][(i / 3 | 0) % 3]);
      else { const c = ['#3fae6a', '#e8473c', '#4a9af0', '#ffb93e'][i % 4]; o.part(o.B(x, RH + 5, 5, 9, { b: 1, r: 1 }), c); o.part(o.B(x + 1, RH + 1, 3, 5, { b: 0 }), c); o.p(x + 1, RH + 7, '#ffffff'); }
    }
    o.part(o.B(0, H - 21, W, 6, { b: 1.5, n: [0, -0.6, 0.8] }), '#f0b468');
    o.part(o.B(3, H - 15, W - 6, 14, { b: 1 }), '#3fb8b0', { outra: ['#fff4e0', x => Math.floor(x / 9) % 2 === 0], textura: (x, y) => (x % 9 < 1 ? -0.35 : y < H - 12 ? -0.3 : 0) });
    for (const x of [2, W - 9]) { o.part(o.Cil(x, RH - 4, 7, H - RH + 3), '#c08a4c', { textura: (a, b) => (b % 9 === 0 ? -0.5 : 0) }); }
    // telhado de palha em camadas, com franja solta
    const franja = (y0, y1, e, s) => o.part(o.corta(o.B(-6 - e, y0, W + 12 + 2 * e, y1 - y0 + 5, { b: 0, n: [0, -0.15, 0.95] }), (x, y) => y < y1 + rnd(Math.floor(x / 2), s) * 5), '#e0a83c', { textura: palha(9, s) });
    franja(RH * 0.62, RH, 1.5, 3); franja(RH * 0.3, RH * 0.66, 0, 5); franja(-6, RH * 0.34, -2, 8);
    o.part(o.Deit(-6, -9, W + 12, 8), '#b8742c', { textura: (x, y) => ((x + y) % 5 < 1 ? -0.4 : 0) });
    // prancha encostada
    o.part(o.E(W - 24, H - 22, 6.5, 24, 2.2), '#ff6a8a', { outra: ['#fff4e0', x => Math.abs(x - W + 24) < 1.6] }); o.part(o.E(W - 24, H - 32, 4, 2), '#ffd23e', { linha: false });
  };
  D.guardasol = (o, idx) => {
    const [a, b, toalha] = [['#f0483c', '#fff4e0', '#3b8af0'], ['#3b7ff0', '#fff4e0', '#ff6a9a'], ['#ffc62e', '#fff4e0', '#35b870'], ['#2fb46a', '#ffd23e', '#ff8a3a']][idx % 4], cx = 48, cy = 41, R = 40;
    o.part(o.B(6, 56, 34, 38, { b: 1 }), toalha, { outra: ['#fff4e0', (x, y) => y % 12 < 4], d: 0.05, dobras: [[8, 84, 26, 88, 0.3]] }); for (let x = 7; x < 40; x += 3) o.p(x, 94, '#fff4e0');
    o.part(o.E(67, 86, 7, 7), '#fff4e0', { outra: ['#ff5a4a', (x, y) => Math.floor((Math.atan2(y - 84, x - 65) + Math.PI) / (Math.PI / 3)) % 2 === 0] });                          // bola
    // pano: cúpula em gomos, cada um com a barriga dele e a borda ondulada
    const gomo = (x, y) => (Math.atan2(y - cy, x - cx) + Math.PI + 0.2) / (Math.PI / 4), fr = g => g - Math.floor(g);
    o.part(o.corta(o.E(cx, cy, R, R), (x, y) => Math.hypot(x - cx, y - cy) < R - 1.6 + Math.sin(fr(gomo(x, y)) * Math.PI) * 1.6), a, {
      outra: [b, (x, y) => Math.floor(gomo(x, y)) % 2 === 0], th: [-0.62, -0.12, 0.6, 0.95], textura: (x, y) => { const d = Math.hypot(x - cx, y - cy), f = fr(gomo(x, y)); return d < 6 ? 0 : (f < 0.07 || f > 0.95 ? -0.36 : f < 0.4 ? 0.07 : f > 0.75 ? -0.09 : 0) + (d > R - 5 ? -0.16 : 0); } });
    o.part(o.E(cx, cy, 3.6, 3.6), '#c08a4c'); o.p(cx - 1, cy - 2, '#ffffff');
  };
  D.coqueiro = o => {
    // tronco curvo em anéis
    for (let s = 0; s < 9; s++) { const u = s / 8, x = 17 + u * 9 - Math.sin(u * 3) * 2; o.part(o.E(x, 45 - s * 4, 6.4 - u * 1.8, 3.6, 2.4), s % 2 ? '#b8804a' : '#a87040'); }
    // folhas: nervura arqueada com pontas de um lado e do outro
    const folha = (ang, comp, cor, d = 0) => {
      const p = u => [26 + Math.cos(ang) * comp * u, 9 + Math.sin(ang) * comp * u * 0.72 + u * u * 13], fs = [];
      for (let i = 1; i <= 7; i++) { const u = i / 7.4, [x, y] = p(u), [x2, y2] = p(u + 0.08), g = Math.atan2(y2 - y, x2 - x), t = 9.5 * Math.sin(Math.PI * (0.22 + u * 0.72)); for (const s of [-1, 1]) fs.push(o.C(x, y, 1.9, x + Math.cos(g + s * 0.95) * t, y + Math.sin(g + s * 0.95) * t + 1.5, 0.8)); }
      o.part(o.uni(...fs), cor, { d: d - 0.12 });
      for (let u = 0; u < 1; u += 0.03) { const [x, y] = p(u); o.sobre(x, y, tons(cor)[3]); }
    };
    folha(-1.9, 24, '#2f9a48'); folha(-1.1, 26, '#2f9a48'); folha(2.9, 30, '#35a84e'); folha(0.25, 30, '#35a84e'); folha(-2.6, 28, '#3fb858', 0.05); folha(-0.45, 28, '#3fb858', 0.05); folha(2.3, 25, '#4ac45e', 0.05); folha(0.95, 25, '#4ac45e', 0.05);
    for (const [x, y] of [[21, 14], [31, 15], [26, 17]]) { o.part(o.E(x, y, 4.2, 4.4), '#9a5a34'); o.p(x - 1, y - 2, '#ffe0b0'); }
  };
  D.castelo = o => {
    const c = '#ecc06a', grao = (x, y) => (rnd(x, y) - 0.5) * 0.3;
    o.part(o.E(24, 41, 27, 7.5), c, { d: -0.12, textura: grao });
    const torre = (x, y, w, h) => {
      o.part(o.Cil(x, y, w, h), c, { textura: grao });
      for (let i = 0; i < 3; i++) o.part(o.B(x - 1 + i * (w - 2) / 2.4, y - 5, 3.6, 6, { b: 1 }), c, { d: 0.05 });
      o.part(o.Deit(x - 1, y, w + 2, 4), c); o.part(o.C(x + w / 2, y + 9, 1.2, x + w / 2, y + 12, 1.2), '#7a4638', { linha: false });
    };
    torre(16, 5, 15, 24); torre(1, 14, 13, 28); torre(34, 14, 13, 28);
    o.part(o.B(10, 25, 28, 18, { b: 1.5 }), c, { textura: (x, y) => grao(x, y) + (Math.floor(y / 5) !== Math.floor((y - 1) / 5) || (x + (Math.floor(y / 5) % 2) * 4) % 8 < 1 ? -0.24 : 0) });
    for (let x = 11; x < 37; x += 6) o.part(o.B(x, 21, 4, 5, { b: 1 }), c, { d: 0.05 });
    o.part(o.uni(o.E(24, 35, 5, 5), o.B(19, 35, 10, 8, { b: 0 })), '#6a3a34', { d: -0.4 });
    o.part(o.Cil(23, -13, 2, 14), '#8a5a4a'); o.part(o.corta(o.E(25, -9, 12, 5, 3), (x, y) => x > 24 && Math.abs(y + 9) < 5 - (x - 24) * 0.36), '#ff4a4a');
    o.part(o.Cil(-5, 34, 10, 11), '#3b8af0'); o.part(o.E(0, 34, 5.4, 2), '#7ab8ff'); o.part(o.C(6, 45, 1.2, 14, 47, 1.2), '#ff6a3a'); o.part(o.E(44, 45, 3, 2.4), '#ffb0b8'); o.p(43, 44, '#ffffff');                 // balde, pá e concha
  };
  D.torre = o => {
    const { W, H } = o, mad = '#d8904c';
    o.part(o.B(6, H - 38, W - 12, 34, { b: 0 }), '#6a3c40', { d: -0.45 });
    o.part(o.C(8, H - 36, 2, W - 10, H - 5, 2), '#a8643a'); o.part(o.C(W - 10, H - 36, 2, 8, H - 5, 2), '#a8643a');
    for (const x of [3, W - 12]) o.part(o.Cil(x, H - 40, 9, 40), mad);
    for (const x of [W / 2 - 14, W / 2 + 11]) o.part(o.C(x, H - 38, 1.8, x, H - 2, 1.8), mad); for (let y = H - 33; y < H - 2; y += 7) o.part(o.Deit(W / 2 - 13, y, 26, 4), '#f0b468');    // escada
    // cabine
    o.part(o.B(2, 8, W - 4, H - 46, { b: 1.5 }), '#fff4e4', { textura: tabuas(8, 1) });
    o.part(o.B(12, 17, W - 24, 15, { b: 1 }), '#c8503c'); o.part(o.B(15, 19, W - 30, 11, { b: 0 }), '#48a8e0', { linha: false, textura: (x, y) => ((x + y) % 26 < 7 ? 0.35 : y < 22 ? -0.2 : 0) }); o.col(W / 2, 19, 29, '#c8503c');
    o.part(o.B(2, 35, W - 4, 17, { b: 1.5 }), '#f0483c'); letreiro(o, 'SOS', W / 2, 38, '#ffffff', 2, '#8a1c2c');
    o.part(o.Deit(-3, H - 43, W + 6, 6), mad);
    o.part(o.corta(o.E(W - 9, 58, 8, 8), (x, y) => Math.hypot(x - W + 9, y - 58) > 3.6), '#fff4e0', { outra: ['#ff5a3a', (x, y) => Math.floor((Math.atan2(y - 58, x - W + 9) + Math.PI) / (Math.PI / 4)) % 2 === 0] });
    // toldo listrado
    o.part(o.corta(o.B(-6, -9, W + 12, 22, { b: 0, n: [0, -0.35, 0.9] }), (x, y) => y < 9 || y < 9 + Math.sin(((x + 6) % 12) / 12 * Math.PI) * 4), '#f0483c', { outra: ['#fff4e4', x => Math.floor((x + 6) / 12) % 2 === 0], textura: (x, y) => 0.1 - (y + 9) * 0.025 + ((x + 6) % 12 < 1 ? -0.25 : 0) });
    o.part(o.Deit(-6, -12, W + 12, 5), '#d83a34');
    o.part(o.Cil(W - 14, -22, 3, 12), '#98a2b8'); o.part(o.corta(o.E(W - 1, -17, 11, 5.4, 4), (x, y) => y > -23 + Math.sin(x * 0.5) && y < -12 + Math.sin(x * 0.5)), '#ff5a3a');
  };

  // ================= Cemitério (a noite escurece tudo por cima: as cores daqui são mais claras do que parecem no jogo)
  const PEDRA = '#a9a6ba', MUSGO = '#5f9a4c';
  const alvenaria = (larg, alt, s = 0) => (x, y) => { const j = Math.floor(y / alt), X = x + (j % 2 ? larg / 2 : 0), q = Math.floor(X / larg), v = y - j * alt; return v < 1 || X - q * larg < 1 ? -0.5 : (rnd(q + s, j) - 0.5) * 0.34 + (v < 2 ? 0.14 : 0); };
  const gasta = (s = 0) => (x, y) => { const v = rnd(Math.floor(x / 2) + s, Math.floor(y / 2)); return v > 0.93 ? -0.22 : v < 0.05 ? 0.16 : 0; };
  // vão em arco: chapa cortada em meia-lua no alto
  const arco = (o, x, y, w, h, q = { b: 1 }) => o.corta(o.B(x, y, w, h, q), (a, b) => b >= y + w / 2 || Math.hypot(a + 0.5 - x - w / 2, b + 0.5 - y - w / 2) <= w / 2);
  function musgo(o, x, y, w, s = 0) {                         // almofada de musgo com fios pendurados
    for (let i = 0; i < w; i += 3) { o.part(o.E(x + i, y, 2.6, 1.9), MUSGO, { linha: false, d: 0.1 }); if (rnd(i, s) > 0.55) o.col(x + i, y + 1, y + 2 + rnd(s, i) * 5, '#3f7440'); }
  }
  function vela(o, x, y, h) {                                 // y = pé da vela
    o.part(o.E(x + 2, y, 4, 1.6), '#e8dcc0'); o.part(o.Cil(x, y - h, 4, h), '#fff0d0'); o.p(x, y - h + 3, '#ffffff'); o.p(x, y - h + 4, '#ffffff');
    o.part(o.E(x + 2, y - h - 4, 2.1, 3.6), '#ffa52e', { d: 0.3 }); o.p(x + 1, y - h - 3, '#fff8d0'); o.p(x + 2, y - h - 3, '#fff8d0'); o.p(x + 2, y - h - 4, '#fff8d0');
  }
  function caveira(o, x, y, r) {
    o.part(o.uni(o.E(x, y, r, r * 0.92), o.B(x - r * 0.55, y + r * 0.4, r * 1.1, r * 0.75, { b: 1, r: 1 })), '#e8e0d0');
    for (const s of [-1, 1]) o.part(o.E(x + s * r * 0.42, y + r * 0.08, r * 0.28, r * 0.3), '#3a2440', { d: -0.4, linha: false });
    for (let i = -1; i <= 1; i++) o.col(x + Math.round(i * r * 0.32), y + r * 0.75, y + r * 1.05, '#6a5468');
  }
  D.lapide = (o, idx) => {
    const forma = idx % 3, lt = gasta(idx * 7);
    // terra remexida e degrau
    o.part(o.E(24, 45, 23, 4.6), '#7a5440', { d: -0.1, textura: (x, y) => (rnd(x, y) - 0.5) * 0.5 });
    o.part(o.B(6, 38, 36, 7, { b: 1.5 }), '#8a879c');
    if (forma === 1) {                                        // cruz celta
      o.part(o.B(11, 31, 27, 9, { b: 1.5 }), '#9c99ae');       // segundo degrau
      o.part(o.uni(o.B(20, -7, 9, 47, { b: 1.5 }), o.B(7, 7, 35, 9, { b: 1.5 })), PEDRA, { textura: lt });
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, g = u => [24.5 + Math.cos(a + u) * 12, 11.5 + Math.sin(a + u) * 12]; o.part(o.uni(...[0.45, 0.7, 0.95].map(u => o.C(...g(u), 2.2, ...g(u + 0.2), 2.2))), '#bcb8cc'); }
      o.part(o.E(24.5, 11.5, 3.6, 3.6, 2), '#d6d2e0');
      musgo(o, 9, 7, 7, idx); musgo(o, 14, 32, 8, idx + 3);
    } else if (forma === 0) {                                 // topo redondo, com moldura e inscrição
      o.part(arco(o, 8, -3, 32, 43, { b: 2 }), PEDRA, { textura: lt }); o.part(arco(o, 12, 1, 24, 35, { b: 1 }), '#bcb8cc', { linha: false, textura: lt });
      o.part(o.B(22, 5, 4, 12, { b: 0 }), '#77738c', { linha: false }); o.part(o.B(18, 8, 12, 4, { b: 0 }), '#77738c', { linha: false });
      for (const [a, b, y] of [[16, 32, 21], [18, 30, 25], [16, 31, 29]]) { o.fila(a, b, y, '#706c86'); o.fila(a, b, y + 1, '#dcd8e8'); }
      musgo(o, 10, 36, 12, idx);
    } else {                                                  // lasca de pedra torta e rachada, com caveira
      const torta = o.corta(o.B(6, -4, 36, 44, { b: 2 }), (x, y) => y > -3 + Math.abs(x - 20) * 0.62 && x > 7 + (y < 10 ? (10 - y) * 0.15 : 0) && !(x > 34 && y < 14 + (x - 34) * 1.2));
      o.part(torta, '#9c9ab4', { textura: lt }); caveira(o, 23, 14, 7.5);
      for (const [a, b, y] of [[14, 33, 27], [17, 30, 31]]) { o.fila(a, b, y, '#66627e'); o.fila(a, b, y + 1, '#d0ccde'); }
      let x = 35; for (let y = 15; y < 31; y++) { x += rnd(y, 4) > 0.6 ? 1 : rnd(y, 4) < 0.35 ? -1 : 0; o.p(x, y, '#5a5672'); o.p(x + 1, y, '#cac6da'); }
      musgo(o, 9, 36, 8, idx);
    }
    if (idx % 2) {                                            // visita recente: velas e flores
      vela(o, 36, 46, 11); vela(o, 42, 47, 7);
      for (const [x, y, c] of [[4, 43, '#ff5a86'], [9, 45, '#ffd84a'], [1, 46, '#ff8ab0']]) { o.part(o.C(x + 2, y + 3, 1, x, y, 1), '#5fae4c', { linha: false }); o.part(o.E(x, y - 1, 2.8, 2.6), c); o.p(x, y - 1, '#ffffff'); }
    } else if (idx % 6 === 2) {                               // alguém querendo sair
      const c = '#8fc45a'; o.part(o.C(9, 46, 3.4, 8, 38, 3), c); for (const [a, b] of [[3, 33], [7, 30], [11, 31]]) o.part(o.C(8, 37, 1.9, a, b, 1.5), c); o.part(o.C(9, 38, 1.7, 14, 36, 1.4), c);
      for (const [x, r] of [[3, 2.6], [9, 3], [14, 2.6]]) o.part(o.E(x, 47, r, r * 0.7), '#7a5440');
    }
  };
  D.tumulo = (o, idx) => {
    const { W } = o, aberto = idx % 2;
    o.part(o.B(1, 26, W - 2, 21, { b: 1.5 }), '#8a879e', { textura: alvenaria(24, 10, 3) });
    for (const x of [1, W / 2 - 5, W - 11]) o.part(o.B(x, 26, 10, 21, { b: 1.5 }), '#9c99ae');
    o.part(o.B(2, 5, W - 4, 24, { b: 1 }), '#3a2c4c', { d: -0.5 });                                                            // caixa escura por dentro
    const L = aberto ? W - 20 : W + 2;
    if (aberto) { for (const x of [W - 13, W - 6]) { o.part(o.E(x, 14, 2.9, 3.2), '#ffe04a', { d: 0.35 }); o.p(x, 14, '#5a1c2c'); o.p(x, 15, '#5a1c2c'); }   // olhos espiando
      for (let i = 0; i < 3; i++) o.part(o.C(W - 16 + i * 5, 29, 1.9, W - 16 + i * 5, 24, 1.7), '#8fc45a'); }                                             // dedos na borda
    const inclina = aberto ? 0.05 : 0, tampa = o.corta(o.B(-1, -2, L, 27, { b: 2, n: [0, -0.35, 0.92] }), (x, y) => !aberto || x < L - 3 - y * 0.18);
    o.part(tampa, '#b4b1c4', { textura: gasta(idx) }); o.part(o.B(-1, 23, L - (aberto ? 7 : 0), 5, { b: 1 }), '#8f8ca4', { d: inclina });
    const cx = aberto ? 47 : W / 2;                                                                                           // cruz em relevo
    o.part(o.uni(o.B(cx - 18, 8, aberto ? 36 : 42, 6, { b: 1.5 }), o.B(cx - 9, 2, 6, 18, { b: 1.5 })), '#d2cede');
    musgo(o, W - 38, 25, 12, idx); musgo(o, 27, 24, 6, idx + 5);
    vela(o, 12, 13, 12); vela(o, 20, 15, 8);
  };
  D.arvore = (o, idx) => {
    const c = '#b48a7c', s = idx % 2 ? -1 : 1, X = x => 24 + (x - 24) * s, g = (x0, y0, r0, x1, y1, r1) => o.C(X(x0), y0, r0, X(x1), y1, r1);
    const casca = (x, y) => (Math.sin(x * 1.5 + Math.sin(y * 0.22) * 2.2) > 0.72 ? -0.34 : Math.sin(x * 1.5 + Math.sin(y * 0.22) * 2.2) < -0.8 ? 0.14 : 0);
    // galhos de trás, tronco torto, galhos da frente
    o.part(o.uni(g(26, 8, 3, 34, -8, 1.8), g(34, -8, 1.8, 32, -19, 0.9), g(33, -5, 1.6, 42, -14, 0.9)), c, { d: -0.14 });
    o.part(o.uni(g(20, 10, 3.2, 10, -4, 2), g(10, -4, 2, 12, -17, 1), g(11, -3, 1.6, 1, -10, 1), g(5, -7, 1.1, 3, -16, 0.7)), c);
    for (const [x, r] of [[8, 3], [17, 4], [32, 4], [41, 3]]) o.part(o.C(24, 40, 5, X(x), 45, r * 0.6), c, { d: -0.08, textura: casca });
    o.part(o.uni(g(24, 41, 10, 22, 25, 7.5), g(22, 25, 7.5, 24, 6, 5), g(24, 8, 4.4, 20, -8, 2.2), g(20, -8, 2.2, 22, -20, 1)), c, { textura: casca });
    o.part(o.uni(g(27, 20, 3.4, 39, 11, 2.4), g(39, 11, 2.4, 47, 0, 1.3), g(40, 10, 1.7, 53, 9, 0.9)), c, { d: 0.06 });
    // cara nos ocos do tronco
    for (const [x, r] of [[18.5, 2.7], [27, 3.2]]) { o.part(o.E(X(x), 24, r, r * 1.25), '#3a1e30', { d: -0.4 }); o.p(X(x), 24, '#ffd23e'); o.p(X(x), 25, '#ffd23e'); }
    o.part(o.E(X(23), 35, 3.2, 4.6), '#3a1e30', { d: -0.4 });
    musgo(o, 13, 45, 6, idx); musgo(o, 32, 45, 7, idx + 2);
    // corvo no galho
    const k = '#4a4870', x = X(42); o.part(o.C(x - 5 * s, 4, 1.8, x - 9 * s, 7, 1.2), k); o.part(o.E(x, 1, 6, 4.6), k); o.part(o.E(x + 5 * s, -4, 3.9, 3.7), k, { d: 0.08 }); o.part(o.C(x + 8 * s, -4, 1.7, x + 12 * s, -3, 0.8), '#ffb02e'); o.p(x + 6 * s, -5, '#ffffff'); o.p(x + 6 * s, -4, '#ffe04a'); o.part(o.E(x - 2 * s, 1, 3.8, 2.8), k, { d: -0.14 });
  };
  D.abobora = (o, idx) => {
    const c = '#ff8a24';
    for (const [x, rx] of [[8, 8], [40, 8], [15, 10], [33, 10], [24, 11]]) o.part(o.E(x, 28, rx, 18 - Math.abs(x - 24) * 0.14, 2.3), c, { textura: (a, b) => (rnd(a, b) > 0.95 ? 0.18 : 0) });
    o.part(o.uni(o.C(24, 11, 4, 25, 4, 3), o.C(25, 4, 3, 31, 0, 2.2)), '#7a9a3a'); o.part(o.C(20, 11, 1.2, 11, 8, 1), '#7ac04a'); o.part(o.E(9, 9, 5, 3.4), '#69b84a'); o.fila(6, 12, 9, '#3f8a3a');
    // rosto entalhado, aceso por dentro
    const luz = (f, y0) => { o.part(f, '#7a2a10', { d: -0.35 }); return y0; };
    const brilho = f => o.part(f, '#ffc83a', { linha: false, d: 0.3, textura: (x, y) => (y > 32 ? 0.2 : 0) });
    const tri = (cx, cy, r, s = 0) => o.corta(o.B(cx - r, cy - r, r * 2, r * 2, { b: 0 }), (x, y) => Math.abs(x + 0.5 - cx) < (y - cy + r) * 0.62 + 0.4 && y < cy + r + s * (x - cx));
    if (idx % 2) { for (const x of [15, 33]) { luz(o.E(x, 23, 5.4, 6)); brilho(o.E(x, 24, 4, 4.6)); o.part(o.E(x + (x < 24 ? 1.5 : -1.5), 24, 1.5, 1.9), '#7a2a10', { linha: false }); } luz(o.E(24, 37, 6, 5.4)); brilho(o.E(24, 38, 4.4, 3.8)); }    // assustada
    else {
      for (const [x, s] of [[14, 0.4], [34, -0.4]]) { luz(tri(x, 23, 6.6, s)); brilho(tri(x, 24, 4.6, s)); } luz(tri(24, 30, 2.8));
      const boca = (r, d) => o.corta(o.E(24, 30, r, r * 0.78), (x, y) => y > 32 + d && !(((x > 16 && x < 21) || (x > 29 && x < 33)) && y < 36) && !(x > 22 && x < 27 && y > 38 + (d ? -1 : 0)));
      luz(boca(17, 0)); brilho(boca(15, 1));
    }
    o.p(16, 14, '#fff0b0'); o.p(17, 14, '#fff0b0'); o.p(15, 15, '#fff0b0');
  };
  D.anjo = o => {
    const { W, H } = o, cx = W / 2, m = '#c8c4d8';
    // pedestal em três degraus
    o.part(o.B(1, H - 14, W - 2, 14, { b: 2 }), '#8a879e', { textura: alvenaria(24, 14, 5) });
    o.part(o.B(3, H - 20, W - 6, 8, { b: 1.5, n: [0, -0.6, 0.8] }), '#9c99ae');
    o.part(o.B(14, H - 40, W - 28, 24, { b: 2 }), PEDRA, { textura: gasta(3) }); o.part(o.B(10, H - 45, W - 20, 8, { b: 2 }), '#bcb8cc');
    o.part(o.B(26, H - 34, W - 52, 14, { b: 1 }), '#e0a840'); for (const y of [H - 30, H - 26]) o.fila(31, W - 32, y, '#8a5a24');                    // plaqueta de bronze
    // asas: três fileiras de penas, das pontas para o ombro
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) { const u = i / 6; o.part(o.C(cx + s * (12 + u * 18), 8 - u * 14, 3.6, cx + s * (15 + u * 24), 44 - u * 27, 2.6), m, { d: -0.12 }); }
      for (let i = 0; i < 6; i++) { const u = i / 5; o.part(o.C(cx + s * (10 + u * 17), 5 - u * 12, 3.4, cx + s * (12 + u * 20), 28 - u * 21, 2.6), m); }
      o.part(o.uni(o.C(cx + s * 7, 10, 4.4, cx + s * 20, -4, 4.4), o.C(cx + s * 20, -4, 4.4, cx + s * 31, -9, 3)), m, { d: 0.08 });
    }
    // túnica com pregas, braços juntos em oração, cabeça de cabelo cacheado
    const saia = o.corta(o.Cil(cx - 18, 8, 36, 44), (x, y) => Math.abs(x + 0.5 - cx) < 8 + Math.max(0, y - 22) * 0.29 + (y < 22 ? 2 : 0));
    o.part(saia, m, { textura: (x, y) => { const v = Math.sin((x - cx) * 28 / (22 + Math.max(0, y - 22))); return y > 28 ? (v > 0.55 ? -0.3 : v < -0.7 ? 0.14 : 0) : 0; } });
    o.part(o.Deit(cx - 11, 24, 22, 4), '#dcd8e8');
    for (const s of [-1, 1]) { o.part(o.C(cx + s * 11, 11, 4.4, cx + s * 9, 21, 4), m, { d: 0.04 }); o.part(o.C(cx + s * 9, 21, 3.6, cx + s * 2, 15, 2.8), m, { d: 0.06 }); }
    o.part(o.C(cx, 16, 2.8, cx, 9, 1.8), '#e4e0ee');
    o.part(o.E(cx, 0, 9, 9, 2), '#b0acc4'); for (const [x, y] of [[-8, 5], [8, 5], [-9, 0], [9, 0], [-7, -5], [7, -5], [-3, -8], [3, -8]]) o.part(o.E(cx + x, y, 3.2, 3.2, 2), '#b8b4ca');
    o.part(o.E(cx, 1, 6.2, 6.8, 2), '#dedaea'); for (const s of [-1, 1]) o.fila(cx + s * 3 - 1, cx + s * 3 + 1, 1, '#66627e'); o.fila(cx - 1, cx + 1, 5, '#7c7894');
    o.part(o.corta(o.E(cx, -17, 11, 3.6), (x, y) => ((x - cx) / 11) ** 2 + ((y + 17) / 3.6) ** 2 > 0.36), '#ffd23e', { d: 0.2 });                     // auréola
    musgo(o, 14, H - 20, 12, 2); musgo(o, W - 30, H - 45, 10, 4); musgo(o, 4, H - 2, 6, 8);
  };
  D.capela = o => {
    const { W, H } = o, RH = H - 58, cx = W / 2;
    // fachada de pedra com rodapé e contrafortes
    o.part(o.B(1, RH - 6, W - 2, H - RH + 5, { b: 0 }), '#a09db4', { textura: (x, y) => alvenaria(20, 9, 2)(x, y) - (y < RH + 8 ? 0.36 : y < RH + 11 ? 0.14 : 0) });
    o.part(o.B(-1, H - 8, W + 2, 8, { b: 1.5 }), '#8a879e');
    for (const x of [-2, 84, W - 96, W - 10]) { o.part(o.B(x, RH + 6, 12, H - RH - 6, { b: 2 }), '#b0adc2'); o.part(o.B(x - 1, RH + 22, 14, 5, { b: 1 }), '#c4c0d2'); }
    // telhado de ardósia em duas águas: a da esquerda pega a lua
    for (const [x, n, d] of [[-4, [-0.45, -0.3, 0.84], -0.2], [cx, [0.55, -0.1, 0.8], 0]]) o.part(o.B(x, 0, W / 2 + 4, RH, { b: 0, n }), '#6c64a8', { d, textura: ripas(9, 15, RH) });
    o.part(o.Deit(-5, RH - 4, W + 10, 7), '#8a84b8'); o.part(o.Deit(-5, -4, W + 10, 7), '#8a84b8', { textura: x => ((x + 60) % 14 < 1 ? -0.4 : 0) });
    for (const x of [-6, W + 1]) o.part(o.Cil(x, -2, 5, RH + 4), '#8a84b8');
    // vitrais acesos
    for (const x of [54, W - 54]) {
      o.part(arco(o, x - 15, H - 51, 30, 42), '#c4c0d2'); o.part(arco(o, x - 12, H - 48, 24, 36), '#3a2c4c', { d: -0.4 });
      const cor = ['#ff5a7a', '#ffc83a', '#4ab0ff', '#6ad07a', '#b478ff'];
      for (let a = -10; a < 10; a++) for (let b = 0; b < 32; b++) { const X = x + a, Y = H - 46 + b; if (b < 10 && Math.hypot(a + 0.5, b - 10) > 10) continue;
        const d = Math.hypot(a + 0.5, b - 12), chumbo = Math.abs(a + 0.5) < 1 && (d > 6) || Math.abs(d - 6.5) < 0.8 || (b - 20) % 7 === 0 && b > 18; if (chumbo) { o.sobre(X, Y, '#3a2c4c'); continue; }
        const q = d < 6 ? 1 : (a < 0 ? 0 : 2) + (b > 20 ? 2 : 0) + (b > 27 ? 1 : 0); o.sobre(X, Y, tons(cor[q % 5])[(a + b) % 9 < 2 ? 4 : b < 22 ? 3 : 2]); }
      o.part(o.B(x - 15, H - 10, 30, 4, { b: 1 }), '#d2cede');
    }
    // torre do sino com agulha
    o.part(o.B(cx - 27, 34, 54, H - 34, { b: 2 }), '#b4b1c6', { textura: (x, y) => alvenaria(18, 9, 6)(x, y) - (y < 42 ? 0.3 : 0) });
    for (const x of [cx - 29, cx + 22]) o.part(o.B(x, 40, 7, H - 40, { b: 1.5 }), '#c8c4d6', { textura: (a, b) => (b % 14 < 1 ? -0.4 : 0) });
    const agulha = n => s => o.corta(o.B(s < 0 ? cx - 34 : cx, -8, 34, 46, { b: 0, n }), (x, y) => Math.abs(x + 0.5 - cx) < (y + 9) * 0.72 + 1);
    o.part(agulha([-0.5, -0.3, 0.8])(-1), '#7a70bc', { d: -0.18, textura: ripas(8, 13, 90) }); o.part(agulha([0.6, 0, 0.78])(1), '#6058a0', { textura: ripas(8, 13, 90) });
    o.part(o.Deit(cx - 35, 35, 70, 6), '#9a94c8');
    o.part(o.B(cx - 2, -23, 4, 17, { b: 1 }), '#ffd23e'); o.part(o.B(cx - 7, -18, 14, 4, { b: 1 }), '#ffd23e');
    o.part(arco(o, cx - 16, 46, 32, 38), '#d2cede'); o.part(arco(o, cx - 13, 49, 26, 35), '#3a2c4c', { d: -0.5 });
    o.part(o.Cil(cx - 1, 50, 3, 8), '#a8703a'); o.part(o.uni(o.E(cx, 64, 7, 7.5), o.Cil(cx - 8, 64, 16, 8, 0), o.B(cx - 10, 71, 20, 4, { b: 1, r: 1 })), '#f0b030'); o.part(o.E(cx, 77, 2.6, 2.6), '#c07820'); o.p(cx - 4, 62, '#fff6d0'); o.p(cx - 4, 63, '#fff6d0'); o.p(cx - 5, 65, '#fff6d0');
    o.part(o.B(cx - 18, 83, 36, 5, { b: 1.5 }), '#d2cede');
    // rosácea
    o.part(o.E(cx, 109, 16, 16), '#d2cede'); o.part(o.E(cx, 109, 12.6, 12.6), '#3a2c4c', { d: -0.4 });
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; o.part(o.E(cx + Math.cos(a) * 7.8, 109 + Math.sin(a) * 7.8, 2.9, 2.9), ['#ff5a7a', '#4ab0ff'][k % 2], { d: 0.25, linha: false }); } o.part(o.E(cx, 109, 3.6, 3.6), '#ffc83a', { d: 0.3, linha: false });
    // porta em arco, dobradiças e degraus
    o.part(arco(o, cx - 20, H - 55, 40, 53), '#d2cede'); o.part(arco(o, cx - 16, H - 51, 32, 49), '#a8623a', { textura: tabuas(8, 4) });
    o.col(cx, H - 50, H - 4, '#4a2430'); for (const y of [H - 34, H - 14]) for (const s of [-1, 1]) { o.part(o.B(s < 0 ? cx - 16 : cx + 4, y, 12, 3, { b: 1 }), '#6a6480'); }
    for (const s of [-1, 1]) o.part(o.E(cx + s * 4, H - 24, 2.2, 2.2), '#ffd23e');
    o.part(o.B(cx - 26, H - 5, 52, 7, { b: 2, n: [0, -0.6, 0.8] }), '#c4c0d2');
    musgo(o, 4, H - 8, 15, 1); musgo(o, W - 44, H - 8, 18, 5); musgo(o, 12, RH + 1, 14, 3); musgo(o, W - 80, RH + 1, 20, 7); musgo(o, cx + 12, 84, 8, 9);
  };
  D.cripta = o => {
    const { W, H } = o, RH = H - 60, cx = W / 2;
    o.part(o.B(1, RH - 6, W - 2, H - RH + 5, { b: 0 }), '#8e8ba4', { textura: (x, y) => alvenaria(22, 10, 8)(x, y) - (y < RH + 8 ? 0.4 : y < RH + 11 ? 0.15 : 0) });
    // laje do telhado em placas, com moldura
    o.part(o.B(-3, 0, W + 6, RH, { b: 3, n: [0, -0.25, 0.95] }), '#807c9c', { textura: (x, y) => ((x + 300) % 36 < 1 ? -0.5 : (x + 300) % 36 < 2 ? 0.2 : 0) + (Math.abs(y - RH / 2) < 0.6 ? -0.5 : 0) + (rnd(Math.floor((x + 300) / 36), y > RH / 2 ? 1 : 0) - 0.5) * 0.3 - 0.1 });
    o.part(o.Deit(-6, RH - 5, W + 12, 9), '#b4b1c6'); o.part(o.Deit(-5, -5, W + 10, 8), '#a4a0ba');
    // colunas e pedestais
    for (const x of [8, 62, W - 76, W - 22]) { o.part(o.Cil(x, RH + 4, 14, H - RH - 8), '#c0bcd0', { textura: a => (Math.round(a - x) % 4 === 0 ? -0.22 : 0) }); o.part(o.B(x - 3, RH + 2, 20, 7, { b: 1.5 }), '#cecade'); o.part(o.B(x - 3, H - 8, 20, 8, { b: 1.5 }), '#cecade'); }
    // nichos com caveira
    for (const x of [43, W - 43]) { o.part(arco(o, x - 11, H - 45, 22, 34), '#aaa6bc'); o.part(arco(o, x - 8, H - 42, 16, 28), '#3a2c4c', { d: -0.45 }); caveira(o, x, H - 25, 6.5); o.part(o.B(x - 12, H - 14, 24, 4, { b: 1 }), '#c8c4d6'); }
    // frontão triangular com o letreiro
    const f = (e, y1) => o.corta(o.B(cx - 66 + e, RH - 52 + e, 132 - 2 * e, 52 + y1 - e, { b: 1 }), (x, y) => y > RH - 52 + e + Math.max(0, Math.abs(x + 0.5 - cx) - 14 + e * 0.4) * 0.46);
    o.part(f(0, 6), '#cecade'); o.part(f(6, 0), '#9a97b0', { textura: gasta(9) });
    letreiro(o, 'R.I.P.', cx + 2, RH - 27, '#4a4264', 2, '#e8e4f4'); 
    // porta de ferro com luz verde saindo de dentro, entreaberta
    o.part(arco(o, cx - 27, H - 55, 54, 53, { b: 2 }), '#c0bcd0'); o.part(arco(o, cx - 21, H - 50, 42, 48), '#4aa07a', { d: -0.15, textura: (x, y) => (y - H + 26) / 40 + (rnd(x >> 1, y >> 1) - 0.5) * 0.2 });
    for (let x = cx - 18; x < cx + 20; x += 8) { const t = Math.sqrt(Math.max(0, 441 - (x + 1 - cx) ** 2)); o.part(o.Cil(x, H - 29 - t, 3, 27 + t), '#6a6688'); }
    for (const y of [H - 32, H - 12]) o.part(o.Deit(cx - 20, y, 40, 4), '#7c789a'); o.part(o.B(cx - 5, H - 26, 10, 9, { b: 1.5, r: 1 }), '#f0b030'); o.p(cx, H - 22, '#4a2430'); o.p(cx, H - 21, '#4a2430');   // cadeado
    // tochas
    for (const x of [cx - 38, cx + 37]) { o.part(o.C(x, H - 20, 2.2, x, H - 33, 2.8), '#8a5a3a'); o.part(o.E(x, H - 39, 4.6, 7, 1.8), '#ff7a24', { d: 0.2 }); o.part(o.E(x, H - 37, 2.6, 4), '#ffe04a', { d: 0.35, linha: false }); }
    o.part(o.B(cx - 32, H - 4, 64, 6, { b: 2, n: [0, -0.6, 0.8] }), '#cecade');
    musgo(o, 40, RH + 2, 18, 2); musgo(o, W - 62, RH + 2, 14, 6); musgo(o, 80, 2, 12, 4); musgo(o, W - 100, H - 2, 14, 9);
  };

  // ================= Fazenda
  D.celeiro = o => {
    const { W, H } = o, RH = H - 66, cx = W / 2, V1 = '#d8402e', BR = '#fff0dc', meio = Math.round(RH * 0.46);
    // fachada de tábuas com cantoneiras brancas e baldrame de pedra
    o.part(o.B(2, RH - 6, W - 4, H - RH + 5, { b: 0 }), V1, { textura: (x, y) => tabuas(9, 6)(x, y) - (y < RH + 8 ? 0.4 : y < RH + 11 ? 0.16 : 0) });
    o.part(o.B(0, H - 7, W, 7, { b: 1.5 }), '#a8a2a8', { textura: alvenaria(14, 9, 3) });
    for (const x of [1, W - 8]) o.part(o.B(x, RH, 7, H - RH, { b: 1.5 }), BR);
    // telhado de chapa com quebra no meio: a parte de cima mais deitada, a de baixo mais em pé
    const chapa = (x, y) => { const u = (x + 120) % 10; return (u < 2 ? 0.26 : u < 3 ? -0.3 : 0) + (rnd(Math.floor((x + 120) / 10), Math.floor(y / 31)) - 0.5) * 0.2 + (y % 31 < 1 ? -0.3 : 0); };
    o.part(o.B(-4, 0, W + 8, meio, { b: 0, n: [0, -0.35, 0.93] }), '#de4632', { d: -0.2, textura: chapa });
    o.part(o.B(-6, meio, W + 12, RH - meio, { b: 0, n: [0, 0.2, 0.9] }), '#c43a2e', { d: -0.04, textura: (x, y) => chapa(x, y) - (y < meio + 4 ? 0.24 : 0) });
    o.part(o.Deit(-7, meio - 3, W + 14, 6), BR); o.part(o.Deit(-8, RH - 4, W + 16, 7), BR); o.part(o.Deit(-6, -5, W + 12, 8), BR);
    for (const x of [-8, W + 2]) o.part(o.B(x, -2, 6, RH + 3, { b: 1.5 }), BR);
    // claraboia, remendo de chapa nova e ferradura
    o.part(o.B(40, 12, 40, 28, { b: 2 }), BR); o.part(o.B(44, 16, 32, 20, { b: 1 }), '#58b0e8', { textura: (x, y) => ((x + y) % 24 < 7 ? 0.35 : 0) }); o.col(60, 16, 35, '#fff0dc'); o.fila(44, 75, 26, '#fff0dc');
    o.part(o.B(W - 66, meio + 18, 30, 24, { b: 1 }), '#a8b0c0', { textura: chapa }); for (const [a, b] of [[-63, 21], [-40, 21], [-63, 38], [-40, 38]]) o.p(W + a, meio + b, '#4a4a60');
    // cúpula de ventilação com galo do vento
    o.part(o.B(cx - 17, -3, 34, 30, { b: 1.5 }), BR); o.part(o.B(cx - 12, 4, 24, 18, { b: 1 }), '#8a3a34', { d: -0.2, textura: (x, y) => (y % 5 < 1 ? 0.5 : y % 5 < 2 ? -0.3 : 0) });
    o.part(o.corta(o.B(cx - 23, -16, 46, 17, { b: 0, n: [-0.2, -0.3, 0.9] }), (x, y) => Math.abs(x + 0.5 - cx) < (y + 17) * 1.4 + 2), '#c43a2e', { textura: chapa }); o.part(o.Deit(cx - 24, -2, 48, 5), BR);
    // hayloft: alçapão do palheiro com feno saindo, no telhado de baixo
    const pw = 52, py = RH - 40;
    o.part(o.corta(o.B(cx - pw / 2 - 5, py - 20, pw + 10, 64, { b: 1.5 }), (x, y) => y > py - 20 + Math.max(0, Math.abs(x + 0.5 - cx) - 5) * 0.72), BR);
    o.part(o.corta(o.B(cx - pw / 2, py - 14, pw, 56, { b: 0 }), (x, y) => y > py - 13 + Math.max(0, Math.abs(x + 0.5 - cx) - 4) * 0.72), V1, { textura: tabuas(8, 2) });
    o.part(o.B(cx - 16, py + 4, 32, 30, { b: 1.5 }), BR); o.part(o.B(cx - 13, py + 7, 26, 26, { b: 0 }), '#4a2028', { d: -0.5 });
    o.part(o.corta(o.B(cx - 13, py + 7, 26, 26, { b: 0 }), (x, y) => y > py + 20 + Math.sin(x * 0.55) * 2.4 + Math.abs(x - cx) * 0.25), '#f0c040', { textura: fio(41) });
    for (let i = 0; i < 9; i++) { const x = cx - 13 + i * 3, n = 2 + rnd(i, 3) * 7; for (let v = 0; v < n; v++) o.p(x + (v % 3 === 2 ? 1 : 0), py + 33 + v, v % 2 ? '#ffe28a' : '#dca82e'); }
    o.part(o.Cil(cx - 2, py - 15, 4, 12), '#7a4a34'); o.part(o.E(cx, py - 1, 3.6, 3.6), '#8a92a8');                                                  // roldana
    // portão duplo com X
    const dw = 74, dy = H - 56, x0 = cx - dw / 2;
    o.part(o.B(x0 - 5, dy - 5, dw + 10, H - dy + 3, { b: 1.5 }), BR);
    for (const x of [x0, cx]) {
      const w = dw / 2, y1 = H - 3; o.part(o.B(x, dy, w, y1 - dy, { b: 1 }), '#b8342a', { textura: tabuas(7, x) });
      o.part(o.C(x + 4, dy + 4, 2.2, x + w - 5, y1 - 5, 2.2), BR); o.part(o.C(x + w - 5, dy + 4, 2.2, x + 4, y1 - 5, 2.2), BR);
      for (const [a, b, c, d] of [[x, dy, w, 4], [x, y1 - 5, w, 4], [x, dy, 4, y1 - dy], [x + w - 4, dy, 4, y1 - dy]]) o.part(o.B(a, b, c, d, { b: 1 }), BR);
    }
    for (const s of [-1, 1]) o.part(o.B(cx + s * 7 - 1, H - 34, 3, 9, { b: 1 }), '#5a5468');
    for (const x of [18, W - 46]) janela(o, x, H - 46, 28, 22, null);
    for (const x of [18, W - 46]) for (const [a, b, w, h] of [[-4, -4, 36, 4], [-4, 22, 36, 4], [-4, -4, 4, 30], [28, -4, 4, 30]]) o.part(o.B(x + a, H - 46 + b, w, h, { b: 1 }), BR);
    lampiao(o, cx - 48, H - 40); lampiao(o, cx + 47, H - 40);
    for (let i = 0; i < 26; i++) { const x = x0 + 6 + rnd(i, 5) * 60, y = H - 3 + rnd(i, 9) * 4; o.p(x, y, '#ffe28a'); o.p(x + 1, y, '#dca82e'); o.p(x + 2, y - 1, '#ffd86a'); }
  };
  D.fardos = o => {
    const { W, H } = o, n = W / 48;
    const rolo = (x, y, r, s) => {                            // rolo de feno de frente, com a espiral
      o.part(o.uni(o.E(x, y - 7, r, r, 2), o.E(x, y - 3, r, r, 2)), '#c8922a', { d: -0.1, textura: fio(s) });
      o.part(o.E(x, y, r, r, 2), '#e8b63c', { textura: (a, b) => { const d = Math.hypot(a - x, b - y), g = Math.atan2(b - y, a - x) / (Math.PI * 2), v = (d / 4.6 + g + 9) % 1; return d > r - 2 ? 0.12 : (v < 0.24 ? -0.4 : v < 0.5 ? 0.18 : 0) + (rnd(a, b) - 0.5) * 0.3; } });
      for (let i = 0; i < 12; i++) { const a = rnd(i, s) * 6.28; o.p(x + Math.cos(a) * r, y + Math.sin(a) * r, '#ffe28a'); }
    };
    for (let i = 0; i < n; i++) fardo(o, i * 48 + 1, 5, 46, 58, 11 + i);
    fardo(o, W / 2 - 25 + (n > 2 ? 18 : 0), -13, 50, 32, 21);
    if (n > 2) { fardo(o, 1, 50, 46, 45, 31); fardo(o, 49, 50, 46, 45, 34); rolo(W - 24, 72, 23, 5); }
    else { fardo(o, W - 47, 50, 46, 45, 31); rolo(24, 72, 23, 5); }
    // forcado encostado e chapéu esquecido no fardo
    const fx = n > 2 ? 52 : W - 8; o.part(o.C(fx, 92, 1.7, fx - 7, 34, 1.7), '#c07a40'); o.part(o.C(fx - 13, 34, 1.2, fx - 2, 33, 1.2), '#a8b0c4'); for (const d of [-13, -7.5, -2]) o.part(o.C(fx + d, 33, 1.2, fx + d - 1.5, 20, 0.8), '#a8b0c4');
    const hx = n > 2 ? 22 : W - 32, hy = 53; o.part(o.E(hx, hy, 13, 4.4), '#f4d078', { textura: (x, y) => ((x + y) % 3 === 0 ? -0.2 : 0) }); o.part(o.corta(o.E(hx, hy - 2, 7.4, 8), (x, y) => y < hy), '#f4d078', { textura: (x, y) => ((x + y) % 3 === 0 ? -0.2 : 0) }); o.part(o.Deit(hx - 7, hy - 4, 15, 3.4), '#e0483a');
  };

  // ================= Porto
  const perigo = (x, y) => (((x + y) % 14) + 14) % 14 < 7;     // listras de aviso
  function gato(o, x, y, c) {                                 // dormindo enrolado
    o.part(o.E(x, y, 11, 7.5, 2), c, { textura: (a, b) => (Math.round(a - x + 40) % 6 < 2 && b < y ? -0.3 : 0) });
    o.part(o.uni(o.C(x + 9, y + 3, 2.2, x + 1, y + 6, 2.2), o.C(x + 1, y + 6, 2.2, x - 6, y + 4, 2)), c, { d: 0.06 });
    for (const s of [-1, 1]) o.part(o.C(x - 8 + s * 3.4, y - 4, 1.8, x - 8 + s * 4.2, y - 8, 0.7), c); o.part(o.E(x - 8, y - 1, 5.6, 4.8, 2), c, { d: 0.08 });
    o.fila(x - 11, x - 10, y - 1, '#4a2430'); o.fila(x - 7, x - 6, y - 1, '#4a2430'); o.p(x - 9, y + 1, '#ff8a9a');
  }
  D.conteiner = (o, idx) => {
    const { W, H } = o, c = ['#e04a38', '#3a7ed8', '#3fa85a', '#f59a2c', '#9a58cc', '#2aa8a8'][idx], F = 32, TH = H - F, larga = W >= H;
    // teto de chapa ondulada
    const onda = u => { const v = ((u % 9) + 9) % 9; return v < 2 ? 0.26 : v < 5 ? 0 : v < 7 ? -0.12 : -0.34; };
    o.part(o.B(0, 0, W, TH + 2, { b: 2.5, n: [0, -0.35, 0.93] }), c, { d: -0.22, textura: (x, y) => (x > 6 && x < W - 7 && y > 5 && y < TH - 4 ? onda(larga ? x : y) : 0) });
    // frente
    o.part(o.B(0, TH, W, F, { b: 2 }), c, { d: -0.16, textura: (x, y) => (larga && y > TH + 5 && y < H - 5 ? onda(x) * 0.8 : 0) });
    if (larga) {                                              // lateral com a marca
      o.part(o.B(W / 2 - 38, TH + 6, 76, 20, { b: 1 }), '#fff4e4'); letreiro(o, 'PIXEL', W / 2, TH + 9, tons(c)[1], 2);
      for (const x of [12, W - 34]) { o.part(o.B(x, TH + 9, 22, 13, { b: 1 }), '#fff4e4', { d: -0.1 }); for (const y of [TH + 12, TH + 15, TH + 18]) o.fila(x + 3, x + (y % 2 ? 17 : 13), y, '#7a6a80'); }
    } else {                                                  // portas com barras de trava
      for (const x of [5, W / 2]) o.part(o.B(x, TH + 5, W / 2 - 5, F - 8, { b: 1.5 }), c, { d: -0.05 });
      for (const x of [15, 34, W - 37, W - 18]) { o.part(o.Cil(x, TH + 4, 3, F - 6), '#c8ccd8'); o.part(o.B(x - 2, TH + 15, 8, 4, { b: 1 }), '#8a90a4'); }
      o.part(o.B(W / 2 - 14, 34, 28, 100, { b: 1 }), '#fff4e4', { linha: false }); [...'PIXEL'].forEach((l, i) => letreiro(o, l, W / 2 + 1, 41 + i * 18, tons(c)[1], 2));
    }
    // cantoneiras de aço e ferrugem escorrendo
    for (const [x, y] of [[-1, -1], [W - 10, -1], [-1, TH - 7], [W - 10, TH - 7], [-1, H - 9], [W - 10, H - 9]]) { o.part(o.B(x, y, 11, 10, { b: 2 }), '#7a7e92'); o.part(o.E(x + 5.5, y + 5, 2.2, 1.6), '#2c2438', { linha: false }); }
    for (let k = 0; k < 5; k++) { const x = k < 3 || !larga ? Math.round(16 + rnd(k, idx) * (W - 32)) : k === 3 ? 43 : W - 45, y = k < 3 ? 3 : TH + 3, n = 6 + rnd(idx, k) * 13; for (let v = 0; v < n; v++) { o.p(x, y + v, '#8a4a30'); if (v < n * 0.6) o.p(x + 1, y + v, '#b8683a'); } }
    // remendos e gracinhas no teto
    if (idx === 3 && larga) gato(o, 52, 34, '#f0e0d0'); if (idx === 1 && larga && W > 250) gato(o, W - 60, 32, '#5a5468');
    if (idx % 2 === 0) { const x = larga ? W - 76 : 14, y = larga ? 16 : 168; o.part(o.B(x, y, 34, 26, { b: 1.5 }), c, { d: 0.12 }); for (const [a, b] of [[4, 4], [29, 4], [4, 21], [29, 21]]) o.p(x + a, y + b, '#3a2c44'); }
  };
  D.guindaste = o => {
    const { W, H } = o, cx = W / 2, A = '#ffc42e', L = '#3a3448';
    // laje de concreto com borda de aviso
    o.part(o.B(0, 6, W, H - 16, { b: 2 }), '#8c90a4', { textura: (x, y) => (x % 48 < 1 || y % 46 < 1 ? -0.4 : 0) + gasta(2)(x, y) }); o.part(o.B(0, H - 12, W, 12, { b: 2 }), A, { outra: [L, perigo] });
    o.part(o.B(38, 78, W - 76, 40, { b: 0 }), '#6a6e84', { linha: false }); for (let x = 42; x < W - 46; x += 14) { o.fila(x, x + 7, 80, '#ffd84a'); o.fila(x, x + 7, 115, '#ffd84a'); }
    const viga = (x0, x1, y) => {                             // treliça: duas cordas e diagonais
      for (let x = x0 + 2, k = 0; x <= x1 - 14; x += 12, k++) o.part(o.C(x, k % 2 ? y + 3 : y + 17, 1.7, x + 12, k % 2 ? y + 17 : y + 3, 1.7), '#d8982a');
      o.part(o.Deit(x0, y - 1, x1 - x0, 7), A); o.part(o.Deit(x0, y + 14, x1 - x0, 7), A);
    };
    viga(12, W - 12, -12);
    // pernas da frente e de trás, com sapata listrada
    for (const x of [6, W - 28]) {
      o.part(o.C(x + 11, 2, 4, x + 11, 100, 4), '#d8982a'); o.part(o.B(x + 2, -8, 18, H - 34, { b: 2 }), A, { textura: (a, b) => (b % 24 < 1 ? -0.45 : 0) });
      for (let y = 14; y < H - 46; y += 24) { o.part(o.B(x + 6, y, 10, 11, { b: 0, r: 4 }), L, { d: -0.45 }); }
      o.part(o.B(x - 4, H - 46, 30, 22, { b: 2.5 }), A, { outra: [L, perigo] }); o.part(o.B(x - 6, H - 26, 34, 11, { b: 2 }), '#6a6e84');
      for (const a of [1, 21]) { o.part(o.E(x + a, H - 14, 6, 6, 2), L); o.part(o.E(x + a, H - 14, 2.4, 2.4, 2), '#a8b0c4'); }
    }
    viga(2, W - 2, 12);
    // carrinho com a cabine do operador
    o.part(o.B(cx - 26, 8, 52, 12, { b: 2 }), '#7a7e92'); for (const x of [cx - 18, cx + 18]) o.part(o.E(x, 9, 4.6, 4.6, 2), L);
    o.part(o.B(cx - 21, 19, 42, 34, { b: 2.5, r: 3 }), '#ff7a2e'); o.part(o.B(cx - 16, 24, 32, 18, { b: 1 }), '#6ac4f4', { d: 0.05, textura: (x, y) => ((x + y) % 26 < 7 ? 0.35 : 0) });
    o.part(o.E(cx, 38, 5, 5.6, 2), '#f0b48a'); o.part(o.corta(o.E(cx, 35, 6.6, 6, 2), (x, y) => y < 35), '#ffe04a'); o.fila(cx - 7, cx + 7, 35, '#c88a1a'); o.p(cx - 2, 38, '#3a2030'); o.p(cx + 2, 38, '#3a2030');            // operador de capacete
    o.part(o.B(cx - 16, 42, 32, 4, { b: 1 }), '#ff7a2e'); for (const x of [cx - 13, cx + 13]) o.part(o.E(x, 49, 2.6, 2.6, 2), '#fff0a0', { d: 0.3 });
    // cabos, gancho e carga
    for (const x of [cx - 8, cx + 7]) for (let y = 53; y < 70; y++) { o.p(x, y, y % 3 ? '#4a4458' : '#c8ccd8'); o.p(x + 1, y, '#4a4458'); }
    o.part(o.B(cx - 13, 67, 26, 8, { b: 2 }), A, { outra: [L, perigo] }); o.part(o.corta(o.E(cx, 80, 6, 6, 2), (x, y) => Math.hypot(x - cx, y - 80) > 3 && !(x < cx - 1 && y < 81)), '#a8b0c4');
    for (const s of [-1, 1]) o.part(o.C(cx, 84, 1, cx + s * 19, 93, 1), '#c8ccd8'); caixote(o, cx - 21, 90, 42, 32);
  };
  function caixote(o, x, y, w, h, aberto = false) {
    const m = '#d8944c', q = 9;
    o.part(o.B(x, y, w, q + 2, { b: 1.5, n: [0, -0.6, 0.8] }), aberto ? '#4a2c34' : '#e8ac64', aberto ? { d: -0.45 } : { textura: tabuas(9, x) });
    o.part(o.B(x, y + q, w, h - q, { b: 1 }), m, { d: -0.12, textura: deitadas(7, x + 2) });
    o.part(o.C(x + 5, y + h - 5, 2.6, x + w - 6, y + q + 5, 2.6), '#e8ac64');
    for (const [a, b, c, d] of [[x, y + q, w, 5], [x, y + h - 5, w, 5], [x, y + q, 5, h - q], [x + w - 5, y + q, 5, h - q]]) o.part(o.B(a, b, c, d, { b: 1 }), '#e8ac64');
    for (const [a, b] of [[x + 2, y + q + 2], [x + w - 3, y + q + 2], [x + 2, y + h - 3], [x + w - 3, y + h - 3]]) o.p(a, b, '#6a3c2c');
  }
  D.caixas = (o, idx) => {
    for (let b = 0; b < o.W; b += 48) {
      const aberta = (idx + b / 48) % 2 === 1;
      caixote(o, b + 1, 1, 46, 46, aberta);
      if (aberta) {                                           // carga secreta: patinhos de borracha
        for (const [x, y, s] of [[b + 14, 3, 1], [b + 33, 4, -1], [b + 24, 7, 1]]) { o.part(o.E(x, y + 2, 8, 5, 2), '#ffd22e'); o.part(o.E(x + 2 * s, y - 6, 5.6, 5.4, 2), '#ffd22e', { d: 0.06 }); o.part(o.C(x + 6 * s, y - 5, 1.8, x + 10 * s, y - 5, 1.1), '#ff7a2e'); o.p(x + 3 * s, y - 7, '#3a2030'); o.p(x + 3 * s, y - 8, '#3a2030'); }
        o.part(o.B(b + 1, 9, 46, 6, { b: 1 }), '#e8ac64');
      } else { o.part(o.B(b + 13, 21, 22, 15, { b: 1 }), '#fff0d0'); letreiro(o, 'PP', b + 24, 25, '#c8402e', 1); }
    }
  };
  D.tambores = (o, idx) => {
    for (let b = 0; b < o.W; b += 48) {
      const x = b + 24, v = (idx + b / 48) % 2, c = v ? '#e0483a' : '#3a7ed8';
      o.part(o.uni(o.Cil(b + 5, 5, 38, 37), o.E(x, 42, 19, 5, 2)), c, { textura: (a, y) => (y % 13 < 1 && y > 12 ? -0.35 : 0) });
      for (const y of [17, 31]) o.part(o.corta(o.E(x, y, 20.4, 5.4, 2.1), (a, y2) => y2 > y + 1), c, { d: 0.14 });
      o.part(o.E(x, 6, 20, 7, 2), '#a8b0c4'); o.part(o.E(x, 6, 16.6, 5.2, 2), c, { d: 0.02 }); o.part(o.E(x + 7, 5, 3.6, 1.8, 2), '#c8ccd8'); o.part(o.E(x - 7, 7.5, 2.2, 1.2, 2), '#4a4458', { linha: false });
      // losango de aviso
      const los = r => o.corta(o.B(x - r, 28 - r, 2 * r, 2 * r, { b: 0 }), (a, y) => Math.abs(a + 0.5 - x) + Math.abs(y + 0.5 - 28) < r);
      o.part(los(12), '#fff4e4'); o.part(los(9.5), v ? '#ffc42e' : '#8ad8ff', { linha: false });
      if (v) { o.part(o.E(x, 30, 3.4, 4, 2), '#e0483a', { linha: false }); o.part(o.C(x, 28, 2, x + 1, 22, 0.8), '#e0483a', { linha: false }); o.p(x, 31, '#fff0a0'); o.p(x, 32, '#fff0a0'); }
      else { o.part(o.uni(o.E(x, 30, 3.4, 3.4, 2), o.C(x, 28, 2, x, 23, 0.7)), '#2a5cb8', { linha: false }); o.p(x - 1, 30, '#ffffff'); }
      if (v) for (let y = 38; y < 47; y++) { o.p(b + 34, y, '#6ad048'); o.p(b + 35, y, '#4aa83a'); } if (v) o.part(o.E(b + 35, 47, 4, 1.8, 2), '#6ad048');                       // vazando
    }
  };

  // ================= Parque
  const FESTA = ['#f0483c', '#3b86f0', '#ffc62e', '#35b870', '#c860e0'];
  // cone de lona visto um pouco de cima: devolve a forma e o ângulo de cada ponto (0 a 1, da direita para a esquerda)
  function cone(cx, y0, rx, yb, ry) {
    const h = yb - y0, ang = (x, y) => {
      const dx = x + 0.5 - cx, dy = Math.max(0.01, y + 0.5 - y0), A = (dx / rx) ** 2 + (dy / ry) ** 2, B = h * dy / ry / ry, C = (h / ry) ** 2 - 1, q = B * B - A * C;
      if (q < 0) return null; const s = (B + Math.sqrt(q)) / A; if (s < 1) return null; return Math.atan2((dy * s - h) / ry, dx * s / rx) / Math.PI;
    };
    const f = (X, Y) => { const a = ang(X - M, Y - M); return a === null ? null : [Math.cos(a * Math.PI) * 0.8, -0.3, 0.35 + 0.5 * Math.max(0, Math.sin(a * Math.PI))]; };
    f.caixa = [cx - rx + M, y0 + M, cx + rx + M, yb + ry + M]; return { f, ang: (x, y) => { const a = ang(x, y); return a === null ? 0 : a; } };
  }
  function bandeirola(o, x, y, c) { o.part(o.Cil(x - 1, y, 3, 16), '#a8b0c4'); o.part(o.corta(o.B(x + 2, y, 18, 10, { b: 0, n: [0.1, -0.3, 0.9] }), (a, b) => Math.abs(b + 0.5 - y - 5) < 5 - (a - x - 2) * 0.26), c); o.part(o.E(x, y - 1, 2.4, 2.4, 2), '#ffd23e'); }
  function lampada(o, x, y, acesa = true) { o.part(o.E(x, y, 2.3, 2.3, 2), acesa ? '#fff0a0' : '#ffb93e', { d: 0.3 }); }
  function cavalo(o, x, y, c, crina, s, topo) {
    o.part(o.Cil(x - 1, topo, 3, y + 22 - topo), '#ffc83a', { textura: (a, b) => ((a + b) % 6 < 2 ? -0.3 : 0) });
    for (const [a, b, d, e] of [[-8, 4, -13, 13], [-5, 5, -6, 15], [6, 5, 12, 11], [8, 3, 5, 14]]) { o.part(o.C(x + a * s, y + b, 2.4, x + d * s, y + e, 1.8), c, { d: -0.08 }); o.part(o.E(x + d * s, y + e + 1, 2.2, 1.6, 2), '#5a3a4a'); }
    o.part(o.uni(o.C(x - 11 * s, y - 2, 2.6, x - 16 * s, y + 4, 2), o.C(x - 16 * s, y + 4, 2, x - 15 * s, y + 10, 1)), crina);
    o.part(o.E(x, y, 13, 7.4, 2.2), c); o.part(o.C(x + 8 * s, y - 2, 5, x + 13 * s, y - 13, 3.6), c); o.part(o.C(x + 13 * s, y - 14, 4, x + 20 * s, y - 9, 2.8), c, { d: 0.05 });
    o.part(o.C(x + 12 * s, y - 18, 1.4, x + 11 * s, y - 21, 0.8), c); for (const [a, b] of [[10, -17], [7, -13], [5, -8]]) o.part(o.E(x + a * s, y + b, 3, 3.2, 2), crina);
    o.p(x + 14 * s, y - 14, '#3a2030'); o.p(x + 14 * s, y - 15, '#3a2030'); o.p(x + 21 * s, y - 9, '#5a3a4a');
    o.part(o.B(x - 6, y - 8, 11, 9, { b: 1, r: 3 }), '#f0483c'); o.fila(x - 5, x + 3, y, '#ffd23e');
  }
  D.carrossel = o => {
    const { W } = o, cx = W / 2;
    // plataforma redonda com degrau e lâmpadas
    o.part(o.uni(o.E(cx, 156, 95, 33, 2), o.E(cx, 148, 95, 33, 2)), '#c8503c', { textura: (x, y) => (Math.floor((x + 200) / 12) % 2 ? 0.05 : -0.12) });
    o.part(o.E(cx, 145, 93, 31, 2), '#e8ac64', { th: [-0.9, -0.5, 0.75, 0.98], textura: (x, y) => { const d = Math.hypot((x - cx) / 93, (y - 145) / 31); return Math.abs(d - 0.66) < 0.012 || Math.abs(d - 0.92) < 0.012 ? -0.5 : 0; } });
    for (let k = 1; k < 14; k++) { const a = k / 14 * Math.PI; lampada(o, cx + Math.cos(a) * 91, 159 + Math.sin(a) * 25, k % 2); }
    // miolo com espelhos
    o.part(o.uni(o.Cil(cx - 30, 74, 60, 68), o.E(cx, 142, 30, 9, 2)), '#fff0d8', { textura: x => (Math.abs(((x - cx + 90) % 20) - 0) < 1 ? -0.5 : 0) });
    for (const x of [cx - 20, cx, cx + 20]) { const w = x === cx ? 7 : 5; o.part(o.E(x, 116, w, 13, 2.2), '#ffc83a'); o.part(o.E(x, 116, w - 2.4, 10, 2.2), '#7ad0f8', { linha: false, textura: (a, b) => ((a + b) % 14 < 4 ? 0.4 : 0) }); }
    // cavalos: os de trás menores, na sombra do toldo
    cavalo(o, 40, 118, '#e8c8a0', '#8a4e2c', -1, 80); cavalo(o, W - 40, 118, '#8a90b0', '#4a4468', 1, 80);
    cavalo(o, 32, 146, '#fff4ea', '#ff7ab0', 1, 80); cavalo(o, W / 2 + 2, 157, '#7ad0e8', '#fff4ea', 1, 84); cavalo(o, W - 38, 146, '#ffd884', '#c8503c', 1, 80);
    // toldo em gomos, com babado e lâmpadas
    const t = cone(cx, 0, 96, 62, 30), g = (x, y) => t.ang(x, y) * 14, fr = v => v - Math.floor(v);
    for (let k = 0; k < 15; k++) { const a = (k + 0.5) / 15 * Math.PI; o.part(o.E(cx + Math.cos(a) * 91, 66 + Math.sin(a) * 28, 9.4 * Math.max(0.45, Math.sin(a)), 12, 2.2), k % 2 ? '#ffc83a' : '#3b86f0'); }
    o.part(t.f, '#f0483c', { outra: ['#fff4e0', (x, y) => Math.floor(g(x, y)) % 2 === 0], th: [-0.45, -0.02, 0.62, 0.95], textura: (x, y) => { const f = fr(g(x, y)); return (f < 0.09 ? -0.34 : f < 0.4 ? 0.1 : f > 0.75 ? -0.1 : 0) + (y < 14 ? -0.1 : 0); } });
    for (let k = 0; k <= 18; k++) { const a = k / 18 * Math.PI; lampada(o, cx + Math.cos(a) * 94, 62 + Math.sin(a) * 29, k % 2); }
    o.part(o.E(cx, 3, 9, 6, 2), '#ffc83a'); bandeirola(o, cx, -17, '#3b86f0');
  };
  D.roda = o => {
    const { W, H } = o, cx = W / 2, cy = 43, R = 53;
    // tablado com degraus e o letreiro
    o.part(o.B(0, 56, W, 66, { b: 1.5, n: [0, -0.3, 0.95] }), '#c88c58', { textura: tabuas(12, 7) }); o.part(o.B(0, 118, W, 26, { b: 2 }), '#5a5e8a', { textura: x => (x % 24 < 1 ? -0.4 : 0) });
    for (const [x0, x1] of [[6, 56], [W - 56, W - 6]]) { for (let x = x0; x <= x1; x += 10) o.part(o.Cil(x - 1, 62, 3, 22), '#f0f0fa'); o.part(o.Deit(x0 - 2, 60, x1 - x0 + 4, 4), '#f0483c'); o.part(o.Deit(x0 - 2, 72, x1 - x0 + 4, 3), '#f0f0fa'); }
    // bilheteria à esquerda, caixa de som à direita
    o.part(o.B(12, 80, 40, 40, { b: 2 }), '#f0483c', { outra: ['#fff4e0', x => Math.floor(x / 8) % 2 === 0] }); o.part(o.B(18, 86, 28, 18, { b: 1 }), '#ffd878', { d: 0.2 }); o.part(o.E(32, 97, 5, 5.4, 2), '#e8a878'); o.part(o.corta(o.E(32, 94, 6, 5, 2), (x, y) => y < 95), '#6a3c2c'); o.p(30, 97, '#3a2030'); o.p(34, 97, '#3a2030'); o.part(o.B(16, 102, 32, 5, { b: 1 }), '#ffd23e');
    o.part(o.corta(o.B(7, 68, 50, 16, { b: 0, n: [0, -0.4, 0.9] }), (x, y) => y > 67 + Math.max(0, Math.abs(x + 0.5 - 32) - 17) * 1.4), '#3b86f0');
    o.part(o.B(W - 48, 84, 32, 36, { b: 2 }), '#5a4a78'); for (const [y, r] of [[94, 5], [108, 8]]) { o.part(o.E(W - 32, y, r, r, 2), '#2c2438'); o.part(o.E(W - 32, y, r * 0.45, r * 0.45, 2), '#a8b0c4'); }
    // cavaletes de trás, aro duplo e raios
    for (const s of [-1, 1]) o.part(o.C(cx, cy, 3.4, cx + s * 46, 114, 3.8), '#8a90b8', { d: -0.15 });
    const aro = (a, b, c) => o.part(o.corta(o.E(cx, cy, b, b, 2), (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > a), c);
    for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2 + 0.2; o.part(o.C(cx, cy, 1.3, cx + Math.cos(a) * R, cy + Math.sin(a) * R, 1.3), k % 2 ? '#c8ccf0' : '#f0483c'); }
    aro(31, 34.5, '#c8ccf0'); aro(R - 3, R + 2.5, '#fff4ea');
    for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2; lampada(o, cx + Math.cos(a) * R, cy + Math.sin(a) * R, k % 2); }
    // cavaletes da frente e o cubo em estrela
    for (const s of [-1, 1]) { o.part(o.C(cx, cy, 3.8, cx + s * 34, 118, 4.6), '#6a88e8'); o.part(o.B(cx + s * 34 - 9, 113, 18, 8, { b: 2 }), '#6a6e94'); }
    o.part(o.E(cx, cy, 12, 12, 2), '#ffc83a'); for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 - Math.PI / 2; o.part(o.C(cx, cy, 3, cx + Math.cos(a) * 7, cy + Math.sin(a) * 7, 1), '#f0483c', { linha: false }); }
    // cabines penduradas, cada uma com passageiro
    const gente = ['#f0b48a', '#8fc45a', '#a8684a', '#ffd8b0', '#c88a5c', '#f0b48a', '#e8e0d0', '#a8684a'], cabelo = ['#6a3c2c', '#4a6a34', '#2c2438', '#ffb93e', '#c8402e', '#3a2c5a', '#e8e0d0', '#ff7ab0'];
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * Math.PI * 2 + 0.39, x = Math.round(cx + Math.cos(a) * R), y = Math.round(cy + Math.sin(a) * R), c = FESTA[k % 5];
      o.part(o.B(x - 9, y + 2, 18, 14, { b: 0 }), '#4a2c48', { d: -0.4 }); o.part(o.E(x, y + 9, 4.4, 5, 2), gente[k]); if (k !== 6) o.part(o.corta(o.E(x, y + 7, 5, 4.6, 2), (u, v) => v < y + 7), cabelo[k]); o.p(x - 2, y + 9, '#3a2030'); o.p(x + 2, y + 9, '#3a2030');
      o.part(o.uni(o.B(x - 11, y + 13, 22, 6, { b: 1 }), o.E(x, y + 18, 10, 5, 2)), c); o.part(o.corta(o.E(x, y + 4, 12, 8, 2), (u, v) => v < y + 4), c, { outra: ['#fff4e0', u => Math.floor((u - x + 60) / 5) % 2 === 0] }); o.part(o.E(x, y - 3, 2, 2, 2), '#ffd23e');
    }
    o.part(o.B(cx - 82, 121, 164, 21, { b: 2 }), '#ffc83a'); letreiro(o, 'RODA GIGANTE', cx, 125, '#a8283a', 2, '#fff6cc'); for (const s of [-1, 1]) for (const y of [126, 136]) lampada(o, cx + s * 77, y);
  };
  D.tenda = o => {
    const { W, H } = o, cx = W / 2, yb = 70, listra = x => Math.floor((x + 600 - cx + 9) / 18) % 2 === 0;
    // paredes de lona em dobras
    o.part(o.B(4, yb - 6, W - 8, H - yb + 4, { b: 0 }), '#f0483c', { outra: ['#fff4e0', listra], textura: (x, y) => { const f = (x + 600 - cx + 9) % 18; return (f < 2 ? -0.3 : f < 7 ? 0.12 : f > 14 ? -0.16 : 0) - (y < yb + 26 ? 0.18 : 0); } });
    o.part(o.B(2, H - 6, W - 4, 6, { b: 1.5 }), '#3b86f0'); for (let x = 12; x < W - 8; x += 24) { if (Math.abs(x - cx) > 40) o.part(o.E(x, H - 3, 2.4, 2.4, 2), '#ffd23e'); }
    // mastros laterais e a cobertura
    for (const s of [-1, 1]) { o.part(o.Cil(cx + s * 128 - 2, 12, 5, 60), '#c88c58'); bandeirola(o, cx + s * 128, 0, s < 0 ? '#35b870' : '#ffc62e'); }
    const t = cone(cx, -8, 146, yb, 17), g = (x, y) => t.ang(x, y) * 18;
    for (let k = 0; k < 21; k++) { const a = (k + 0.5) / 21 * Math.PI; o.part(o.E(cx + Math.cos(a) * 141, yb + 5 + Math.sin(a) * 15, 11.4 * Math.max(0.35, Math.sin(a)), 11, 2.2), k % 2 ? '#3b86f0' : '#ffc83a'); }
    o.part(t.f, '#f0483c', { outra: ['#fff4e0', (x, y) => Math.floor(g(x, y)) % 2 === 0], th: [-0.45, -0.02, 0.66, 0.95], textura: (x, y) => { const v = g(x, y), f = v - Math.floor(v); return (f < 0.09 ? -0.34 : f < 0.4 ? 0.1 : f > 0.75 ? -0.1 : 0) + Math.sin((y - 10) * 0.12) * 0.06; } });
    for (let k = 0; k <= 26; k++) { const a = k / 26 * Math.PI; lampada(o, cx + Math.cos(a) * 144, yb + Math.sin(a) * 16, k % 2); }
    bandeirola(o, cx, -20, '#3b86f0');
    // entrada com cortinas abertas
    o.part(arco(o, cx - 30, H - 60, 60, 60, { b: 1.5 }), '#ffc83a'); o.part(arco(o, cx - 25, H - 55, 50, 55, { b: 0 }), '#5a2040', { d: -0.4 });
    for (const s of [-1, 1]) o.part(o.corta(arco(o, cx - 25, H - 55, 50, 54, { b: 0 }), (x, y) => (x + 0.5 - cx) * s > 4 + Math.max(0, y - H + 50) * 0.42 - Math.max(0, y - H + 18) * 0.35), '#c8304a', { textura: x => ((Math.round(x - cx) * s + 60) % 7 < 2 ? -0.34 : (Math.round(x - cx) * s + 60) % 7 < 4 ? 0.14 : 0) });
    for (const s of [-1, 1]) o.part(o.Deit(cx + s * 19 - 6, H - 20, 12, 4), '#ffd23e');
    // palhaço de olho na bilheteria e o letreiro
    const py = H - 66;
    for (const s of [-1, 1]) for (const [a, b, r] of [[17, -3, 7], [20, 5, 6], [14, -10, 6]]) o.part(o.E(cx + s * a, py + b, r, r, 2), '#ff8a2a');
    o.part(o.E(cx, py, 15, 14, 2.1), '#fff0e4'); o.part(o.corta(o.E(cx, py + 5, 11, 7.6, 2), (x, y) => y > py + 4), '#f0483c'); o.part(o.corta(o.E(cx, py + 5, 8, 4.6, 2), (x, y) => y > py + 5), '#5a2040', { linha: false }); o.fila(cx - 6, cx + 6, py + 6, '#ffffff');
    for (const s of [-1, 1]) { o.part(o.E(cx + s * 6, py - 5, 3.8, 4.8, 2), '#7ad0f8'); o.part(o.E(cx + s * 6, py - 4, 1.6, 2.2, 2), '#3a2030', { linha: false }); } o.part(o.E(cx, py + 1, 4.2, 4, 2), '#ff3a3a'); o.p(cx - 1, py - 1, '#ffffff'); o.p(cx - 2, py, '#ffffff');
    o.part(o.corta(o.B(cx - 8, py - 27, 16, 15, { b: 0, n: [-0.3, -0.2, 0.9] }), (x, y) => Math.abs(x + 0.5 - cx) < (y - py + 27) * 0.55 + 0.5), '#3b86f0', { outra: ['#ffd23e', (x, y) => (x + y) % 8 < 3] }); o.part(o.E(cx, py - 27, 3, 3, 2), '#fff4e0');
    o.part(o.B(cx - 38, 16, 76, 22, { b: 2, r: 3 }), '#ffc83a'); letreiro(o, 'CIRCO', cx, 20, '#a8283a', 2, '#fff6cc'); 
  };
  D.barraca = (o, idx) => {
    const { W, H } = o, c = FESTA[idx], cx = W / 2;
    o.part(o.B(4, 26, W - 8, 46, { b: 0 }), '#5a2c44', { d: -0.4 });
    // mercadoria de cada barraca
    for (let i = 0; i < 5; i++) {
      const x = 22 + i * 25, y = 66;
      if (idx === 0) { o.part(o.corta(o.B(x - 8, y - 14, 16, 16, { b: 0 }), (a, b) => Math.abs(a + 0.5 - x) < 7.5 - (b - y + 14) * 0.12), '#f0483c', { outra: ['#fff4e0', a => Math.floor((a - x + 60) / 4) % 2 === 0] }); for (const [a, b] of [[-5, -15], [0, -17], [5, -15], [-2, -19], [3, -19]]) o.part(o.E(x + a, y + b, 3.4, 3.2, 2), i % 2 ? '#fff0c0' : '#ffe49a'); }
      else if (idx === 1) { const d = FESTA[(i + 1) % 5]; o.part(o.C(x, y, 1, x, y - 10, 1), '#fff4e0'); o.part(o.E(x, y - 15, 8, 8, 2), d, { textura: (a, b) => { const r = Math.hypot(a - x, b - y + 15), v = (r / 4 + Math.atan2(b - y + 15, a - x) / 6.283 + 9) % 1; return v < 0.36 ? 0.5 : -0.05; } }); }
      else if (idx === 2) { if (i % 2) { o.part(o.E(x, y - 6, 8, 5, 2), '#ffd22e'); o.part(o.E(x + 4, y - 14, 5, 5, 2), '#ffd22e'); o.part(o.C(x + 8, y - 13, 1.6, x + 12, y - 13, 1), '#ff7a2e'); o.p(x + 5, y - 15, '#3a2030'); } else for (const [r, d] of [[9.5, '#f0483c'], [6.4, '#fff4e0'], [3.4, '#f0483c']]) o.part(o.E(x, y - 11, r, r, 2), d, { linha: r > 9 }); }
      else if (idx === 3) { o.part(o.E(x, y - 9, 10, 9.4, 2), '#7ad0f8', { textura: (a, b) => (b < y - 13 ? 0.4 : 0) }); o.part(o.E(x - 1, y - 8, 4.4, 3, 2), '#ff8a2a'); o.part(o.C(x + 4, y - 8, 1, x + 6, y - 10, 1.6), '#ff8a2a', { linha: false }); o.p(x - 3, y - 9, '#3a2030'); }
      else { o.part(o.corta(o.B(x - 6, y - 10, 12, 13, { b: 0 }), (a, b) => Math.abs(a + 0.5 - x) < 6 - (b - y + 10) * 0.46), '#e8ac64', { textura: (a, b) => ((a + b) % 4 === 0 || (a - b + 80) % 4 === 0 ? -0.3 : 0) }); o.part(o.E(x, y - 13, 7, 6, 2), ['#ff9ac0', '#fff0d0', '#8ae0b0'][i % 3]); o.part(o.E(x, y - 20, 2.2, 2.2, 2), '#f0303a'); }
    }
    // balcão com a placa
    o.part(o.B(0, 65, W, 7, { b: 1.5, n: [0, -0.6, 0.8] }), '#f0b468'); o.part(o.B(2, 71, W - 4, H - 71, { b: 1.5 }), '#b06a3c', { textura: tabuas(10, idx) });
    const nome = ['PIPOCA', 'DOCES', 'TIRO', 'PESCA', 'SORVETE'][idx], n = nome.length * 6 + 6; o.part(o.B(cx - n, 74, 2 * n, 19, { b: 1.5 }), '#fff0d0'); letreiro(o, nome, cx, 77, '#8a2438', 2);
    for (const x of [1, W - 7]) o.part(o.Cil(x, 26, 6, H - 28), '#fff4e0', { outra: [c, (a, b) => (a + b) % 12 < 6] });
    // toldo listrado com babado e lâmpadas
    const f = x => (x + 8) % 16;
    o.part(o.corta(o.B(-8, -4, W + 16, 46, { b: 0, n: [0, -0.35, 0.9] }), (x, y) => y < 33 + Math.sqrt(Math.max(0, 1 - ((f(x) - 7.5) / 8) ** 2)) * 7.5 && x > -8 + Math.max(0, 14 - y) * 0.35 && x < W + 7 - Math.max(0, 14 - y) * 0.35), c, {
      outra: ['#fff4e0', x => Math.floor((x + 8) / 16) % 2 === 0], textura: (x, y) => (f(x) < 1 ? -0.4 : f(x) < 6 ? 0.08 : f(x) > 13 ? -0.12 : 0) + (y > 31 ? -0.24 : y > 28 ? 0.16 : 0.05 - y * 0.005) });
    o.part(o.Deit(-4, -8, W + 8, 7), c, { d: 0.1 }); for (let x = 0; x <= W; x += 16) lampada(o, x, 31, (x / 16) % 2);
  };
  D.xicara = (o, idx) => {
    const c = FESTA[(idx + 2) % 5], cx = 45;
    o.part(o.uni(o.E(48, 76, 47, 18, 2), o.E(48, 71, 47, 18, 2)), '#e0d8ea'); o.part(o.E(48, 70, 43, 15, 2), '#fff8f0', { textura: (x, y) => { const d = Math.hypot((x - 48) / 43, (y - 70) / 15); return Math.abs(d - 0.85) < 0.03 ? -0.4 : 0; } });
    o.part(o.corta(o.E(80, 41, 14, 15, 2.2), (x, y) => Math.hypot((x - 80) / 7.4, (y - 41) / 8.4) > 1), c, { d: -0.05 });                                                         // asa
    // bojo com bolinhas e carinha
    const bojo = o.uni(o.corta(o.E(cx, 27, 38, 47, 2.3), (x, y) => y > 25), o.B(cx - 18, 70, 36, 7, { b: 1.5, r: 2 }));
    o.part(bojo, c, { th: [-0.85, -0.42, 0.5, 0.93] }); for (const [x, y] of [[14, 41], [76, 41], [24, 65], [66, 65], [45, 68]]) o.part(o.E(x, y, 3.2, 3.2, 2), '#fff4e0', { linha: false });
    for (const s of [-1, 1]) { o.part(o.E(cx + s * 11, 50, 4.4, 5.4, 2), '#ffffff'); o.part(o.E(cx + s * 11 + 1, 51, 2.4, 3.2, 2), '#3a2030', { linha: false }); o.p(cx + s * 11, 49, '#ffffff'); o.part(o.E(cx + s * 19, 57, 3.6, 2, 2), '#ff9ab0', { linha: false }); }
    o.part(o.corta(o.E(cx, 56, 5.4, 5.4, 2), (x, y) => y > 56), '#8a2438');
    // boca da xícara: borda, banco em volta e o volante
    o.part(o.E(cx, 26, 40, 17, 2), '#fff8f0'); o.part(o.E(cx, 27, 35, 13.4, 2), c, { d: -0.5 }); o.part(o.corta(o.E(cx, 30, 30, 11, 2), (x, y) => ((x - cx) / 20) ** 2 + ((y - 31) / 6) ** 2 > 1), '#ffb0a0', { d: -0.05 });
    o.part(o.Cil(cx - 2, 22, 4, 12), '#a8b0c4'); o.part(o.E(cx, 21, 11, 5, 2), '#ffc83a'); o.part(o.E(cx, 21, 6.4, 2.6, 2), '#c8503c');
  };
  D.balao = o => {
    // cordões e balões atrás do carrinho
    const bs = [[8, -2, 9.4, 0], [40, -3, 9.4, 1], [24, -11, 10, 2], [14, 11, 8.4, 3], [35, 12, 8.4, 4]];
    for (const [x, y] of bs) { const n = 30 - y; for (let v = 6; v < n; v++) { const u = v / n; o.p(x + (24 - x) * u * u, y + v, '#f4ecf4'); } }
    for (const [x, y, r, k] of bs) { const c = FESTA[k]; o.part(o.C(x, y + r + 1, 1.2, x, y + r + 2.5, 1.8), c); o.part(o.E(x, y, r, r * 1.12, 2), c); o.part(o.E(x - r * 0.36, y - r * 0.42, 2, 2.6, 2), '#ffffff', { linha: false }); }
    o.part(o.B(3, 27, 42, 14, { b: 1.5 }), '#f0483c', { outra: ['#fff4e0', x => Math.floor((x - 3) / 7) % 2 === 0] }); o.part(o.B(1, 24, 46, 5, { b: 1.5, n: [0, -0.6, 0.8] }), '#ffc83a');
    for (const x of [12, 36]) { o.part(o.E(x, 41, 6.4, 6.4, 2), '#5a4a78'); o.part(o.E(x, 41, 3.6, 3.6, 2), '#ffc83a'); }
  };
  D.lixeira = o => {                                          // lixeira de parque em forma de sapo
    const c = '#4ab84a';
    for (const s of [-1, 1]) o.part(o.E(24 + s * 14, 44, 8, 3.6, 2), c, { d: -0.1 });
    o.part(o.uni(o.Cil(7, 16, 34, 26, 2), o.E(24, 41, 17, 5, 2)), c, { textura: (x, y) => (rnd(x >> 2, y >> 2) > 0.92 ? -0.22 : 0) }); o.part(o.E(24, 38, 10, 7, 2), '#c8f09a');
    o.part(o.E(24, 17, 21, 12, 2.2), c, { d: 0.05 });
    for (const s of [-1, 1]) { o.part(o.E(24 + s * 11, 5, 7.4, 7.4, 2), c); o.part(o.E(24 + s * 11, 4, 4.8, 5, 2), '#ffffff'); o.part(o.E(24 + s * 10, 5, 2.2, 2.8, 2), '#3a2030', { linha: false }); }
    o.part(o.E(24, 21, 15.5, 7, 2.2), '#5a1c38', { d: -0.4 }); o.part(o.corta(o.E(24, 27, 9, 5, 2), (x, y) => y < 28), '#ff7a8a', { linha: false });
    o.part(o.corta(o.B(28, 15, 9, 9, { b: 1 }), (x, y) => x + y > 44), '#fff4e0'); o.part(o.C(14, 19, 1.8, 20, 22, 1.8), '#ffd22e');                                                 // guardanapo e casca de banana
  };

  // sombra no chão (px do mundo): elipses [x, y, rx, ry]; os objetos altos ganham a sombra projetada do cenario.js
  const SOMBRA = {
    barris: (W, H) => Array.from({ length: W / 16 }, (_, i) => [i * 16 + 10, 14, 8, 2.8]), cacto: () => [[10, 15, 7, 2.2]], feno: (W, H) => [[W / 2 + 2, H - 1, W / 2 + 1, 2.6]],
    poco: () => [[18, 28, 15, 5]], carroca: (W, H) => [[W / 2 + 2, H - 2, W / 2, 4]], guardasol: () => [[20, 20, 13, 12], [24, 31, 4, 1.5]], coqueiro: () => [[13, 15, 11, 3.6]], castelo: () => [[10, 15, 10, 2.6]], barco: (W, H) => [[W / 2, H - 2, W / 2, 4]],
    lapide: () => [[10, 15.5, 8.5, 2.2]], tumulo: (W, H) => [[W / 2 + 2, H - 0.5, W / 2 + 1, 2.4]], arvore: () => [[10, 15.5, 8, 2.6]], abobora: () => [[10, 15, 8, 2.4]], anjo: (W, H) => [[W / 2 + 2, H - 1, W / 2 + 1, 3]], fardos: (W, H) => [[W / 2 + 2, H - 1, W / 2 + 1, 3]],
    caixas: (W, H) => [[W / 2 + 1.5, H - 0.5, W / 2 + 0.5, 2.4]], tambores: (W, H) => Array.from({ length: W / 16 }, (_, i) => [i * 16 + 10, 14.5, 7.5, 2.8]),
    carrossel: (W, H) => [[W / 2 + 4, H - 9, W / 2, 11]], roda: (W, H) => [[W / 2 + 3, H, W / 2 + 2, 4]], tenda: (W, H) => [[W / 2 + 3, H, W / 2 + 1, 4]], barraca: (W, H) => [[W / 2 + 2, H - 0.5, W / 2 + 1, 3]], xicara: () => [[18, 26, 15, 6]], balao: () => [[10, 15, 8, 2.4]], lixeira: () => [[10, 15, 8, 2.4]],
  };
  const VARIA = { casa: 3, cacto: 2, guardasol: 4, lapide: 6, tumulo: 2, arvore: 2, abobora: 2, conteiner: 6, caixas: 2, tambores: 2, barraca: 5, xicara: 5 };           // quantos desenhos diferentes o índice do objeto escolhe
  const tem = kind => !!D[kind];
  // grade pura; W, H em pixels do mundo
  function desenha(kind, W, H, idx = 0) { const o = quadro(W * SUB, H * SUB); D[kind](o, idx % (VARIA[kind] || 1)); return o.fim(); }

  const cache = new Map();
  const chave = (kind, W, H, idx) => `${kind}|${W}|${H}|${idx % (VARIA[kind] || 1)}`;
  function pronto(kind, W, H, idx) {
    const k = chave(kind, W, H, idx); let c = cache.get(k);
    if (c) return c;
    const out = HD.finish(desenha(kind, W, H, idx));
    c = document.createElement('canvas'); c.width = out.w; c.height = out.h;
    const g = c.getContext('2d'), img = g.createImageData(out.w, out.h); img.data.set(out.data); g.putImageData(img, 0, 0);
    cache.set(k, c); return c;
  }
  // desenha com o canto do objeto na origem do contexto; false = este objeto ainda não é daqui
  function pinta(g, kind, W, H, idx) {
    if (!tem(kind) || typeof document === 'undefined') return false;
    g.fillStyle = 'rgba(28,14,40,.26)';
    for (const [x, y, rx, ry] of SOMBRA[kind] ? SOMBRA[kind](W, H) : []) for (let v = -ry; v < ry; v += 1 / 3) { const m = Math.round(rx * Math.sqrt(1 - (v / ry) ** 2) * 3) / 3; g.fillRect(Math.round((x - m) * 3) / 3, Math.round((y + v) * 3) / 3, 2 * m, 1 / 3); }
    const c = pronto(kind, W, H, idx), e = g.getTransform ? g.getTransform().a : 3, antes = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = e % SUB !== 0;                    // escala que não é múltipla de 3 (telas pequenas, miniaturas): suaviza
    g.drawImage(c, -(M + 1) / SUB, -(M + 1) / SUB, c.width / SUB, c.height / SUB);
    g.imageSmoothingEnabled = antes;
    return true;
  }
  // prepara um desenho que o mapa ainda não tem; true = fez um agora (chame de novo no próximo quadro)
  function adianta(def) {
    for (const [idx, [, , w, h, kind]] of (def.props || []).entries()) if (tem(kind) && !cache.has(chave(kind, w * 16, h * 16, idx))) { pronto(kind, w * 16, h * 16, idx); return true; }
    return false;
  }
  // Deixa os desenhos prontos aos poucos na tela inicial (cada um leva de 2 a 30 ms), para o mapa não demorar a abrir.
  // Durante a partida espera. primeiro = mapa que tem pressa; feito = chamado quando ele estiver completo
  function aquece(mapas, primeiro, feito) {
    const passo = () => {
      if (correndo) { setTimeout(passo, 60); return; }        // o mapa da sala passa na frente
      const jogo = document.getElementById('game'), jogando = jogo && jogo.style.display === 'block';
      if (primeiro && !adianta(primeiro)) { primeiro = null; if (feito) feito(); }
      else if (!primeiro && !jogando && !mapas.some(adianta)) return;
      setTimeout(passo, jogando && !primeiro ? 2000 : 25);
    };
    passo();
  }
  // Mapa escolhido na sala: prepara os objetos dele já, um por vez, e avisa. Só vale o último pedido
  let vez = 0, correndo = false;
  function pressa(def, feito) {
    const eu = ++vez; correndo = true;
    const passo = () => {
      if (eu !== vez) return;
      if (adianta(def)) { setTimeout(passo, 8); return; }
      correndo = false; if (feito) feito();
    };
    passo();
  }
  const api = { desenha, tem, pinta, adianta, aquece, pressa, TIPOS: Object.keys(D), M, SUB };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.Objetos = api;
})();
