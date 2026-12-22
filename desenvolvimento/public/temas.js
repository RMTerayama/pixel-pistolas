// Pintura dos mapas temáticos (Velho Oeste, Estação, Praia, Cemitério, Porto, Parque, Cidade e Fazenda).
// Cada tema desenha o chão e a parede tile a tile e cada objeto (props de shared.js) inteiro.
// É só cenário: a colisão vem da grade do mapa. Carregado antes de ambiente.js.
const Temas = (() => {
  const noise = (x, y) => { const v = Math.sin(77 * x + 19 * y) * 7351; return v - Math.floor(v); };
  const dk = (hex, f) => {
    const n = parseInt(hex.slice(1), 16), c = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
    return `rgb(${c(16)},${c(8)},${c(0)})`;
  };
  function kit(g) {
    const r = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    // círculo em pixels (linhas inteiras, sem serrilhado borrado)
    const disc = (c, cx, cy, rad) => {
      for (let dy = -rad; dy <= rad; dy++) { const w = Math.round(Math.sqrt(rad * rad - dy * dy)); r(c, cx - w, cy + dy, 2 * w, 1); }
    };
    // círculo dividido em fatias (carrossel, guarda-sol)
    const wedges = (cx, cy, rad, colors, n) => {
      for (let dy = -rad; dy < rad; dy++) for (let dx = -rad; dx < rad; dx++) {
        if (dx * dx + dy * dy > rad * rad) continue;
        const a = Math.atan2(dy + 0.5, dx + 0.5) + Math.PI;
        r(colors[Math.floor(a / (2 * Math.PI) * n) % colors.length], cx + dx, cy + dy, 1, 1);
      }
    };
    const txt = (s, x, y, c, size = 6) => {
      g.fillStyle = c; g.font = `bold ${size}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(s, x, y);
    };
    return { g, r, disc, wedges, txt };
  }
  const specks = (k, x, y, i, j, colors, count) => {
    for (let s = 0; s < count; s++)
      k.r(colors[s % colors.length], x + Math.floor(noise(i + s * 3, j) * 15), y + Math.floor(noise(j + s, i * 2) * 15), 2, 1);
  };

  const T = {};

  // ---------------- Velho Oeste ----------------
  // Mockup v2: terra batida com pedrinhas, rachaduras e capim seco, rua com sulcos de roda e pegadas de cavalo,
  // cerca de madeira com mourões, casas de tábua com telhado de ripas, varanda e janelas com lampião.
  T.west = {
    floor(k, c) {
      const { x, y, i, j, n, row } = c;
      const big = noise(Math.floor(i / 3), Math.floor(j / 3) + 40);
      if (row) {
        k.r(n > .5 ? '#a8784a' : '#a47448', x, y, 16, 16);
        for (let s = 0; s < 6; s++) k.r(s % 2 ? '#b8885a' : '#94683e', x + Math.floor(noise(i + s, j * 3) * 30) / 2, y + Math.floor(noise(j + s * 2, i) * 30) / 2, 1, .5);
        const rut = j === row[0] ? 5 : 10;                                    // sulcos das rodas
        k.r('#8a5f3a', x, y + rut, 16, 1.5); k.r('#bf8f5e', x, y + rut + 1.5, 16, .5);
        if (n > .7) for (let s = 0; s < 3; s++) { const hx = x + 2 + s * 5, hy = y + (j === row[0] ? 10 : 3) + (s % 2); k.r('#8a5f3a', hx, hy, 2, 1.5); k.r('#8a5f3a', hx + .5, hy + 1.5, 1, .5); }   // ferraduras
        return;
      }
      k.r(big > .55 ? (n > .5 ? '#d2a264' : '#cf9f61') : (n > .5 ? '#cc9b5e' : '#c9985b'), x, y, 16, 16);
      if (big < .12 && n < .6) {                                              // barro seco rachado
        let cx = x + 2 + n * 8, cy = y + 2;
        for (let s = 0; s < 12; s++) { k.r('#9a6c40', cx, cy, .5, .5); k.r('#dcae74', cx + .5, cy, .5, .5); if (noise(i + s, j) > .5) cx += .5; else cy += .5; cx += noise(j, i + s) > .6 ? -.5 : .5; cy += .5; }
        k.r('#9a6c40', x + 3 + n * 4, y + 9, 4, .5); k.r('#9a6c40', x + 6 + n * 4, y + 9.5, .5, 3);
      }
      for (let s = 0; s < 5; s++) {                                           // pedrinhas com sombra
        const px = x + Math.floor(noise(i + s * 3, j) * 30) / 2, py = y + Math.floor(noise(j + s, i * 2) * 30) / 2;
        k.r(s % 2 ? '#e2b87e' : '#b48650', px, py, 1, .5); if (s === 0) { k.r('#a09080', px, py, 1.5, 1); k.r('#7a6a5a', px, py + 1, 1.5, .5); }
      }
      if (n > .9) {                                                           // tufo de capim seco
        for (let s = 0; s < 5; s++) k.r(s % 2 ? '#a89a48' : '#8c8038', x + 5 + s, y + 8 - (s % 3), .5, 3 + (s % 3));
        k.r('#c8b860', x + 7, y + 6, .5, 1); k.r('#00000020', x + 5, y + 11, 6, .5);
      } else if (n < .012) { k.r('#e8e0d0', x + 5, y + 8, 4, 1); k.r('#e8e0d0', x + 6, y + 7, .5, 3); k.r('#e8e0d0', x + 8, y + 7, .5, 3); }   // ossinho
    },
    wall(k, c) { fence(k, c, c.n > .5 ? '#c99a5d' : '#c69759'); },
    props: {
      casa(k, W, H, idx) { building(k, W, H, ['#8e4a30', '#6f5a3a', '#7a3b3b'][idx % 3], ['#9c6a3c', '#8a7a5a', '#a07448'][idx % 3]); },
      saloon(k, W, H) {
        building(k, W, H, '#6b4a2d', '#a8743f');
        k.r('#2a1a10', 5.5, H - 18.5, W - 11, 11); k.r('#e8c47a', 6.5, H - 17.5, W - 13, 9); k.r('#f6dc98', 6.5, H - 17.5, W - 13, 1.5);
        k.r('#a06a30', 6.5, H - 9.5, W - 13, 1);
        k.txt('SALOON', W / 2, H - 13, '#5a2a14', 7);
        k.r('#3b2414', W / 2 - 6, H - 7, 12, 7); k.r('#c58a4a', W / 2 - 5, H - 6, 4.5, 4); k.r('#c58a4a', W / 2 + .5, H - 6, 4.5, 4);   // portas de vaivém
        for (let s = 0; s < 4; s++) { k.r('#8a5a30', W / 2 - 5, H - 5.5 + s, 4.5, .5); k.r('#8a5a30', W / 2 + .5, H - 5.5 + s, 4.5, .5); }
      },
      xerife(k, W, H) {
        building(k, W, H, '#5b5048', '#8f7a62');
        k.r('#2a1a10', 9.5, H - 18.5, W - 19, 11); k.r('#d8cfb8', 10.5, H - 17.5, W - 21, 9); k.r('#ece4d0', 10.5, H - 17.5, W - 21, 1.5);
        k.txt('XERIFE', W / 2 + 4, H - 13, '#3a2a1a', 7);
        k.disc('#a07a18', 20, H - 13, 3.5); k.disc('#e8b628', 20, H - 13, 3); k.r('#fff1a8', 19, H - 14, 1, 1);
        k.r('#1b1b1b', W - 18, H - 6.5, 8, 4.5); for (let b = 0; b < 4; b++) k.r('#9a9a9a', W - 17 + b * 2, H - 6.5, .5, 4.5);
      },
      barris(k, W) {
        for (let b = 0; b < W; b += 16) {
          k.disc('#00000038', b + 9.5, 11, 7); k.disc('#3a2414', b + 8, 8.5, 7.5); k.disc('#7a4a26', b + 8, 8.5, 7); k.disc('#9a6232', b + 7.5, 8, 6);
          for (let s = -5; s <= 5; s += 2.5) k.r('#6a4020', b + 8 + s, 2.5, .5, 12);                  // aduelas
          k.disc('#5a5a5e', b + 8, 8.5, 4.5); k.disc('#9a6232', b + 8, 8.5, 4); k.disc('#b07848', b + 7, 7.5, 2);   // aro de ferro e tampa
          k.r('#c8c8cc', b + 4, 5, 2, .5); k.r('#2b1a0e', b + 8, 8.5, 1, 1);
        }
      },
      carroca(k, W, H) {
        k.r('#00000038', 4, 6, W, H - 2);
        for (const [wx, wy] of [[3, -.5], [W - 13, -.5], [3, H - 4], [W - 13, H - 4]]) {           // rodas com raios
          k.r('#2b1a0e', wx, wy, 10, 4.5); k.r('#6a4428', wx + .5, wy + .5, 9, 3.5); for (let s = 1; s < 9; s += 2) k.r('#2b1a0e', wx + s, wy + .5, .5, 3.5); k.r('#8a8a8e', wx, wy + 2, 10, .5);
        }
        k.r('#5e3a20', -7, H / 2 - 1, 9, 2); k.r('#8a5a33', -7, H / 2 - 1, 9, .5); k.r('#5e3a20', -8, H / 2 - 3, 1, 6);
        k.r('#4a2e18', 2, 3, W - 4, H - 6); k.r('#7a4a26', 2.5, 3.5, W - 5, H - 7);
        k.r('#a89a7a', 3.5, 3, W - 7, H - 7.5); k.r('#efe3c4', 4, 3.5, W - 8, H - 9); k.r('#fff8e6', 4, 3.5, W - 8, 2);   // lona
        for (let s = 9; s < W - 6; s += 9) { k.r('#cdbf9c', s, 3.5, 2, H - 9); k.r('#fffaf0', s - 1, 3.5, 1, H - 9); }
        k.r('#d8cba8', 4, H - 8, W - 8, 2.5);
        k.r('#a8743f', 3, H - 5.5, W - 6, 2.5); k.r('#c88c50', 3, H - 5.5, W - 6, .5);
      },
      cacto(k) {
        k.r('#00000038', 4, 13.5, 11, 3);
        const arm = (x0, y0, w, h, c, l) => { k.r(c, x0, y0, w, h); k.r(l, x0 + .5, y0, 1, h - .5); };
        arm(5.5, 0, 6, 15, '#2f6a2a', '#5fa244'); k.r('#3f7a32', 7, 0, 3, 15); k.r('#6cb44e', 7, .5, 1, 13); k.r('#2a5a24', 10, 1, 1, 14);
        arm(1.5, 3.5, 3.5, 7, '#2f6a2a', '#5fa244'); k.r('#2f6a2a', 1.5, 9, 5, 2.5); k.r('#3f7a32', 2, 9.5, 4, 1);
        arm(12, 1.5, 3.5, 7, '#2f6a2a', '#5fa244'); k.r('#2f6a2a', 10, 7, 5.5, 2.5); k.r('#3f7a32', 10.5, 7.5, 4.5, 1);
        for (const [sx, sy] of [[6, 3], [9, 6], [6.5, 11], [2, 5], [13.5, 4], [9.5, 12]]) k.r('#f0e8c0', sx, sy, .5, .5);
        k.r('#e86a8a', 7, -1, 3, 1.5); k.r('#ffb0c0', 7.5, -1, 1, .5); k.r('#f2c230', 13, 1, 1.5, 1);
      },
      feno(k, W) {
        k.r('#00000030', 2, 5, W, 12); k.r('#7a5a1c', 0, 2, W, 13); k.r('#d0a840', .5, 2.5, W - 1, 11.5); k.r('#f0cc68', .5, 2.5, W - 1, 2);
        for (let s = 1; s < W - 1; s += 1.5) { k.r(noise(s, 3) > .5 ? '#b88d2e' : '#e8c060', s, 4 + noise(3, s) * 3, .5, 3 + noise(s, 7) * 4); }
        k.r('#8a6a24', .5, 12.5, W - 1, 1.5);
        for (const bx of [W / 3, W * 2 / 3]) { k.r('#7a4a26', bx, 2, 1, 12); k.r('#a87040', bx, 2, .5, 12); }   // amarras
        for (let s = 0; s < W; s += 3) k.r('#f6dc80', s + noise(s, 1) * 2, 1.5 + noise(1, s), .5, 1.5);   // palha solta
      },
      poco(k) {
        k.disc('#00000038', 18, 19, 14);
        k.disc('#4a4540', 16, 17, 14); k.disc('#8a847c', 16, 16, 13.5);
        for (let a = 0; a < 16; a++) {                                     // pedras do anel
          const ang = a / 16 * Math.PI * 2, px = 16 + Math.cos(ang) * 11, py = 16 + Math.sin(ang) * 11;
          k.r(a % 2 ? '#a09a90' : '#b4aea4', px - 2, py - 1.5, 4, 3); k.r('#5f5a54', px - 2, py + 1, 4, .5);
        }
        k.disc('#1e3a50', 16, 16, 8.5); k.disc('#2f5878', 16, 16.5, 7.5); k.disc('#3b6a8f', 15, 15.5, 5); k.r('#9fd0e8', 12, 13, 3, .5); k.r('#9fd0e8', 17, 18, 2, .5);
        k.r('#2b1a0e', 2, 5, 3, 17); k.r('#2b1a0e', 27, 5, 3, 17); k.r('#6e4a2c', 2.5, 5, 2, 16.5); k.r('#6e4a2c', 27.5, 5, 2, 16.5);
        k.r('#3a2414', 1, 3.5, 30, 4); k.r('#8a5a33', 1.5, 4, 29, 2.5); k.r('#b07a45', 1.5, 4, 29, .5);   // travessa
        k.r('#c8b89a', 15.5, 7, .5, 5); k.r('#5e3a20', 13, 11, 6, 4.5); k.r('#8a5a33', 13.5, 11.5, 5, 1); k.r('#5a5a5e', 13, 12.5, 6, .5);   // balde
      },
    },
  };
  // casa de madeira vista de cima: telhado de ripas com cumeeira e, embaixo, fachada de tábuas com varanda
  function building(k, W, H, roof, front) {
    k.r('#00000038', 5, 5, W, H);
    const RH = H - 9;
    k.r(dk(roof, .5), -.5, -.5, W + 1, RH + 2);
    for (let r = 0; r * 3 < RH; r++) for (let q = (r % 2 ? -3 : 0); q < W; q += 6) {   // ripas desencontradas
      const v = noise(q + r, r * 3 + W), x0 = Math.max(.5, q + .5), x1 = Math.min(W - .5, q + 6);
      if (x1 - x0 < 1) continue;
      k.r(v > .7 ? dk(roof, 1.12) : v < .2 ? dk(roof, .88) : roof, x0, .5 + r * 3, x1 - x0 - .5, 2.5);
      k.r(dk(roof, .7), x0, 2.5 + r * 3, x1 - x0 - .5, .5);
    }
    k.r(dk(roof, 1.25), .5, .5, W - 1, .5);
    k.r(dk(roof, .55), .5, RH - .5, W - 1, 1.5);                     // beiral
    // fachada de tábuas verticais
    k.r(dk(front, .55), 0, RH + 1, W, H - RH - 1);
    for (let s = 0; s < W; s += 3) k.r(noise(s, W) > .5 ? front : dk(front, .9), s + .5, RH + 1, 2.5, H - RH - 4);
    k.r('#00000040', 0, RH + 1, W, 1);                                // sombra do beiral
    for (const wx of [4, W - 10]) {                                   // janelas acesas com venezianas
      k.r('#3b2414', wx - 1.5, RH + 1.5, 9, 5); k.r('#f2c46d', wx, RH + 2, 6, 3.5); k.r('#fff0b0', wx, RH + 2, 6, 1); k.r('#3b2414', wx + 2.75, RH + 2, .5, 3.5);
    }
    k.r('#2a1a10', W / 2 - 3.5, RH + 1, 7, H - RH - 2); k.r('#5a3a22', W / 2 - 3, RH + 1.5, 6, H - RH - 3); k.r('#c9a24a', W / 2 + 1.5, RH + 4.5, .5, .5);
    k.r(dk(front, .7), 0, H - 3, W, 3); k.r(dk(front, 1.1), 0, H - 3, W, .5);   // varanda de tábuas
    for (let s = 0; s < W; s += 4) k.r(dk(front, .55), s, H - 2.5, .5, 2.5);
    for (const px of [1, W - 2.5]) { k.r('#3b2414', px, RH, 1.5, H - RH); k.r(dk(front, 1.15), px, RH, .5, H - RH); }
  }

  // ---------------- Estação de trem ----------------
  // Mockup v2: plataforma de lajes de pedra com piso tátil amarelo, trilhos sobre brita e dormentes, muro de
  // tijolo com capa de pedra, vagões com teto de chapa e janelas, locomotiva a vapor, colunas de ferro com lampião.
  T.station = {
    floor(k, c) {
      const { x, y, i, j, n, row, def } = c;
      if (row) {
        // brita, dormentes de madeira e trilhos de aço com brilho
        k.r('#6a655e', x, y, 16, 16);
        for (let s = 0; s < 14; s++) k.r(['#7d776f', '#58534d', '#8a847b', '#4c4843'][s % 4], x + Math.floor(noise(i + s, j * 3) * 31) / 2, y + Math.floor(noise(j + s * 2, i) * 31) / 2, 1, .5);
        for (let s = 1; s < 16; s += 5) { k.r('#3a2618', x + s - .5, y + 1, 3.5, 14.5); k.r('#6a4a32', x + s, y + 1, 2.5, 14); k.r('#7e5a3e', x + s, y + 1, .5, 14); k.r('#2e2e32', x + s + .5, y + 2, 1, 1); k.r('#2e2e32', x + s + .5, y + 13, 1, 1); }
        for (const at of j === row[0] ? [7] : [8]) {
          k.r('#3a3c42', x, y + at - 1, 16, 3); k.r('#8a8f98', x, y + at - 1, 16, 1.5); k.r('#e0e4ea', x, y + at - 1, 16, .5); k.r('#24262a', x, y + at + 1.5, 16, .5);
        }
        return;
      }
      // lajes 8x8 de pedra clara, cada uma com borda acesa e junta escura
      for (let q = 0; q < 2; q++) for (let r = 0; r < 2; r++) {
        const v = noise(i * 2 + q, j * 2 + r + 30), px = x + q * 8, py = y + r * 8;
        k.r(v > .66 ? '#c2bcae' : v > .33 ? '#bab4a6' : '#b2ac9e', px, py, 8, 8);
        k.r('#d2ccbe', px, py, 8, .5); k.r('#d2ccbe', px, py, .5, 8); k.r('#8e887c', px, py + 7.5, 8, .5); k.r('#9a9488', px + 7.5, py, .5, 8);
        if (v < .07) { k.r('#9a9488', px + 2, py + 2, .5, 2.5); k.r('#9a9488', px + 2.5, py + 4.5, 2, .5); }
      }
      if (n > .975) { k.r('#f2efe6', x + 4, y + 9, 3, 2); k.r('#c0392b', x + 4, y + 9, 3, .5); }          // bilhete no chão
      else if (n < .012) { k.r('#e8e4d8', x + 6, y + 4, 5, 4); for (let s = 5; s < 8; s++) k.r('#9a9488', x + 6.5, y + s, 4, .5); }   // jornal
      // piso tátil amarelo na beira da plataforma
      const lanes = def.lanes.rows;
      const edge = (yy, dark) => {
        k.r('#d8b232', x, yy, 16, 3.5); k.r('#f0cc48', x, yy, 16, .5);
        for (let d = 1; d < 16; d += 2.5) { k.r('#b8961e', x + d, yy + 1.5, 1, 1); k.r('#ffe680', x + d, yy + 1, .5, .5); }
        k.r('#d0cbbe', x, dark, 16, 1.5); k.r('#5a564e', x, dark + (dark > y + 8 ? 1.5 : -.5), 16, .5);
      };
      if (lanes.some(([a]) => j === a - 1)) edge(y + 10, y + 14);
      if (lanes.some(([, b]) => j === b + 1)) edge(y + 2.5, y);
    },
    wall(k, { x, y, i, j, n }) {
      bricks(k, x, y, 16, ['#9a5040', '#b05c4a', '#6d372b'], i * 5 + j);
      k.r('#8e887c', x, y, 16, 3); k.r('#c2bcae', x, y, 16, 1); k.r('#5a564e', x, y + 3, 16, .5);    // capa de pedra
      k.r('#4e271f', x, y + 15, 16, 1);
      if (n > .93) { k.r('#e8e4d8', x + 3, y + 6, 10, 7); k.r('#3b5b7a', x + 3.5, y + 6.5, 9, 2); for (let s = 10; s < 13; s++) k.r('#9a9488', x + 4, y + s, 8, .5); k.r('#c0392b', x + 10, y + 10, 2, 2); }   // cartaz
    },
    props: {
      vagao(k, W, H, idx) {
        const body = ['#2f6db5', '#b8412f', '#3f8a5a', '#c98a2a'][idx % 4];
        k.r('#00000040', 3, 5, W, H);
        k.r('#2a2a2e', -3, 6, 4, 4); k.r('#2a2a2e', W - 1, 6, 4, 4); k.r('#4a4a50', -3, 7, 4, 1); k.r('#4a4a50', W - 1, 7, 4, 1);   // engates
        k.r('#14161c', 0, 0, W, H);
        // teto de chapa arredondado: faixa clara no meio, nervuras e respiros
        k.r('#8a909a', 1, 1, W - 2, H - 9); k.r('#a8aeb8', 1, 2.5, W - 2, H - 13); k.r('#c8ced6', 1, 4, W - 2, 2); k.r('#e8ecf0', 1, 4.5, W - 2, .5);
        k.r('#6a707a', 1, H - 10, W - 2, 1.5);
        for (let s = 6; s < W - 3; s += 6) k.r('#7e848e', s, 1, .5, H - 9);
        for (let s = 14; s < W - 10; s += 24) { k.r('#5a606a', s, 5, 8, 4); k.r('#8a909a', s + .5, 5.5, 7, 1); for (let t = 0; t < 4; t++) k.r('#3a3e46', s + 1 + t * 2, 7, 1, 1.5); }
        // lateral com janelas e portas
        k.r(body, 1, H - 8, W - 2, 7); k.r(dk(body, 1.3), 1, H - 8, W - 2, 1); k.r(dk(body, .7), 1, H - 2, W - 2, 1);
        k.r('#f2efe6', 1, H - 3.5, W - 2, .5);
        for (let s = 6; s < W - 8; s += 9) { k.r('#1c2430', s - .5, H - 6.5, 6, 3.5); k.r('#9fd3ff', s, H - 6, 5, 2.5); k.r('#e0f4ff', s, H - 6, 1.5, 1); k.r('#ffd36b', s + 3, H - 4.5, 2, 1); }
        for (const dx of [2, W - 6]) { k.r(dk(body, .6), dx, H - 7.5, 4, 6.5); k.r('#c9c9c9', dx + 3, H - 4.5, .5, 1); }
      },
      locomotiva(k, W, H) {
        k.r('#00000040', 3, 5, W, H);
        k.r('#14161c', 0, 0, W, H);
        // caldeira preta cilíndrica (faixas de luz) indo para a frente (direita)
        const bx = 16, bw = W - 26, bh = H - 10, cy = 1 + bh / 2;
        [['#1c1e24', 0, 1], ['#2e3038', .1, .9], ['#44474f', .2, .7], ['#5c606a', .3, .45], ['#7a7e88', .33, .38]].forEach(([c, a, b]) => k.r(c, bx, 1 + bh * a, bw, bh * (b - a)));
        k.r('#a8acb6', bx, 1 + bh * .34, bw, .5);
        for (let s = bx + 6; s < bx + bw; s += 10) { k.r('#c9a24a', s, 1, 1.5, bh); k.r('#f0d070', s, 1, .5, bh); }   // cintas de latão
        k.disc('#0c0d10', bx + bw - 8, cy, 4); k.disc('#3a3c44', bx + bw - 8.5, cy - .5, 3); k.disc('#0c0d10', bx + bw - 8, cy, 2);   // chaminé
        k.disc('#a07a28', bx + 14, cy, 3.5); k.disc('#e8c040', bx + 13.5, cy - .5, 2.5); k.r('#fff0a0', bx + 12.5, cy - 2, 1, .5);    // domo
        // cabine vermelha atrás, com janelas acesas
        k.r('#8a2a1e', 1, 0.5, 16, H - 8); k.r('#c84a32', 2, 1.5, 14, H - 10); k.r('#e8684a', 2, 1.5, 14, 1); k.r('#6a1e16', 2, H - 9, 14, 1);
        k.r('#2a1a14', 4, 4, 10, 6); k.r('#ffd36b', 5, 5, 3.5, 4); k.r('#ffd36b', 9.5, 5, 3.5, 4); k.r('#fff0b0', 5, 5, 3.5, 1);
        // limpa-trilhos e farol
        for (let s = 0; s < 8; s++) k.r('#5a5c62', W - 10 + s, 2 + s * .5, 1, H - 12 - s);
        k.disc('#3a3c42', W - 8, H / 2 - 4, 2.5); k.disc('#fff4b9', W - 8, H / 2 - 4, 1.5); k.r('#ffffff', W - 8.5, H / 2 - 5, .5, .5);
        // lateral: chassi vermelho e rodas
        k.r('#8a2a1e', 1, H - 8, W - 2, 7); k.r('#c84a32', 1, H - 8, W - 2, 1);
        for (let s = 18; s < W - 12; s += 11) { k.disc('#1c1e24', s, H - 3, 3.5); k.disc('#c84a32', s, H - 3, 2.5); k.disc('#e8c040', s, H - 3, .5); }
        k.r('#a8aeb8', 16, H - 3.5, W - 30, .5);
        k.r('#fff4b9', W - 4, H - 7, 2.5, 2.5);
      },
      pilar(k) {
        // coluna de ferro verde com base de pedra e lampião no alto (a luz vem de GLOW.pilar)
        k.r('#00000038', 5, 8, 11, 9);
        k.r('#6e685c', 2.5, 11, 11, 5); k.r('#b2ac9e', 2.5, 11, 11, 1); k.r('#8e887c', 2.5, 15, 11, 1);
        k.r('#1e3a2a', 5.5, -2, 5, 14); k.r('#2e5a40', 6, -2, 4, 13.5); k.r('#4a8a62', 6.5, -2, 1, 13.5); k.r('#1e3a2a', 9, -2, .5, 13.5);
        k.r('#1e3a2a', 4, 9.5, 8, 2); k.r('#4a8a62', 4, 9.5, 8, .5);
        k.r('#1e3a2a', 3, -4, 10, 2.5); k.r('#4a8a62', 3, -4, 10, .5);
        k.r('#1a1a1e', 6, -8.5, 4, 4.5); k.r('#ffd36b', 6.5, -8, 3, 3.5); k.r('#fff4c0', 7, -7.5, 1, 1.5); k.r('#1a1a1e', 5.5, -9, 5, 1);
      },
      banco(k, W) {
        k.r('#00000035', 2, 10, W, 5);
        for (const lx of [2, W - 4]) { k.r('#1e1e22', lx, 3, 2, 12); k.r('#4a4a50', lx, 3, .5, 12); }
        for (const [sy, c] of [[2.5, '#8a5a30'], [5.5, '#9a6235'], [8.5, '#a86e3c']]) { k.r('#4a2e18', 0, sy, W, 2.5); k.r(c, 0, sy, W, 2); k.r('#c48d58', 0, sy, W, .5); }
        k.r('#1e1e22', 0, 11, W, 1);
      },
      banca(k, W, H) {
        k.r('#00000038', 4, 5, W, H);
        k.r('#1a3a24', 0, 0, W, H); k.r('#2f5e3c', 1, 1, W - 2, H - 13); for (let s = 3; s < W - 1; s += 3) k.r('#3f7a4c', s, 1, 1.5, H - 13); k.r('#5a9a6a', 1, 1, W - 2, 1);
        // toldo listrado com franja
        for (let s = 0; s < W; s += 4) { k.r((s / 4) % 2 ? '#f6f0e0' : '#2f8a4c', s, H - 14, 4, 3.5); k.disc((s / 4) % 2 ? '#f6f0e0' : '#2f8a4c', s + 2, H - 10.5, 2); }
        k.r('#1a3a24', 0, H - 9, W, 9); k.r('#e8c63a', 1, H - 8.5, W - 2, 1);
        ['#e8473c', '#f6f0e0', '#3b7fd6', '#f2c230', '#c35bd6', '#3fae6a'].forEach((c, s) => { k.r(c, 2 + s * 5, H - 7, 4, 5.5); k.r('#ffffff70', 2 + s * 5, H - 7, 4, 1); k.r('#00000030', 5.5 + s * 5, H - 7, .5, 5.5); });
        k.r('#f6f0e0', 4, H - 15.5, W - 8, 2); k.txt('JORNAIS', W / 2, H - 14.5, '#1a3a24', 3);
      },
      bilheteria(k, W, H) {
        k.r('#00000040', 5, 6, W, H);
        k.r('#18283a', -1, -1, W + 2, H - 12);
        for (let r = 0; r < H - 15; r += 3) { k.r(r % 6 ? '#3b5b7a' : '#456a8c', 0, r, W, 2.5); k.r('#2c4560', 0, r + 2.5, W, .5); }   // telhado de zinco
        k.r('#6a8aac', 0, 0, W, .5); k.r('#24384d', W / 2 - .5, 0, 1, H - 14);
        k.disc('#c9a24a', W / 2, 15, 8.5); k.disc('#18283a', W / 2, 15, 7.5); k.disc('#f4f1e6', W / 2, 15, 7);   // relógio
        for (let a = 0; a < 12; a++) k.r('#24384d', W / 2 + Math.round(Math.cos(a / 6 * Math.PI) * 6) - .25, 15 + Math.round(Math.sin(a / 6 * Math.PI) * 6) - .25, .5, .5);
        k.r('#222', W / 2 - .25, 10.5, .5, 4.5); k.r('#222', W / 2, 14.75, 3.5, .5); k.r('#c0392b', W / 2 - .5, 14.5, 1, 1);
        k.r('#2c4560', 0, H - 13, W, 13); for (let s = 0; s < W; s += 4) k.r('#24384d', s, H - 13, .5, 13);
        k.r('#c9a24a', 5, H - 12.5, W - 10, 6); k.r('#f2c230', 5.5, H - 12, W - 11, 5); k.txt('BILHETES', W / 2, H - 9.5, '#24384d', 6);
        for (let s = 6; s < W - 8; s += 14) { k.r('#18283a', s - .5, H - 5.5, 10, 4); k.r('#ffd890', s, H - 5, 9, 3); k.r('#fff0c8', s, H - 5, 9, 1); k.r('#18283a', s + 4.25, H - 5, .5, 3); }
      },
    },
  };

  // ---------------- Praia ----------------
  // Mockup v2: mar turquesa com cáusticas e degradê de fundo, faixa de areia molhada com espuma, areia com
  // ondulações, pegadas e conchas, pedras irregulares com musgo, barcos a remo, guarda-sóis com canga e calçadão de madeira.
  const SAND = n => n > .5 ? '#ecd49a' : '#e8cf93';
  const SEA = ['#1f7fa8', '#2794b6', '#33a9c2', '#4cc0cb'];
  const rock = (k, cx, cy, s, n) => {           // pedra arredondada: sombra, contorno, corpo, face iluminada e brilho
    k.disc('#00000030', cx + 1.5, cy + 2, s);
    k.disc('#4a4540', cx, cy, s); k.disc('#7d776f', cx, cy - .5, s - .5); k.disc('#9a948a', cx - 1, cy - 1.5, s - 2);
    k.disc('#b8b1a5', cx - 1.5, cy - 2.5, Math.max(1, s / 3)); k.r('#d8d2c6', cx - s / 2, cy - s + 1.5, 1.5, .5);
    k.r('#5f5a54', cx - s + 1.5, cy + s - 2, 2 * s - 3, 1);
    if (n > .55) { k.r('#6a8a4e', cx - s + 1, cy - 1, 2, 1.5); k.r('#557540', cx - s + 1.5, cy + .5, 1, 1); }
  };
  T.beach = {
    floor(k, c) {
      const { x, y, i, j, n, row, def } = c;
      const sea = def.sea || 0;
      if (j <= sea) {
        // degradê de fundo + manchas mais claras (bancos de areia) + rede de cáusticas
        k.r(SEA[Math.min(3, j)], x, y, 16, 16);
        if (j === sea) { k.r('#62cccd', x, y + 9, 16, 7); k.r('#7fd8d2', x, y + 13, 16, 3); }
        for (let s = 0; s < 5; s++) {
          const cx = x + Math.floor(noise(i * 5 + s, j * 3) * 28) / 2, cy = y + Math.floor(noise(j * 5 + s, i * 7) * 28) / 2, w = 2 + noise(i + s, j) * 3;
          k.r('#9be4ea80', cx, cy, w, .5); k.r('#9be4ea80', cx + w, cy - .5, .5, .5); k.r('#9be4ea60', cx - .5, cy + .5, .5, 1);
        }
        if (n > .8) { k.r('#c8f4f6', x + 3, y + 5, 2, .5); k.r('#c8f4f6', x + 11, y + 11, 1.5, .5); }
        if (j <= 1 && n < .12) for (let f = 0; f < 3; f++) k.r('#1b6a8c', x + 4 + f * 2.5, y + 8 + (f % 2), 1.5, .5);   // cardume
        return;
      }
      if (row) {
        // calçadão de tábuas: veios, pregos e frestas escuras
        k.r('#5a3a22', x, y, 16, 16);
        for (let p = 0; p < 4; p++) {
          const v = noise(i * 2 + p, j * 3), py = y + p * 4;
          k.r(v > .6 ? '#b27a48' : v > .3 ? '#a87044' : '#9d683e', x, py, 16, 3.5);
          k.r('#c48d58', x, py, 16, .5); k.r('#7e5230', x, py + 3, 16, .5);
          k.r('#8a5a34', x + 2 + Math.floor(v * 8), py + 1.5, 4, .5);
          if ((i + p) % 3 === 0) { k.r('#5a3a22', x + 15.5, py, .5, 3.5); k.r('#d8c0a0', x + 14.5, py + 1, .5, .5); k.r('#d8c0a0', x + 14.5, py + 2.5, .5, .5); }
        }
        if (j === row[0]) { k.r('#3d2614', x, y, 16, 1.5); k.r('#d8b07a', x, y + 1.5, 16, .5); }
        if (j === row[1]) k.r('#3d2614', x, y + 15, 16, 1);
        return;
      }
      k.r(SAND(n), x, y, 16, 16);
      // ondulações do vento: arcos curtos claro/escuro
      for (let s = 0; s < 3; s++) {
        const rx = x + Math.floor(noise(i + s * 5, j * 2) * 20) / 2, ry = y + 2 + s * 5 + Math.floor(noise(j, i + s) * 4) / 2;
        k.r('#d9bd7f', rx, ry + .5, 5, .5); k.r('#f6e4b4', rx + .5, ry, 4, .5);
      }
      specks(k, x, y, i, j, ['#cfb072', '#f8eac0', '#bba070'], 4);
      if (j === sea + 1) {                          // areia molhada e espuma
        k.r('#c9ac74', x, y, 16, 6); k.r('#d3b67c', x, y + 6, 16, 1.5);
        k.r('#f4fbfb', x, y, 16, 1.5); k.r('#e2f5f5', x + (i % 2 ? 2 : 8), y + 1.5, 6, 1); k.r('#ffffff', x + (i % 3) * 4, y + 2.5, 2, .5);
      }
      if (n > .955) { k.r('#f6d6c8', x + 6, y + 7, 3, 2); k.r('#e8b4a2', x + 7, y + 8, 1, 1); k.r('#fff0ea', x + 6, y + 7, 1, .5); }   // concha
      else if (n > .948) { const sx = x + 7, sy = y + 7; k.r('#e8743c', sx, sy - 2, 1, 5); k.r('#e8743c', sx - 2, sy, 5, 1); k.r('#f29a5a', sx, sy, 1, 1); }   // estrela-do-mar
      else if (n < .06) for (let f = 0; f < 3; f++) { k.r('#d2b67a', x + 3 + f * 4, y + 3 + f * 3.5 + (f % 2) * 2, 2, 2.5); k.r('#c4a86c', x + 3.5 + f * 4, y + 5 + f * 3.5 + (f % 2) * 2, 1, .5); }   // pegadas
    },
    wall(k, { x, y, i, j, n, def }) {
      const wet = j <= (def.sea || 0);
      k.r(wet ? SEA[Math.min(3, j)] : SAND(n), x, y, 16, 16);
      if (wet) { k.disc('#d8f4f6', x + 8, y + 10, 8); k.disc(SEA[Math.min(3, j)], x + 8, y + 9.5, 7.5); }   // anel de espuma
      const m = noise(j, i);
      rock(k, x + 3.5 + m * 9, y + 5, 3.5, 1 - n);                 // pedra de trás
      rock(k, x + 7.5 + (n - .5) * 2, y + 9, 6, n);
      rock(k, x + (m > .5 ? 3 : 13), y + 12.5, 2.5, m);            // pedrinha da frente
    },
    props: {
      barco(k, W, H) {
        const L = W - 10;                             // barco a remo de madeira, proa para a direita
        k.r('#ffffff70', 0, H - 3.5, L + 6, 1); k.r('#ffffff40', -3, H - 2, 5, .5);
        k.r('#00000030', 2, 4, L + 2, H - 6);
        const hull = (c, ins) => {
          k.r(c, 1 + ins, 2 + ins, L - 2 * ins, H - 6 - 2 * ins);
          for (let s = 0; s < H - 6 - 2 * ins; s++) k.r(c, L + 1 - ins, 2 + ins + s, Math.max(0, 8 - ins - Math.abs(s - (H - 7 - 2 * ins) / 2) * .9), 1);
        };
        hull('#3d2614', 0); hull('#8a5a34', .5); hull('#a87044', 1.5);
        k.r('#c48d58', 2, 3, L - 2, 1);
        hull('#8e5e36', 3);                         // interior
        for (let s = 6; s < H - 9; s += 3) k.r('#7a4e2c', 4, s, L - 6, .5);
        for (const bx of [10, L - 10]) { k.r('#c48d58', bx, 3, 4, H - 8); k.r('#8a5a34', bx + 3.5, 3, .5, H - 8); }   // bancos
        k.r('#d9b27a', 13, -2, 1, H + 2); k.r('#d9b27a', 13, -2, 3, 1.5); k.r('#d9b27a', 13, H - 1, 3, 1.5);       // remo
        k.r('#c9c4b0', -4, H / 2 - 1, 5, .5);       // corda
      },
      quiosque(k, W, H) {
        k.r('#00000035', 4, 5, W, H);
        k.r('#4a2e1a', 0, H - 9, W, 9); k.r('#7a4a2a', .5, H - 9, W - 1, 8);
        for (let s = 1; s < W - 1; s += 3) k.r('#6a4024', s, H - 9, .5, 8);
        k.r('#a87044', 0, H - 9, W, 1.5); k.r('#f6f0e0', 3, H - 7, W - 6, 2.5);
        for (let s = 5; s < W - 5; s += 6) { k.r(['#e8473c', '#3fae6a', '#f2c230', '#3b7fd6'][s % 4], s, H - 6.5, 1.5, 2); k.r('#ffffff80', s, H - 6.5, .5, 1); }
        k.r('#2e1c10', 1, H - 3, 2, 3); k.r('#2e1c10', W - 3, H - 3, 2, 3);
        // telhado de palha em camadas com franja irregular
        k.r('#6e5020', -1.5, -2, W + 3, H - 6);
        for (let r = 0; r < H - 9; r += 3) {
          k.r(r % 6 ? '#c8973c' : '#d6a446', -1, -1.5 + r, W + 2, 3);
          for (let s = 0; s < W + 2; s += 1.5) k.r(noise(s, r) > .5 ? '#b0802e' : '#e2b65a', -1 + s, -1.5 + r + noise(r, s) * 2, .5, 1.5);
        }
        k.r('#f0cc78', -1, -1.5, W + 2, 1);
        for (let s = -1; s < W + 1; s += 1.5) k.r(noise(s, 9) > .5 ? '#a8782a' : '#c8973c', s, H - 9, 1, 1 + noise(9, s) * 2.5);
      },
      guardasol(k, W, H, idx) {
        const [a, b] = [['#e8473c', '#f6f0e0'], ['#3b7fd6', '#f6f0e0'], ['#f2c230', '#f6f0e0'], ['#3fae6a', '#f2c230']][idx % 4];
        const towel = ['#3b7fd6', '#e86a8a', '#3fae6a', '#f2c230'][idx % 4];
        k.r('#00000025', 5, 19, 11, 12);
        k.r(towel, 4, 18, 11, 12); for (let s = 20; s < 30; s += 3) k.r('#ffffff70', 4, s, 11, 1); k.r('#ffffff', 4, 18, 11, .5);
        k.r(dk(towel, .7), 14.5, 18, .5, 12);
        k.disc('#00000030', 19.5, 18.5, 13);
        k.wedges(16, 14, 13, [a, b], 8);
        k.disc(dk(a, .8) , 16, 14, 13 - 12);
        for (let dy = -13; dy < 13; dy++) { const w = Math.sqrt(169 - dy * dy); k.r('#00000028', 16 + w - 1.5, 14 + dy, 1.5, 1); }   // borda na sombra
        k.disc('#ffffff40', 11, 9, 3); k.disc('#ffffff60', 10.5, 8.5, 1.5); k.disc('#7a5a3a', 16, 14, 1.5); k.r('#f6f0e0', 15.5, 13.5, .5, .5);
      },
      coqueiro(k) {
        k.disc('#00000030', 12, 15, 9);
        // tronco curvo em anéis
        for (let s = 0; s < 6; s++) { const tx = 6 + s * .4; k.r('#5a3d22', tx, 15 - s * 2, 4.5, 2); k.r('#9a7044', tx + .5, 15 - s * 2, 2, 1.5); k.r('#7a5432', tx + 2.5, 15 - s * 2, 1.5, 1.5); }
        const frond = (dx, dy, len, c, l) => {
          for (let s = 0; s < len; s++) {
            const fx = 8.5 + dx * s * 2.2, fy = 4 + dy * s * 2.2 + (s * s) * .12;   // folha pende na ponta
            k.r(c, fx - 1.5, fy - 1, 3, 2.5); k.r(l, fx - .5, fy - 1, 1.5, .5);
            if (s > 1 && s < len - 1) { k.r(c, fx - dy * 2, fy + dx * 2, 1, 1); k.r(c, fx + dy * 2, fy - dx * 2, 1, 1); }
          }
        };
        for (const [dx, dy, len] of [[-1, .1, 6], [1, .15, 6], [-.6, -.8, 5], [.7, -.7, 5], [-.8, .6, 5], [.8, .6, 5], [0, -1, 4]])
          frond(dx, dy, len, dy < 0 ? '#2f7d3a' : '#3f9a4a', '#6cc46a');
        k.disc('#5a3a1e', 8, 5.5, 1.5); k.disc('#6e4a26', 10, 6, 1.5); k.r('#9a7044', 7.5, 5, .5, .5);
      },
      castelo(k) {
        k.r('#00000028', 3, 12, 14, 4.5);
        k.r('#b99456', 0, 13, 16, 3); k.r('#cfa96a', 1, 12.5, 14, 1);
        k.r('#c9a560', 1, 8, 14, 6); k.r('#e0bd7c', 1, 8, 14, 1);
        for (const t of [1, 11]) {                   // torres com ameias
          k.r('#b99456', t, 2, 4, 11); k.r('#e0bd7c', t, 2, 3, 11); k.r('#f0d498', t, 2, 1, 11);
          k.r('#e0bd7c', t, 1, 1, 1); k.r('#e0bd7c', t + 2, 1, 1, 1); k.r('#7a5a30', t + 1, 5, 1, 1.5);
        }
        k.r('#d0ac6c', 6, 4, 4, 9); k.r('#ecca8a', 6, 4, 2, 9); k.r('#d0ac6c', 6.5, 3, 1, 1); k.r('#d0ac6c', 8.5, 3, 1, 1);
        k.r('#6a4a28', 7, 9.5, 2, 3.5); k.disc('#6a4a28', 8, 9.5, 1);
        k.r('#555', 7.5, -2, .5, 6); k.r('#e8473c', 8, -2, 3.5, 2); k.r('#ff7a6a', 8, -2, 3.5, .5);
        k.r('#f6d6c8', 13, 14, 1.5, 1); k.r('#3b7fd6', -1, 12, 2, 3); k.r('#2a5fa6', -1, 14.5, 2, .5);   // concha e baldinho
      },
      torre(k, W, H) {
        k.r('#00000035', 5, 7, W, H);
        // pernas de madeira com travessas em X
        for (const px of [2, W - 5]) { k.r('#5a3a22', px, H - 12, 3, 12); k.r('#8a5a34', px, H - 12, 1.5, 12); }
        for (let s = 0; s < 8; s++) { k.r('#7a4e2c', 5 + s * (W - 10) / 8, H - 11 + s, 2, 1); k.r('#7a4e2c', W - 7 - s * (W - 10) / 8, H - 11 + s, 2, 1); }
        k.r('#8a5a34', 12, H - 8, 8, 8); for (let s = H - 7; s < H; s += 2) k.r('#c48d58', 12, s, 8, 1);   // escada
        // cabine branca com faixa vermelha e telhado
        k.r('#3d2614', 0, 2, W, H - 12); k.r('#f2efe6', 1, 3, W - 2, H - 14); k.r('#d8d2c4', W - 4, 3, 3, H - 14);
        k.r('#e0473c', 1, H - 16, W - 2, 5); k.r('#ff7060', 1, H - 16, W - 2, .5); k.txt('SOS', W / 2, H - 13.5, '#fff', 5);
        k.r('#4a7fa6', 5, 6, W - 10, 5); k.r('#8fc4e0', 5, 6, W - 10, 1.5); k.r('#3d2614', W / 2 - .5, 6, 1, 5);
        k.r('#a0302a', -1.5, -2, W + 3, 5); for (let s = 0; s < W + 3; s += 4) k.r('#f2efe6', -1.5 + s, -2, 2, 5);
        k.r('#ffffff60', -1.5, -2, W + 3, 1);
        k.r('#555', W - 4, -12, 1, 11); k.r('#e0473c', W - 3, -12, 6, 4); k.r('#ff7060', W - 3, -12, 6, 1);
      },
    },
  };

  // ---------------- Cemitério (noite) ----------------
  // Estilo dos mockups v2: grama azulada com folhas secas, caminho de pedras arredondadas (rejunte escuro, topo
  // aceso pela lua), muro de pedra com musgo, lápides com rachaduras e velas, abóboras acesas e árvores secas.
  const MOSS = ['#4d6a45', '#5f7f4f', '#3e5a3a'];
  T.cemetery = {
    floor(k, c) {
      const { x, y, i, j, n, row, col } = c;
      if (row || col) {                   // pedras arredondadas, cada uma com topo claro e base escura
        k.r('#24232a', x, y, 16, 16);
        for (let r = 0; r < 4; r++) for (let q = -1; q < 4; q++) {
          const sx = x + q * 5 + (r % 2 ? 2.5 : 0) + noise(i * 4 + q, j * 4 + r) * 1.5, sy = y + r * 4 + .5;
          const w = 4 + (noise(q + i, r + j) > .6 ? .5 : 0), v = noise(i + q * 3, j + r * 5);
          const x0 = Math.max(x, sx), x1 = Math.min(x + 16, sx + w);
          if (x1 - x0 < 1) continue;
          const base = v > .66 ? '#6d6f78' : v > .33 ? '#62646d' : '#585a63';
          const cw = x1 - x0, in0 = x0 === sx ? .5 : 0, in1 = x1 === sx + w ? .5 : 0;     // cantos arredondados
          k.r(base, x0, sy + .5, cw, 2);
          k.r('#83858e', x0 + in0, sy, cw - in0 - in1, .5);                    // topo aceso
          k.r('#4a4b53', x0 + in0, sy + 2.5, cw - in0 - in1, .5);              // base na sombra
          if (cw > 2) k.r('#7a7c85', x0 + in0 + .5, sy + .5, 1, .5);
          if (v > .86) k.r(MOSS[(i + r) % 3], x0, sy + 2, 1, 1);             // musgo entre as pedras
          if (v < .08) k.r('#3a3b42', x0 + 1, sy + 1, 1.5, .5);               // trinca
        }
        return;
      }
      // grama: dois tons em manchas grandes, tufos e folhas caídas
      const big = noise(Math.floor(i / 3), Math.floor(j / 3));
      k.r(big > .5 ? (n > .5 ? '#2d4537' : '#2b4234') : (n > .5 ? '#2a3f33' : '#283c31'), x, y, 16, 16);
      if (big < .18 && n < .5) { k.disc('#30302a', x + 8, y + 8, 4.5); k.disc('#363329', x + 7, y + 8, 3); k.r('#2c3e30', x + 5, y + 6, 1, 1); }   // terra exposta
      for (let s = 0; s < 6; s++) {
        const gx = x + Math.floor(noise(i + s, j * 2) * 30) / 2, gy = y + Math.floor(noise(j + s * 2, i) * 26) / 2;
        k.r(s % 2 ? '#3f5e47' : '#466a4f', gx, gy, .5, 2); k.r('#4f7558', gx + .5, gy + .5, .5, 1.5); k.r('#22362a', gx, gy + 2, 1, .5);
      }
      for (let s = 0; s < 2; s++) if (noise(i * 3 + s, j * 5) > .55) {
        const fx = x + 1 + Math.floor(noise(j + s * 7, i * 3) * 13), fy = y + 1 + Math.floor(noise(i * 7, j + s * 3) * 13);
        k.r(['#9a5428', '#b8702e', '#7a4a2a', '#c49a3a'][(i + j + s) % 4], fx, fy, 1.5, 1); k.r('#5a3a22', fx + .5, fy + 1, .5, .5);
      }
      if (n > .965) { k.r('#9b6fd6', x + 5, y + 6, 1, 1); k.r('#c9a8f0', x + 5.5, y + 6, .5, .5); k.r('#e0d070', x + 10, y + 9, 1, 1); }
      else if (n > .9) k.r('#c8d0e010', x, y + 4, 16, 8);                   // névoa rasteira
    },
    wall(k, { x, y, i, j, n }) {
      // muro de blocos de pedra: rejunte escuro, cada bloco com topo claro, base escura e musgo no alto
      k.r('#25242c', x, y, 16, 16);
      const off = (i + j) % 2 ? 4 : 0;
      for (let b = 0; b < 3; b++) for (let s = -off - (b % 2 ? 4 : 0); s < 16; s += 8) {
        const x0 = Math.max(x, x + s + .5), x1 = Math.min(x + 16, x + s + 7.5), y0 = y + 1 + b * 4.5;
        if (x1 - x0 < 1) continue;
        const v = noise(i * 3 + s, j * 5 + b);
        k.r(v > .6 ? '#6a6b78' : v > .3 ? '#62636f' : '#5a5b66', x0, y0, x1 - x0, 4);
        k.r('#83848f', x0, y0, x1 - x0, .5); k.r('#4b4c56', x0, y0 + 3.5, x1 - x0, .5);
        if (v < .12) { k.r('#3e3f48', x0 + 2, y0 + 1, .5, 2); k.r('#3e3f48', x0 + 2.5, y0 + 2.5, 1, .5); }   // rachadura
      }
      k.r('#8d8e99', x, y, 16, 1); k.r('#a3a4ae', x, y, 16, .5);                // capa do muro
      k.r('#1d1c23', x, y + 14.5, 16, 1.5);
      if (n > .45) { const mx = x + Math.floor(n * 10); k.r(MOSS[0], mx, y, 5, 1); k.r(MOSS[1], mx + 1, y, 2, .5); k.r(MOSS[2], mx + 1, y + 1, 1, 2); }
      if (n < .15) { k.r(MOSS[2], x + 2, y + 10, 1, 4); k.r(MOSS[0], x + 1.5, y + 13, 2, 1); }
    },
    props: {
      lapide(k, W, H, idx, n) {
        k.r('#00000050', 4, 12, 12, 3.5);
        k.r('#2e2d36', 2.5, 14, 11, 2); k.r('#4f4e58', 3, 14, 10, 1);              // base
        if (idx % 3 === 1) {                                                          // cruz de pedra
          k.r('#3a3944', 5.5, -.5, 5, 15); k.r('#3a3944', 2.5, 2.5, 11, 5);
          k.r('#8d8b96', 6, 0, 4, 14); k.r('#8d8b96', 3, 3, 10, 4);
          k.r('#b2b0bb', 6, 0, 1.5, 14); k.r('#b2b0bb', 3, 3, 10, 1); k.r('#6a6873', 9, 7, 1, 7); k.r('#6a6873', 3, 6.5, 10, .5);
        } else {                                                                      // lápide de topo redondo
          k.r('#3a3944', 2.5, 3, 11, 12); k.disc('#3a3944', 8, 4, 5.5);
          k.r('#8d8b96', 3, 3.5, 10, 11); k.disc('#8d8b96', 8, 4, 5);
          k.r('#a9a7b2', 3.5, 3.5, 2, 10); k.disc('#a9a7b2', 6.5, 3, 2.5); k.disc('#8d8b96', 8.5, 4, 3);
          k.r('#6f6d78', 11.5, 4, 1.5, 10.5); k.r('#6f6d78', 3, 13.5, 10, 1);
          k.r('#5a5862', 5.5, 6.5, 5, .5); k.r('#5a5862', 6, 8.5, 4, .5); k.r('#5a5862', 5.5, 10.5, 5, .5);   // inscrição
          if (n > .5) { k.r('#4a4954', 10, 4, .5, 2.5); k.r('#4a4954', 10.5, 6.5, .5, 2); }                    // rachadura
          k.r(MOSS[idx % 3], 3, 12, 3, 2); k.r(MOSS[(idx + 1) % 3], 3.5, 11.5, 1.5, .5);
        }
        if (idx % 2) {                    // flores e velas acesas (a luz vem de GLOW.lapide)
          k.r('#c9475a', 2, 15, 1.5, 1); k.r('#e86a8a', 2.5, 14.5, .5, .5); k.r('#3f6a3a', 3, 15.5, 1, .5);
          for (const [cx, h] of [[12, 4], [14, 3]]) {
            k.r('#00000040', cx, 15.5, 1.5, .5); k.r('#e8e2c8', cx, 15.5 - h, 1.5, h); k.r('#fff8e0', cx, 15.5 - h, .5, h);
            k.r('#ffd36b', cx + .25, 14 - h, 1, 1.5); k.r('#fff4c0', cx + .5, 14.5 - h, .5, .5);
          }
        }
      },
      tumulo(k, W) {
        k.r('#00000050', 3, 5, W, 12);
        k.r('#2e2d36', .5, 1.5, W - 1, 14);
        k.r('#7d7b86', 1, 2, W - 2, 10); k.r('#9a98a3', 1, 2, W - 2, 1); k.r('#9a98a3', 1, 2, 1, 10);   // tampa
        k.r('#6a6873', W - 3, 3, 2, 9);
        k.r('#5f5d68', W / 2 - 1, 3.5, 2.5, 7); k.r('#5f5d68', W / 2 - 4, 5.5, 8.5, 2); k.r('#b2b0bb', W / 2 - 1, 3.5, .5, 7);   // cruz em relevo
        k.r('#55535e', 1, 12, W - 2, 3.5); k.r('#46444f', 1, 14.5, W - 2, 1);                             // lateral
        for (let s = 4; s < W - 3; s += 7) k.r('#4a4853', s, 12.5, .5, 2.5);
        k.r(MOSS[0], W - 8, 11.5, 5, 1); k.r(MOSS[2], W - 7, 12.5, 2, 1.5); k.r(MOSS[1], 2, 11, 2, .5);
        for (const [cx, h] of [[3.5, 4], [6, 3]]) {                                                       // velas
          k.r('#e8e2c8', cx, 6 - h, 1.5, h); k.r('#fff8e0', cx, 6 - h, .5, h);
          k.r('#ffd36b', cx + .25, 4.5 - h, 1, 1.5); k.r('#fff4c0', cx + .5, 5 - h, .5, .5);
          k.r('#d8d0b0', cx - .5, 6, 2.5, .5);
        }
      },
      capela(k, W, H) {
        k.r('#00000050', 5, 6, W, H);
        k.r('#1d1a24', 0, 0, W, H - 14);
        for (let s = 0; s < H - 16; s += 3) {                                         // telhado de ardósia em fileiras
          k.r(s % 6 ? '#3e3a4c' : '#45415a', 1.5, 1.5 + s, W / 2 - 2, 3); k.r(s % 6 ? '#35324a' : '#3a3650', W / 2, 1.5 + s, W / 2 - 1.5, 3);
          k.r('#29263a', 1.5, 4 + s, W - 3, .5);
          for (let q = (s % 6 ? 3 : 6); q < W - 2; q += 6) k.r('#2c293c', q, 1.5 + s, .5, 2.5);
        }
        k.r('#5a5668', W / 2 - .5, 1, 1, H - 16);                                      // cumeeira
        k.r('#55545e', W / 2 - 8, -2, 16, 16); k.r('#6d6c78', W / 2 - 7, -1.5, 14, 1.5); k.r('#3a3944', W / 2 + 6, -1, 2, 15);   // torre
        k.r('#141219', W / 2 - 3, 2, 6, 7); k.disc('#141219', W / 2, 2, 3); k.r('#c9a24a', W / 2 - .5, 3, 1, 4);              // sino
        k.r('#c9c4b0', W / 2 - 1, -14, 2, 12); k.r('#c9c4b0', W / 2 - 4, -11, 8, 2); k.r('#f0ecdc', W / 2 - 1, -14, .5, 12);
        // fachada de pedra
        k.r('#55545e', 0, H - 14, W, 14);
        for (let r = 0; r < 3; r++) for (let q = (r % 2 ? -4 : 0); q < W; q += 8) {
          k.r('#62616c', Math.max(0, q) + .5, H - 13.5 + r * 4.5, Math.min(7, W - Math.max(0, q) - .5), 4);
          k.r('#76757f', Math.max(0, q) + .5, H - 13.5 + r * 4.5, Math.min(7, W - Math.max(0, q) - .5), .5);
        }
        k.r('#8a8994', 0, H - 14, W, 1);
        // portal em arco com porta de madeira e ferragens
        k.r('#1d1a24', W / 2 - 8, H - 12, 16, 12); k.disc('#1d1a24', W / 2, H - 12, 8);
        k.r('#5a3a26', W / 2 - 6.5, H - 11, 13, 11); k.disc('#5a3a26', W / 2, H - 11, 6.5);
        for (let s = -5; s < 6; s += 2.5) k.r('#4a2e1e', W / 2 + s, H - 15, .5, 15);
        k.r('#2a2830', W / 2 - 6.5, H - 8, 13, 1); k.r('#2a2830', W / 2 - 6.5, H - 4, 13, 1); k.r('#2a2830', W / 2 - .5, H - 15, 1, 15);
        k.r('#c9a24a', W / 2 - 2.5, H - 6.5, 1, 1); k.r('#c9a24a', W / 2 + 1.5, H - 6.5, 1, 1);
        for (const wx of [14, W - 22]) {                                               // vitrais acesos
          k.r('#ffd36b18', wx - 3, H - 15, 14, 15);
          k.r('#1d1a24', wx - 1, H - 12, 10, 10); k.disc('#1d1a24', wx + 4, H - 12, 5);
          k.r('#8e5bc2', wx, H - 11, 8, 8); k.disc('#8e5bc2', wx + 4, H - 11, 4);
          k.r('#c25b7a', wx + 4, H - 11, 4, 4); k.r('#3b7fd6', wx, H - 7, 4, 4); k.r('#e8b628', wx + 4, H - 7, 4, 4); k.disc('#5fae6a', wx + 4, H - 13, 1.5);
          k.r('#2a2830', wx + 3.5, H - 15, 1, 12); k.r('#2a2830', wx, H - 7.5, 8, 1);
        }
        k.r('#6a6873', W / 2 - 12, H - 1, 24, 2); k.r('#8a8994', W / 2 - 12, H - 1, 24, .5);
        k.r(MOSS[0], 2, H - 14, 5, 1); k.r(MOSS[1], W - 9, H - 14, 6, 1); k.r(MOSS[2], 1, H - 3, 1, 3);
      },
      cripta(k, W, H) {
        k.r('#00000050', 5, 6, W, H);
        k.r('#2e2b38', 0, 0, W, H - 12);
        k.r('#45414f', 1.5, 1.5, W - 3, H - 15); k.r('#55515f', 1.5, 1.5, W - 3, 1.5);
        for (let s = 8; s < W - 4; s += 10) { k.r('#3a3644', s, 4, 2, H - 20); k.r('#5f5b69', s, 4, .5, H - 20); }
        k.r('#5c5a64', 0, H - 12, W, 12); k.r('#787682', 0, H - 12, W, 1);
        for (let s = 6; s < W; s += 16) { k.r('#8d8b96', s, H - 11, 4, 11); k.r('#a9a7b2', s, H - 11, 1, 11); k.r('#6a6873', s + 3, H - 11, 1, 11); }
        k.r('#141219', W / 2 - 7, H - 10, 14, 10); k.r('#2a2632', W / 2 - 6, H - 9, 5, 9); k.r('#2a2632', W / 2 + 1, H - 9, 5, 9);
        for (let s = W / 2 - 6; s < W / 2 + 6; s += 2) k.r('#3a3644', s, H - 9, .5, 9);                // grade
        k.r('#2e2b38', W / 2 - 15, 3.5, 30, 10); k.r('#b8b6c2', W / 2 - 14, 4, 28, 9); k.r('#d2d0da', W / 2 - 14, 4, 28, 1);
        k.txt('R.I.P.', W / 2, 8.5, '#2e2b38', 7);
        k.r(MOSS[0], 3, H - 12, 6, 1); k.r(MOSS[2], W - 10, H - 12, 7, 1.5); k.r(MOSS[1], 2, 2, 4, 1);
      },
      anjo(k, W, H) {
        k.r('#00000050', 6, 8, W - 4, H - 6);
        k.r('#2e2d36', 2.5, 11.5, W - 5, H - 11.5);
        k.r('#7d7b86', 3, 12, W - 6, H - 18); k.r('#9a98a3', 3, 12, W - 6, 1); k.r('#5f5d68', 3, H - 6, W - 6, 6); k.r('#4a4853', 3, H - 1, W - 6, 1);
        for (const wx of [3, W - 12]) {                                                // asas com penas
          k.r('#5a5864', wx, 1.5, 9, 13); k.r('#a3a1ae', wx + .5, 2, 8, 12);
          for (let s = 4; s < 14; s += 2.5) k.r('#83818e', wx + .5, s, 8, .5);
          k.r('#c9c7d2', wx + .5, 2, 8, 1.5);
        }
        k.r('#5a5864', W / 2 - 4.5, .5, 9, 18); k.r('#b8b6c2', W / 2 - 4, 1, 8, 17); k.r('#d2d0da', W / 2 - 4, 1, 3, 17);
        k.r('#9a98a3', W / 2 + 2, 4, 1.5, 14); k.r('#a3a1ae', W / 2 - 1, 6, 2, 3);     // mãos juntas
        k.disc('#5a5864', W / 2, -1, 3.5); k.disc('#c9c7d2', W / 2, -1, 3); k.disc('#e0dee6', W / 2 - 1, -2, 1.5);
        k.r('#e8d77a', W / 2 - 4, -6, 8, 1); k.r('#fff0a8', W / 2 - 3, -6, 3, .5);
        k.r(MOSS[0], 4, H - 7, 4, 1); k.r(MOSS[2], 4.5, H - 6, 1, 4); k.r(MOSS[1], W - 7, 12, 3, 1); k.r(MOSS[2], W / 2 + 2, 14, 1, 3);
      },
      arvore(k) {
        k.disc('#00000045', 9, 15, 6.5);
        const tronco = (c, l) => {
          k.r(c, 6, 4, 4, 12); k.r(c, 5, 14, 6, 2);
          k.r(c, 2, 2, 5, 2); k.r(c, 1, -2, 2, 5); k.r(c, 9, 1, 5, 2); k.r(c, 13, -4, 2, 6); k.r(c, 14, -6, 1.5, 3);
          k.r(c, 7, -6, 2, 11); k.r(c, 5, -8, 2, 3); k.r(c, 9, -9, 1.5, 4); k.r(c, 0, -4, 1.5, 3); k.r(c, 3, -1, 1, 3);
          if (l) { k.r(l, 6, 4, 1.5, 12); k.r(l, 7, -6, .5, 10); k.r(l, 2, 2, 4, .5); k.r(l, 9, 1, 4, .5); }
        };
        k.r('#141218', 4.5, 3, 7, 14);                                                // contorno
        tronco('#3a2d28'); tronco('#4a3a33', '#665248');
        k.r('#2a201c', 8.5, 6, 1, 3); k.r('#2a201c', 7, 10, 1, 2);                     // casca
        k.r('#3a5a36', 5, 15, 2, 1); k.r('#3a5a36', 10, 15, 1.5, 1);
        k.r('#15151d', 12, -5, 4, 2); k.r('#15151d', 13, -6, 2, 1); k.r('#15151d', 15.5, -4.5, 1, .5); k.r('#e8c63a', 15, -5, .5, .5);   // corvo
      },
      abobora(k) {
        k.disc('#00000045', 9, 14, 6.5);
        k.disc('#5a2a10', 8, 9.5, 7); k.disc('#a0521c', 8, 10, 6.5); k.disc('#e07b28', 8, 9, 6); k.disc('#f29a3a', 6, 7, 2.5);
        for (const s of [4.5, 8, 11.5]) k.r('#b85f1e', s, 3.5, .5, 11);                 // gomos
        k.r('#3f5a22', 7, .5, 2, 3); k.r('#5f7a2e', 7.5, .5, 1, 2); k.r('#5f7a2e', 9, 1, 2, .5);   // talo
        k.r('#5a2008', 4, 7.5, 3, 2.5); k.r('#5a2008', 9.5, 7.5, 3, 2.5); k.r('#5a2008', 4.5, 11, 7, 2);   // rosto entalhado
        k.r('#ffd36b', 4.5, 8.5, 2, 1.5); k.r('#ffd36b', 10, 8.5, 2, 1.5); k.r('#ffd36b', 5, 11.5, 6, 1);
        k.r('#fff4c0', 5, 9, 1, .5); k.r('#fff4c0', 10.5, 9, 1, .5); k.r('#e07b28', 6.5, 11, 1, 1); k.r('#e07b28', 9, 12, 1, .5);
      },
    },
  };

  // ---------------- Porto ----------------
  // Mockup v2: pátio de concreto em placas com juntas e ferrugem, faixas amarelas pintadas,
  // avenida de asfalto, mureta com listras de perigo, contêineres de chapa ondulada, guindaste, caixotes e tambores.
  T.port = {
    floor(k, c) {
      const { x, y, i, j, n, row } = c;
      if (row) {
        k.r(n > .5 ? '#45474e' : '#414349', x, y, 16, 16);
        for (let s = 0; s < 8; s++) k.r(s % 2 ? '#55575e' : '#35373d', x + Math.floor(noise(i + s, j * 3) * 30) / 2, y + Math.floor(noise(j + s * 2, i) * 30) / 2, .5, .5);
        if (j === row[0]) { k.r('#d8dadc', x, y + .5, 16, 1); k.r('#26272c', x, y + 3, 16, 1); }   // marca de pneu
        if (j === row[1]) { k.r('#d8dadc', x, y + 14.5, 16, 1); k.r('#26272c', x, y + 12, 16, 1); }
        if (j === row[0] && i % 2 === 0) { k.r('#e2ba44', x + 2, y + 15, 12, 1.5); k.r('#c89a28', x + 2, y + 16, 12, .5); }
        if (n > .8) { let cx = x + 3 + Math.floor(noise(i, j + 5) * 8), cy = y + 1; for (let s = 0; s < 10; s++) { k.r('#26272c', cx, cy, .5, 1.5); cx += noise(i + s, j) > .5 ? .5 : -.5; cy += 1.4; } }
        return;
      }
      // placas de concreto 16x16 com juntas, poros e bordas gastas
      const v = noise(Math.floor(i / 2), Math.floor(j / 2) + 50);
      k.r(v > .6 ? '#9a9c9e' : v > .3 ? '#949698' : '#8e9092', x, y, 16, 16);
      k.r('#a8aaac', x, y, 16, .5); k.r('#a8aaac', x, y, .5, 16); k.r('#6e7074', x, y + 15.5, 16, .5); k.r('#76787c', x + 15.5, y, .5, 16);
      for (let s = 0; s < 6; s++) k.r(s % 2 ? '#a4a6a8' : '#7e8084', x + Math.floor(noise(i + s, j * 2) * 30) / 2, y + Math.floor(noise(j + s * 3, i) * 30) / 2, .5, .5);
      if (n < .02) { k.r('#9a6a3a80', x + 3, y + 2, 2, 9); k.r('#8a5a2a80', x + 3.5, y + 9, 1, 4); }                    // escorrido de ferrugem
      else if (n > .9 && n < .925) { for (let s = 0; s < 16; s += 4) { k.r('#d8b232', x + s, y + 6, 2, 4); } }                       // faixa de carga pintada
      if ((i * 7 + j * 3) % 23 === 0) { k.r('#5a5c60', x + 6, y + 6, 4, 4); k.r('#6e7074', x + 6.5, y + 6.5, 3, 3); k.r('#4a4c50', x + 7.5, y + 7.5, 1, 1); }   // olhal de amarração
    },
    wall(k, { x, y, i, j }) {
      // mureta de concreto com listras de perigo e base escura
      k.r('#00000038', x, y + 12, 16, 4);
      k.r('#5a5650', x, y, 16, 14); k.r('#a8a49a', x, y + .5, 16, 9.5); k.r('#c8c4ba', x, y + .5, 16, 1);
      for (let s = -4; s < 16; s += 4) for (let t = 0; t < 4; t++) k.r(((s + 400) / 4) % 2 ? '#1e1e22' : '#e2b628', x + Math.max(0, s + t), y + 2 + t, Math.min(2, 16 - Math.max(0, s + t)), 1);
      k.r('#f0d050', x, y + 2, 16, .5);
      k.r('#7e7a72', x, y + 10, 16, 4); k.r('#96928a', x, y + 10, 16, .5);
      if ((i + j) % 4 === 0) { k.r('#6e6a62', x + 15.5, y, .5, 14); }
      if ((i * 3 + j) % 7 === 0) { k.r('#9a6a3a80', x + 6, y + 7, 1, 6); }
    },
    props: {
      conteiner(k, W, H, idx) {
        const c = ['#c4422f', '#2f6fb0', '#3f8a4c', '#e08a2c', '#7a4aa0', '#2a8f94'][idx % 6];
        const wide = W >= H, TH = H - 7;
        k.r('#00000040', 4, 5, W, H);
        k.r(dk(c, .45), 0, 0, W, H);
        k.r(c, 1, 1, W - 2, TH - 1); k.r(dk(c, 1.3), 1, 1, W - 2, .5); k.r(dk(c, 1.15), 1, 1.5, W - 2, 1);
        // teto ondulado: nervuras com lado aceso e lado na sombra
        if (wide) for (let s = 3; s < W - 3; s += 3) { k.r(dk(c, .78), s, 2.5, 1, TH - 3.5); k.r(dk(c, 1.12), s - .5, 2.5, .5, TH - 3.5); }
        else for (let s = 4; s < TH - 2; s += 3) { k.r(dk(c, .78), 2, s, W - 4, 1); k.r(dk(c, 1.12), 2, s - .5, W - 4, .5); }
        if (noise(idx, W) > .4) { k.r('#8a5a3060', wide ? W * .3 : 3, 3, 3, TH - 5); k.r('#7a4a2860', wide ? W * .7 : W - 6, 4, 2, TH / 2); }   // ferrugem
        for (const [cx, cy] of [[1, 1], [W - 3.5, 1], [1, TH - 2.5], [W - 3.5, TH - 2.5]]) { k.r('#2a2a2e', cx, cy, 2.5, 2.5); k.r('#5a5a60', cx + .5, cy + .5, 1, 1); }
        // frente: portas com barras de trava
        k.r(dk(c, .72), 1, TH, W - 2, 6); k.r(dk(c, .9), 1, TH, W - 2, .5); k.r(dk(c, .55), 1, H - 1.5, W - 2, .5);
        for (let s = 3; s < W - 2; s += 3) k.r(dk(c, .62), s, TH + .5, .5, 5);
        for (let s = 5; s < W - 3; s += wide ? 10 : 6) { k.r('#c8c8cc', s, TH + .5, .5, 5); k.r('#e8e8ec', s, TH + .5, .5, 1); k.r('#5a5a60', s - .5, TH + 2.5, 1.5, 1); }
        if (wide && W >= 64) { k.r('#f2f2f2', W / 2 - 12, TH / 2 - 2.5, 24, 6); k.r('#c8c8c8', W / 2 - 12, TH / 2 + 3, 24, .5); k.txt('PIXEL', W / 2, TH / 2 + .5, dk(c, .6), 5); }
      },
      guindaste(k, W, H) {
        k.r('#00000040', 6, 7, W, H);
        // pórtico amarelo com faixas de perigo nas pernas
        const beam = (x0, y0, w, h) => { k.r('#7a5a10', x0, y0, w, h); k.r('#e8b628', x0 + .5, y0 + .5, w - 1, h - 1.5); k.r('#ffe070', x0 + .5, y0 + .5, w - 1, .5); };
        beam(5, 4, W - 10, 5); beam(5, H - 15, W - 10, 5);
        for (let s = 0; s < W - 16; s += 1.5) { k.r('#b8891a', 8 + s, 9 + s * (H - 24) / (W - 16), 1.5, 1.5); k.r('#b8891a', 8 + s, H - 16 - s * (H - 24) / (W - 16), 1.5, 1.5); }
        for (const [lx, ly] of [[1, 1], [W - 12, 1], [1, H - 17], [W - 12, H - 17]]) {
          k.r('#2a2a2a', lx, ly, 11, 11); k.r('#e8b628', lx + 1, ly + 1, 9, 9); k.r('#ffe070', lx + 1, ly + 1, 9, .5);
          for (let t = 0; t < 9; t++) for (let s = 0; s < 9; s += 4) k.r('#1e1e22', lx + 1 + Math.min(8.5, (s + t) % 9), ly + 1 + t, 1, 1);
          k.r('#5a5a60', lx + 4, ly + 4, 3, 3); k.r('#8a8a90', lx + 4, ly + 4, 3, .5);
        }
        // cabine, cabos e spreader
        k.r('#2a2a2a', W / 2 - 8, 12, 16, 15); k.r('#e8b628', W / 2 - 7, 13, 14, 10); k.r('#ffe070', W / 2 - 7, 13, 14, .5);
        k.r('#1c2430', W / 2 - 5.5, 15, 11, 5); k.r('#9fd3ff', W / 2 - 5, 15.5, 10, 4); k.r('#e0f4ff', W / 2 - 5, 15.5, 3, 1);
        k.r('#c9a020', W / 2 - 7, 23, 14, 3);
        for (const cx of [W / 2 - 3, W / 2 + 2.5]) k.r('#1e1e22', cx, 26, .5, 9);
        k.r('#2a2a2a', W / 2 - 9, 34, 18, 4); k.r('#e8742a', W / 2 - 8.5, 34.5, 17, 2.5); k.r('#ffa050', W / 2 - 8.5, 34.5, 17, .5);
        beam(1, H - 7, W - 2, 6);
        for (let s = 2; s < W - 2; s += 6) k.r('#1e1e22', s, H - 3, 3, 1.5);
      },
      caixas(k, W) {
        for (let b = 0; b < W; b += 16) {
          k.r('#00000038', b + 3, 4, 15, 13);
          k.r('#4a3018', b, 1, 16, 15); k.r('#b07a3e', b + 1, 1.5, 14, 10.5); k.r('#d09a5a', b + 1, 1.5, 14, .5);
          for (let s = 4; s < 12; s += 3.5) k.r('#946430', b + 1, 1.5 + s, 14, .5);                     // tábuas
          k.r('#8a5a2e', b + 1, 1.5, 2, 10.5); k.r('#8a5a2e', b + 13, 1.5, 2, 10.5); k.r('#c48a4a', b + 1, 1.5, .5, 10.5);
          for (let t = 0; t < 10; t++) k.r('#8a5a2e', b + 3 + t, 2 + t, 1.5, 1);                        // travessa diagonal
          k.r('#6a4422', b + 1, 12, 14, 3.5); k.r('#8a5a2e', b + 1, 12, 14, .5);
          k.r('#2a1a10', b + 5, 13, 6, 1.5); k.txt('PP', b + 8, 7, '#5a3a1a', 4);
        }
      },
      tambores(k, W, H, idx) {
        for (let b = 0; b < W; b += 16) {
          const c = (idx + b / 16) % 2 ? '#a8342a' : '#2f5f9a';
          k.disc('#00000038', b + 9.5, 11, 7); k.disc(dk(c, .5), b + 8, 8.5, 7.5); k.disc(c, b + 8, 8.5, 7); k.disc(dk(c, 1.2), b + 7, 7.5, 4.5);
          k.disc(dk(c, .7), b + 8, 8.5, 5); k.disc(c, b + 8, 8.5, 4.5); k.disc(dk(c, 1.15), b + 7.5, 8, 2.5);   // aro e tampa
          k.disc('#c9c9cd', b + 10.5, 6, 1); k.r('#5a5a60', b + 10, 6, 1, .5); k.disc('#5a5a60', b + 5.5, 11, .7);
          k.r('#ffffff40', b + 3, 5, 2.5, .5);
        }
      },
    },
  };

  // ---------------- Parque de diversões ----------------
  // Mockup v2: praça de pedras portuguesas com confete e pipoca no chão, caminho de tijolos com guia, cerca viva
  // com flores, carrossel com lâmpadas, roda-gigante, tenda de circo, barracas com toldo de babado e xícaras.
  const FUN = ['#e8473c', '#3b7fd6', '#f2c230', '#3fae6a', '#c35bd6'];
  T.park = {
    floor(k, c) {
      const { x, y, i, j, n, row, col } = c;
      if (row || col) {
        // tijolos em espinha de peixe com guia clara nas bordas
        k.r('#8a4030', x, y, 16, 16);
        for (let r = 0; r < 16; r += 2) for (let q = 0; q < 16; q += 4) {
          const v = noise(i * 4 + q, j * 8 + r), o = (r / 2 + Math.floor(q / 4)) % 2;
          k.r(v > .6 ? '#c8704e' : v > .25 ? '#bf654a' : '#b05a42', x + q + (o ? 0 : .5), y + r, o ? 3.5 : 3, 1.5);
          k.r('#d8805e', x + q + (o ? 0 : .5), y + r, o ? 3.5 : 3, .5);
        }
        if (row && !col) { if (j === row[0]) { k.r('#e8dcc0', x, y, 16, 1.5); k.r('#a89c80', x, y + 1.5, 16, .5); } if (j === row[1]) { k.r('#a89c80', x, y + 14, 16, .5); k.r('#e8dcc0', x, y + 14.5, 16, 1.5); } }
        if (col && !row) { if (i === col[0]) { k.r('#e8dcc0', x, y, 1.5, 16); k.r('#a89c80', x + 1.5, y, .5, 16); } if (i === col[1]) { k.r('#a89c80', x + 14, y, .5, 16); k.r('#e8dcc0', x + 14.5, y, 1.5, 16); } }
        return;
      }
      // pedras claras irregulares (calçada portuguesa) com juntas escuras
      k.r('#c8b690', x, y, 16, 16);
      for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) {
        const v = noise(i * 4 + q, j * 4 + r + 9), sx = x + q * 4 + (r % 2) * 1, sy = y + r * 4;
        const w = Math.min(3.5, x + 16 - sx);
        if (w < .5) continue;
        k.r(v > .6 ? '#e8d8b4' : v > .3 ? '#e2cfa8' : '#dcc79f', sx, sy + .5, w, 3); k.r('#f2e4c4', sx, sy + .5, w, .5);
      }
      for (let s = 0; s < 4; s++) if (noise(i + s, j) > .5) k.r(FUN[(i + j + s) % 5], x + Math.floor(noise(i, j + s) * 29) / 2, y + Math.floor(noise(j, i + s) * 29) / 2, 1, .5);   // confete
      if (n > .95) { k.r('#fff6d0', x + 5, y + 7, 1.5, 1.5); k.r('#fff6d0', x + 9, y + 10, 1.5, 1); k.r('#e8c070', x + 5.5, y + 8, .5, .5); }   // pipoca
      else if (n < .02) { k.r('#c8c0b0', x + 6, y + 6, 4, 3); k.r('#e8473c', x + 6, y + 6, 4, .5); }                         // copinho
    },
    wall(k, { x, y, i, j, n }) {
      // cerca viva: base escura, folhagem em tufos com luz no alto e flores
      k.r('#1e4422', x, y, 16, 16);
      k.r('#2a5c30', x, y + 1, 16, 12);
      for (let t = 0; t < 6; t++) {
        const tx = x + 1.5 + (t % 3) * 5.5 + noise(i + t, j) * 1.5, ty = y + 3 + Math.floor(t / 3) * 5;
        k.disc('#2e6a34', tx, ty + 1, 3); k.disc('#3f8a46', tx, ty, 2.5); k.disc('#55a35a', tx - .5, ty - 1, 1.5); k.r('#7ac070', tx - 1, ty - 2, 1, .5);
      }
      k.r('#173a1c', x, y + 12.5, 16, 3.5); k.r('#2a5c30', x, y + 12.5, 16, .5);
      if (n > .5) { k.r('#f2c230', x + 3, y + 3, 1, 1); k.r('#e86a8a', x + 11, y + 7, 1, 1); k.r('#f6f0e0', x + 7, y + 10, 1, 1); }
    },
    props: {
      carrossel(k, W, H) {
        const cx = W / 2, cy = H / 2;
        k.disc('#00000040', cx + 3, cy + 4, W / 2 - 1);
        k.disc('#6a3a14', cx, cy, W / 2 - .5); k.disc('#c9962a', cx, cy, W / 2 - 1.5);
        k.wedges(cx, cy, W / 2 - 4, ['#e8473c', '#f6f0e0'], 12);
        for (let a = 0; a < 12; a++) {                                    // dobras da lona (lado na sombra)
          const t = a / 12 * 2 * Math.PI;
          for (let s = 6; s < W / 2 - 4; s += 1) k.r('#00000022', Math.round(cx + Math.cos(t) * s), Math.round(cy + Math.sin(t) * s), 1, 1);
        }
        for (let a = 0; a < 24; a++) {                                    // babado e lâmpadas na borda
          const t = a / 24 * 2 * Math.PI, bx = cx + Math.cos(t) * (W / 2 - 2.5), by = cy + Math.sin(t) * (H / 2 - 2.5);
          k.disc(a % 2 ? '#e8473c' : '#f6f0e0', Math.round(bx), Math.round(by), 1.5);
          k.r(a % 2 ? '#fff6a8' : '#ffd36b', Math.round(cx + Math.cos(t) * (W / 2 - .5)) - .5, Math.round(cy + Math.sin(t) * (H / 2 - .5)) - .5, 1, 1);
        }
        k.disc('#8a5a14', cx, cy, 7); k.disc('#f2c230', cx, cy, 5.5); k.disc('#fff6a8', cx - 1.5, cy - 1.5, 1.5);
        k.r('#444', cx, cy - 15, 1, 12); k.r('#3b7fd6', cx + 1, cy - 15, 7, 4); k.r('#6aa0f0', cx + 1, cy - 15, 7, 1); k.disc('#f2c230', cx + .5, cy - 15.5, 1);
      },
      roda(k, W, H) {
        const cx = W / 2, cy = 6, R = 26;
        k.r('#00000040', 4, H - 10, W, 12);
        k.r('#3a3d45', 0, H - 14, W, 14); k.r('#5b5f6a', .5, H - 13.5, W - 1, 12); k.r('#787d89', .5, H - 13.5, W - 1, 1.5); k.r('#43464f', 0, H - 2, W, 2);
        for (let s = 0; s < 20; s++) { k.r('#5a5e68', cx - 22 + s, cy + 2 + s * 1.6, 3, 2); k.r('#a8adb8', cx - 22 + s, cy + 2 + s * 1.6, 1, 2); k.r('#5a5e68', cx + 20 - s, cy + 2 + s * 1.6, 3, 2); k.r('#a8adb8', cx + 20 - s, cy + 2 + s * 1.6, 1, 2); }
        for (let a = 0; a < 16; a++) {
          const t = a / 16 * 2 * Math.PI;
          for (let s = 4; s < R; s += 1.5) k.r(a % 2 ? '#a8adb8' : '#d8dce4', Math.round((cx + Math.cos(t) * s) * 2) / 2, Math.round((cy + Math.sin(t) * s) * 2) / 2, .5, .5);
        }
        for (let a = 0; a < 96; a++) {
          const t = a / 96 * 2 * Math.PI;
          k.r('#8a8f9a', Math.round(cx + Math.cos(t) * (R + 1)), Math.round(cy + Math.sin(t) * (R + 1)), 1.5, 1.5);
          k.r('#e8ebf0', Math.round(cx + Math.cos(t) * R), Math.round(cy + Math.sin(t) * R), 1.5, 1.5);
          if (a % 6 === 0) k.r('#fff6a8', Math.round(cx + Math.cos(t) * R), Math.round(cy + Math.sin(t) * R), 1, 1);
        }
        for (let a = 0; a < 8; a++) {
          const t = a / 8 * 2 * Math.PI + .2, gx = Math.round(cx + Math.cos(t) * R), gy = Math.round(cy + Math.sin(t) * R);
          k.r('#555', gx - .25, gy - 1, .5, 2);
          k.r('#1e1e22', gx - 4, gy, 8, 7); k.r(FUN[a % 5], gx - 3.5, gy + .5, 7, 6); k.r(dk(FUN[a % 5], 1.3), gx - 3.5, gy + .5, 7, 1.5); k.r(dk(FUN[a % 5], .7), gx - 3.5, gy + 5, 7, 1.5);
          k.r('#9fd3ff', gx - 2.5, gy + 2, 5, 1.5);
        }
        k.disc('#3a3a3a', cx, cy, 4.5); k.disc('#8a8f9a', cx, cy, 3.5); k.disc('#f2c230', cx, cy, 2); k.r('#fff6a8', cx - 1, cy - 1, .5, .5);
        k.r('#8a5a14', W / 2 - 20.5, H - 11.5, 41, 8); k.r('#f2c230', W / 2 - 20, H - 11, 40, 7); k.r('#fff0a0', W / 2 - 20, H - 11, 40, .5);
        k.txt('RODA-GIGANTE', W / 2, H - 7.5, '#5b2a14', 5);
      },
      tenda(k, W, H) {
        k.r('#00000040', 5, 6, W, H);
        k.r('#5a1a14', -.5, 3.5, W + 1, H - 11);
        for (let s = 0; s < W; s += 8) {                                  // gomos da lona com dobra sombreada
          const red = !((s / 8) % 2);
          k.r(red ? '#e8473c' : '#f6f0e0', s, 4, 8, H - 12); k.r(red ? '#ff6a5a' : '#ffffff', s, 4, 2, H - 12); k.r(red ? '#b8352c' : '#d9d2c0', s + 6, 4, 2, H - 12);
        }
        for (let s = 0; s < W; s += 8) { k.disc('#a8801a', s + 4, H - 7.5, 4); k.disc('#f2c230', s + 4, H - 8, 4); k.r('#fff0a0', s + 2, H - 11, 3, .5); }   // babado
        k.r('#8a1f1a', W / 2 - 12.5, -2.5, 25, 9); k.r('#e8473c', W / 2 - 12, -2, 24, 8); k.r('#f6f0e0', W / 2 - 4, -2, 8, 8); k.r('#ff6a5a', W / 2 - 12, -2, 24, .5);
        k.r('#444', W / 2, -12, 1, 12); k.r('#3b7fd6', W / 2 + 1, -12, 8, 4); k.r('#6aa0f0', W / 2 + 1, -12, 8, 1); k.disc('#f2c230', W / 2 + .5, -12.5, 1);
        k.r('#1a0e0e', W / 2 - 7.5, H - 14.5, 15, 14.5); k.r('#3a1a1a', W / 2 - 6, H - 13, 12, 13); k.r('#ffd36b40', W / 2 - 4, H - 10, 8, 10);   // entrada iluminada
        k.r('#b8352c', W / 2 - 7, H - 14, 3, 12); k.r('#b8352c', W / 2 + 4, H - 14, 3, 12);
        k.r('#8a5a14', W / 2 - 18.5, 9.5, 37, 10); k.r('#f2c230', W / 2 - 18, 10, 36, 9); k.r('#fff0a0', W / 2 - 18, 10, 36, .5);
        k.txt('CIRCO', W / 2, 14.5, '#8a1f1a', 7);
      },
      barraca(k, W, H, idx) {
        const c = FUN[idx % 5];
        k.r('#00000038', 4, 5, W, H);
        k.r('#4a2e18', -.5, H - 12.5, W + 1, 12.5); k.r('#8a5a2e', 0, H - 12, W, 12); for (let s = 3; s < W; s += 4) k.r('#7a4e28', s, H - 10, .5, 10);
        k.r('#a8743f', 0, H - 12, W, 2); k.r('#c88c50', 0, H - 12, W, .5);
        k.r('#5b2a14', 5.5, H - 9.5, W - 11, 8); k.r('#fff6d0', 6, H - 9, W - 12, 7);
        k.txt(['PIPOCA', 'DOCES', 'TIRO', 'PESCA', 'SORVETE'][idx % 5], W / 2, H - 5.5, '#5b2a14', 5);
        for (let s = 0; s < W; s += 6) { const on = (s / 6) % 2; k.r(on ? '#f6f0e0' : c, s, 0, 6, H - 14); k.r(on ? '#ffffff' : dk(c, 1.25), s, 0, 1.5, H - 14); k.r(on ? '#d9d2c0' : dk(c, .75), s + 5, 0, 1, H - 14); }
        for (let s = 0; s < W; s += 6) { const on = (s / 6) % 2; k.disc(on ? '#d9d2c0' : dk(c, .7), s + 3, H - 13.5, 3); k.disc(on ? '#f6f0e0' : c, s + 3, H - 14, 3); }
        k.r('#ffffff50', 0, 0, W, 1.5);
        for (let s = 4; s < W - 2; s += 8) { k.disc('#fff6a8', s, H - 10.5, .8); }                          // lampadinhas
      },
      xicara(k, W, H, idx) {
        const c = FUN[(idx + 2) % 5];
        k.disc('#00000038', W / 2 + 2, H / 2 + 3, 14);
        k.disc('#8a8478', W / 2, H / 2 + .5, 14); k.disc('#d8d2c4', W / 2, H / 2, 13.5); k.disc('#eee9de', W / 2 - 1, H / 2 - 1, 11.5);   // pires
        k.r(dk(c, .6), W / 2 + 8, H / 2 - 3.5, 6.5, 6); k.r(c, W / 2 + 8.5, H / 2 - 3, 5.5, 5); k.r('#eee9de', W / 2 + 10, H / 2 - 1.5, 2.5, 2.5);   // asa
        k.disc(dk(c, .55), W / 2, H / 2, 10); k.disc(c, W / 2, H / 2 - .5, 9.5); k.disc(dk(c, 1.25), W / 2 - 2, H / 2 - 2.5, 5);
        k.disc(dk(c, .5), W / 2, H / 2, 6.5); k.disc(dk(c, .7), W / 2 + .5, H / 2 + .5, 5.5);                    // interior com banco
        k.r('#f6f0e0', W / 2 - 3, H / 2 + 1, 6, 1); k.disc('#c9c9cd', W / 2, H / 2, 1.5);
        k.r('#ffffff80', W / 2 - 6, H / 2 - 7.5, 4, 1);
      },
      balao(k) {
        k.r('#00000035', 4, 13, 10, 3);
        k.r('#5a3a1e', 3, 9, 10, 6); k.r('#8a5a2e', 3.5, 9.5, 9, 5); k.r('#a8743f', 3.5, 9.5, 9, 1); k.disc('#1e1e22', 5, 15, 1); k.disc('#1e1e22', 11, 15, 1);
        for (const [bx, by] of [[4, 1], [10, 0], [7, -5], [13, -4]]) k.r('#dddddd', bx, by + 3, .5, 9 - by);
        [[4, 1, '#e8473c'], [10, 0, '#3b7fd6'], [7, -5, '#f2c230'], [13, -4, '#3fae6a']].forEach(([bx, by, c]) => {
          k.disc(dk(c, .7), bx, by + .5, 3); k.disc(c, bx, by, 2.8); k.r('#ffffffcc', bx - 1.5, by - 1.5, 1, 1); k.r(dk(c, .7), bx - .25, by + 3, .5, .5);
        });
      },
      lixeira(k) {
        k.disc('#00000035', 9.5, 11.5, 6.5);
        k.disc('#123a22', 8, 9, 6.5); k.disc('#3fae6a', 8, 8.5, 6); k.disc('#5fc88a', 7, 7.5, 3.5); for (let s = -4; s < 5; s += 2) k.r('#2e7d4a', 8 + s, 3.5, .5, 10);
        k.disc('#1e5a34', 8, 8.5, 3.5); k.r('#eee', 7, 7, 3, 2); k.r('#e8473c', 9, 8.5, 1.5, 1);
      },
    },
  };

  // ---------------- Cidade (fim de tarde) ----------------
  // Mockup v2: asfalto gasto com remendos, faixa dupla amarela e faixas de pedestre largas, calçada de placas com
  // meio-fio, prédios de tijolo com janelas, escada de incêndio e toldo listrado, barreiras de concreto e floreiras.
  const CITY_B = [[4, 3], [31, 3], [4, 18], [31, 18]];             // prédios 5x3 (blocos do mapa)
  const BRICK = [['#9a4a34', '#b25a3e', '#7a3828'], ['#8a5a3a', '#a06a46', '#6a4430'], ['#7a4040', '#934c48', '#5e3030'], ['#9a6a40', '#b07a4a', '#76502e']];
  const AWN = [['#e8473c', '#f6f0e0'], ['#3fae6a', '#f6f0e0'], ['#3b7fd6', '#f2c230'], ['#c35bd6', '#f6f0e0']];
  const inLane = (def, i, j) => { const L = def.lanes || { rows: [], cols: [] }; return L.rows.some(([a, b]) => j >= a && j <= b) || L.cols.some(([a, b]) => i >= a && i <= b); };
  const bricks = (k, x, y, h, pal, s) => {
    k.r(pal[2], x, y, 16, h);
    for (let r = 0; r < h; r += 2) for (let q = (r / 2) % 2 ? -2 : 0; q < 16; q += 4) {
      const v = noise(s + q, r + y);
      k.r(v > .7 ? pal[1] : v < .15 ? dk(pal[0], .9) : pal[0], x + Math.max(0, q), y + r, Math.min(3.5, 16 - Math.max(0, q), q + 3.5), 1.5);
    }
  };
  function cityBuilding(k, x, y, a, b, id, n) {
    const pal = BRICK[id], [c1, c2] = AWN[id];
    bricks(k, x, y, 16, pal, x * 3 + id);
    if (b === 0) {                                     // cornija no alto
      k.r('#5a5650', x, y, 16, 3); k.r('#8a857c', x, y, 16, 1); k.r('#3e3b37', x, y + 3, 16, .5);
      for (let s = 1; s < 16; s += 4) k.r('#6e6a63', x + s, y + 3, 2, 1);
    }
    if (b < 2) {                                       // janelas com moldura, parapeito e floreira
      for (const wx of [2.5, 9.5]) {
        const wy = y + (b ? 3 : 5), lit = noise(x + wx, y + b) > .62;
        k.r('#e8e0d0', x + wx - .5, wy - .5, 5, 7); k.r(lit ? '#ffc86e' : '#2e3e54', x + wx, wy, 4, 6);
        if (!lit) { k.r('#4a6a8a', x + wx, wy, 4, 2); k.r('#7aa0c0', x + wx + .5, wy + .5, 1, .5); } else k.r('#fff0b8', x + wx, wy, 4, 1);
        k.r('#e8e0d0', x + wx + 1.75, wy, .5, 6); k.r('#c8c0b0', x + wx - 1, wy + 6.5, 6, 1);
        if (noise(x + wx, b) > .55) { k.r('#6a4a2a', x + wx - .5, wy + 7.5, 5, 1); k.r('#3fae6a', x + wx - .5, wy + 6.5, 5, 1); k.r('#e8473c', x + wx + .5, wy + 6.5, 1, .5); k.r('#f2c230', x + wx + 2.5, wy + 6.5, 1, .5); }
      }
      if ((a === 0 || a === 4) && b === 1) {           // escada de incêndio
        k.r('#1e1e24', x, y + 10, 16, 1); k.r('#1e1e24', x, y + 13, 16, .5);
        for (let s = 0; s < 16; s += 2) k.r('#2a2a32', x + s, y + 10, .5, 3.5);
        for (let s = 0; s < 6; s++) k.r('#2a2a32', x + 4 + s, y + 9 - s * 1.4, 1, .5);
      }
      if (a === 2 && b === 0 && n > .4) { k.r('#9aa0a6', x + 5, y + 12, 6, 3.5); k.r('#c8ccd0', x + 5, y + 12, 6, .5); for (let s = 0; s < 3; s++) k.r('#6a7078', x + 6, y + 13 + s, 4, .5); }   // ar-condicionado
    } else {                                           // térreo: toldo listrado, vitrine e porta
      k.r('#2a2420', x, y + 5, 16, 11);
      for (let s = 0; s < 16; s += 2) k.r((Math.floor((x + s) / 2) % 2) ? c1 : c2, x + s, y, 2, 4.5);
      k.r(dk(c1, .7), x, y + 4.5, 16, 1);
      for (let s = 0; s < 16; s += 4) { k.r((Math.floor((x + s) / 2) % 2) ? c1 : c2, x + s, y + 5.5, 2, 1); k.r((Math.floor((x + s) / 2) % 2) ? c1 : c2, x + s + .5, y + 6.5, 1, .5); }
      k.r('#00000040', x, y + 5.5, 16, 1);
      if (a === 2) {                                   // porta com maçaneta e degrau
        k.r('#5a3a26', x + 4, y + 7, 8, 9); k.r('#7a5236', x + 4.5, y + 7.5, 3, 8); k.r('#7a5236', x + 8.5, y + 7.5, 3, 8);
        k.r('#8fc4e0', x + 5, y + 8, 2, 3); k.r('#8fc4e0', x + 9, y + 8, 2, 3); k.r('#c9a24a', x + 7.5, y + 12, 1, 1);
        k.r('#8a857c', x + 3, y + 15, 10, 1);
        k.r('#2a2420', x + .5, y - .5, 15, 5); k.r('#f6f0e0', x + 1, y, 14, 4);                                  // letreiro
        k.txt(['CAFE', 'BAR', 'LOJA', 'PAO'][id], x + 8, y + 2.2, '#2a2420', 4);
      } else {                                         // vitrine acesa com mercadorias
        k.r('#e8e0d0', x + 1, y + 7, 14, 8); k.r('#ffd890', x + 1.5, y + 7.5, 13, 7); k.r('#fff0c8', x + 1.5, y + 7.5, 13, 1.5);
        k.r('#ffffff60', x + 2, y + 8, 1, 6); k.r('#ffffff40', x + 3.5, y + 8, .5, 6);
        for (let s = 0; s < 4; s++) k.r(['#e8473c', '#3fae6a', '#f2c230', '#8a5a34'][(s + a) % 4], x + 3 + s * 3, y + 12, 2, 2.5);
        k.r('#5a5650', x + 1, y + 14.5, 14, 1.5);
      }
    }
  }
  const comoParede = (k, W, H, idx, n, i, j, def) => { for (let b = 0; b < H / 16; b++) for (let a = 0; a < W / 16; a++) T.city.wall(k, { x: a * 16, y: b * 16, i: i + a, j: j + b, n: noise(i + a, j + b), def }); };
  T.city = {
    floor(k, c) {
      const { x, y, i, j, n, row, col, def } = c;
      if (row || col) {
        const v = noise(Math.floor(i / 2), Math.floor(j / 2));
        k.r(n > .5 ? '#45474e' : '#414349', x, y, 16, 16);
        if (v > .7) { k.r('#4c4e55', x + 2, y + 3, 10, 7); k.r('#36383e', x + 2, y + 10, 10, .5); }      // remendo
        for (let s = 0; s < 8; s++) k.r(s % 2 ? '#55575e' : '#35373d', x + Math.floor(noise(i + s, j * 3) * 30) / 2, y + Math.floor(noise(j + s * 2, i) * 30) / 2, .5, .5);
        if (n > .78) { let cx = x + 3 + Math.floor(noise(i, j + 5) * 8), cy = y + 1; for (let s = 0; s < 10; s++) { k.r('#26272c', cx, cy, .5, 1.5); cx += noise(i + s, j) > .5 ? .5 : -.5; cy += 1.4; } }
        if (n > .6 && n < .64) { k.disc('#2e2f34', x + 9, y + 9, 3); k.disc('#38393f', x + 8, y + 8, 1.5); }   // mancha de óleo
        const mainRow = row && row[1] > row[0], mainCol = col && col[1] - col[0] >= 2;
        // faixas de pedestre na entrada do cruzamento
        if (row && (i === 16 || i === 23)) { for (let s = 1; s < 16; s += 4) { k.r('#e8e6e0', x + 2, y + s, 12, 2.5); k.r('#b8b6b0', x + 2, y + s + 2, 12, .5); } return; }
        if (col && !row && (j === 10 || j === 13)) { for (let s = 1; s < 16; s += 4) { k.r('#e8e6e0', x + s, y + 2, 2.5, 12); k.r('#b8b6b0', x + s + 2, y + 2, .5, 12); } return; }
        if (mainRow && !col && j === row[0]) { k.r('#e2ba44', x, y + 14.5, 16, 1); k.r('#e2ba44', x, y + 12.5, 16, 1); }
        if (mainCol && !row && i === col[0] + 1) { k.r('#e2ba44', x + 14.5, y, 1, 16); k.r('#e2ba44', x + 12.5, y, 1, 16); }
        if (!mainRow && row && !col && i % 2) k.r('#d8d6d0', x + 2, y + 7.5, 10, 1);                   // tracejado branco
        if (n < .05) { k.disc('#2a2b30', x + 8, y + 8, 4.5); k.disc('#5a5c62', x + 8, y + 8, 4); k.disc('#4a4c52', x + 8, y + 8, 3); for (let s = -2; s < 3; s += 1.5) k.r('#35373d', x + 5.5, y + 8 + s, 5, .5); }   // bueiro
        return;
      }
      // calçada de placas de concreto com juntas, sujeira e folhas
      for (let q = 0; q < 2; q++) for (let r = 0; r < 2; r++) {
        const v = noise(i * 2 + q, j * 2 + r);
        k.r(v > .6 ? '#a8a29a' : v > .3 ? '#a09a92' : '#99938b', x + q * 8, y + r * 8, 8, 8);
        k.r('#b8b2a9', x + q * 8, y + r * 8, 8, .5); k.r('#7e7a74', x + q * 8, y + r * 8 + 7.5, 8, .5); k.r('#86827b', x + q * 8 + 7.5, y + r * 8, .5, 8);
        if (v < .08) { for (let s = 0; s < 5; s++) k.r('#78746e', x + q * 8 + 1.5 + s, y + r * 8 + 1.5 + s * .5 + (s % 2) * .5, 1, .5); k.r('#5f8a4a', x + q * 8 + 5, y + r * 8 + 5, 1, 1); }
        if (v > .95) k.r('#6a645e', x + q * 8 + 4, y + r * 8 + 3, 1.5, 1);                                  // chiclete
      }
      if (n > .9) { k.r(['#c8702e', '#9a5428', '#c49a3a'][j % 3], x + 4, y + 10, 1.5, 1); k.r('#b8702e', x + 11, y + 4, 1, 1); }
      // meio-fio onde a calçada encontra a rua
      if (inLane(def, i, j + 1)) { k.r('#c9c4bb', x, y + 13.5, 16, 1.5); k.r('#6a665f', x, y + 15, 16, 1); if (n < .2) { k.r('#26272c', x + 4, y + 14, 8, 2); for (let s = 5; s < 12; s += 1.5) k.r('#55575e', x + s, y + 14, .5, 2); } }
      if (inLane(def, i, j - 1)) { k.r('#6a665f', x, y, 16, .5); k.r('#c9c4bb', x, y + .5, 16, 1.5); }
      if (inLane(def, i + 1, j)) { k.r('#c9c4bb', x + 13.5, y, 1.5, 16); k.r('#6a665f', x + 15, y, 1, 16); }
      if (inLane(def, i - 1, j)) { k.r('#6a665f', x, y, .5, 16); k.r('#c9c4bb', x + .5, y, 1.5, 16); }
    },
    wall(k, { x, y, i, j, n, def }) {
      const bi = CITY_B.findIndex(([bx, by]) => i >= bx && i < bx + 5 && j >= by && j < by + 3);
      if (bi >= 0) return cityBuilding(k, x, y, i - CITY_B[bi][0], j - CITY_B[bi][1], bi, n);
      const rows = def.rows, border = !i || !j || i === rows[0].length - 1 || j === rows.length - 1;
      if (border) {                                    // muro de tijolo com capa de concreto
        bricks(k, x, y, 16, BRICK[(i + j) % 2 ? 0 : 2], i * 7 + j);
        k.r('#8a857c', x, y, 16, 2.5); k.r('#b8b2a9', x, y, 16, 1); k.r('#5a5650', x, y + 2.5, 16, .5);
        return;
      }
      const horiz = rows[j][i - 1] === '#' || rows[j][i + 1] === '#';
      if (horiz) {                                     // barreira de concreto (new jersey) com faixas refletivas
        k.r('#00000040', x, y + 13, 16, 3);
        k.r('#6a665f', x, y + 2, 16, 12); k.r('#b8b2a9', x, y + 3, 16, 8); k.r('#d0cbc2', x, y + 3, 16, 1.5); k.r('#8e8981', x, y + 10, 16, 3);
        k.r('#9a958d', x, y + 7, 16, .5);
        if (rows[j][i + 1] !== '#') k.r('#6a665f', x + 15, y + 2, 1, 12);
        k.r('#4a4640', x + 15.5, y + 3, .5, 10);
        for (let s = 0; s < 16; s += 4) { k.r('#e8742a', x + s, y + 5, 2, 2); k.r('#f6f0e0', x + s + 2, y + 5, 2, 2); }
        if (n > .7) { k.r('#7e7a74', x + 6, y + 4, .5, 2); k.r('#7e7a74', x + 6.5, y + 6, 1, .5); }
        return;
      }
      // floreira de tijolo com arbusto
      k.r('#00000040', x + 2, y + 12, 14, 4);
      k.r('#5e3030', x + 1, y + 6, 14, 10); k.r('#934c48', x + 1.5, y + 6.5, 13, 9); for (let r = 8; r < 15; r += 2) k.r('#7a4040', x + 1.5, y + r, 13, .5);
      k.r('#b06060', x + 1, y + 6, 14, 1); k.r('#4a3020', x + 2, y + 6.5, 12, 1.5);
      k.disc('#2a5a2a', x + 8, y + 5, 6); k.disc('#3f7d3a', x + 7.5, y + 4, 5.5); k.disc('#5a9a4a', x + 6, y + 2.5, 3); k.disc('#7ab85a', x + 5, y + 1.5, 1.5);
      if (n > .5) { k.r('#f2c230', x + 10, y + 3, 1, 1); k.r('#e86a8a', x + 4, y + 6, 1, 1); k.r('#f6f0e0', x + 11, y + 6, 1, 1); }
    },
    props: {
      // sem objetos.js, prédio, floreira e barreira são a própria parede do tema (também quando uma granada abre um pedaço)
      predio: (k, ...a) => comoParede(k, ...a), floreira: (k, ...a) => comoParede(k, ...a), barreira: (k, ...a) => comoParede(k, ...a),
      // carro visto de cima, frente para a direita (em pé: frente para baixo)
      carro(k, W, H, idx) {
        const v = H > W, R = (c, x, y, w, h) => v ? k.r(c, y, x, h, w) : k.r(c, x, y, w, h);
        const body = ['#c8443c', '#d8a040', '#3a8ab0', '#e0e0d8', '#4a9a7a', '#8a5ab0'][idx % 6], hi = '#ffffff50';
        R('#00000045', 3, 4, 30, 12.5);
        R('#16181e', 3, 1, 6, 2); R('#16181e', 22, 1, 6, 2); R('#16181e', 3, 13, 6, 2); R('#16181e', 22, 13, 6, 2);   // pneus
        R('#1c1e26', .5, 1.5, 31, 13); R(body, 1, 2, 30, 12); R(dk(body, .78), 1, 11, 30, 3); R(dk(body, .65), 1, 13.5, 30, .5);
        R(hi, 2, 2.5, 27, 1);
        R('#1c1e26', 8.5, 3, 15, 10); R('#2a3e54', 9, 3.5, 14, 9);                                  // cabine de vidro
        R('#8fc4e0', 20, 4, 3, 8); R('#c8e4f0', 21, 4.5, 1, 3);                                     // para-brisa
        R('#6a9ab8', 9, 4, 2, 8);                                                                   // vidro traseiro
        R(body, 11.5, 4, 8, 8); R(hi, 11.5, 4, 8, 1.5); R(dk(body, .85), 11.5, 11, 8, 1);             // teto
        R('#1c1e26', 11, 2.5, .5, 1); R('#1c1e26', 11, 12.5, .5, 1);
        R('#fff4b9', 29.5, 3, 1.5, 2.5); R('#fff4b9', 29.5, 10.5, 1.5, 2.5); R('#ffffff', 30.5, 3.5, .5, 1);  // faróis
        R('#d02a2a', 1, 3, 1, 2.5); R('#d02a2a', 1, 10.5, 1, 2.5);
        R('#c8ccd0', 31, 5.5, .5, 5); R('#c8ccd0', .5, 5.5, .5, 5);
        R(dk(body, .7), 24, 1.5, 1.5, 1); R(dk(body, .7), 24, 13.5, 1.5, 1);                          // retrovisores
      },
    },
  };

  // ---------------- Fazenda ----------------
  // Mockup v2: pasto verde com flores e trevos, estrada de terra com capim no meio, canteiros de horta,
  // cerca de madeira, celeiro vermelho de telhado de chapa e fardos de feno amarrados.
  const CROPS = [[7, 9, 14, 19], [30, 32, 4, 9]];                 // canteiros (só chão: dá para andar)
  T.farm = {
    floor(k, c) {
      const { x, y, i, j, n, row, col } = c;
      if (row || col) {
        k.r(n > .5 ? '#9a7448' : '#967046', x, y, 16, 16);
        for (let s = 0; s < 7; s++) k.r(s % 2 ? '#a8845a' : '#80603a', x + Math.floor(noise(i + s, j * 3) * 31) / 2, y + Math.floor(noise(j + s * 2, i) * 31) / 2, 1, .5);
        const along = row && !col;                                  // sulcos e o capim do meio, no sentido da estrada
        const mid = row ? (j === row[0] ? y + 15 : y) : (i === col[0] ? x + 15 : x);
        if (row && !col) { k.r('#7a5a34', x, y + (j === row[0] ? 5 : 10), 16, 1.5); for (let s = 0; s < 16; s += 2) k.r(noise(i + s, j) > .5 ? '#6a8a3a' : '#5a7a32', x + s, mid - (j === row[0] ? 1.5 : 0), 1, 1.5); }
        if (col && !row) { k.r('#7a5a34', x + (i === col[0] ? 5 : 10), y, 1.5, 16); for (let s = 0; s < 16; s += 2) k.r(noise(i, j + s) > .5 ? '#6a8a3a' : '#5a7a32', mid - (i === col[0] ? 1.5 : 0), y + s, 1.5, 1); }
        if (!along && n > .85) k.disc('#7a5a3480', x + 8, y + 8, 3);   // poça seca
        return;
      }
      const big = noise(Math.floor(i / 3), Math.floor(j / 3) + 70);
      k.r(big > .5 ? (n > .5 ? '#5a8a44' : '#578742') : (n > .5 ? '#52803f' : '#4f7d3d'), x, y, 16, 16);
      const crop = CROPS.find(([a, b, c0, d]) => i >= a && i <= b && j >= c0 && j <= d);
      if (crop) {                                                   // horta: terra arada em leiras e plantas
        k.r('#5a3c24', x + .5, y, 15, 16);
        for (let s = 0; s < 16; s += 5) {
          k.r('#7a5434', x + 1, y + s, 14, 3); k.r('#8e6640', x + 1, y + s, 14, .5); k.r('#4a301c', x + 1, y + s + 3, 14, 1);
          for (let p = 2; p < 15; p += 4) {
            const kind = (crop[0] + Math.floor(j / 2)) % 3;
            if (kind === 0) { k.disc('#3f7a32', x + p, y + s + 1, 1.5); k.r('#7ab85a', x + p - .5, y + s, 1, .5); }                         // alface
            else if (kind === 1) { k.r('#e8742a', x + p, y + s + 1.5, 1, 1.5); k.r('#5fa244', x + p - .5, y + s - .5, 2, 1.5); }           // cenoura
            else { k.r('#3a6a2a', x + p, y + s - 2, .5, 4.5); k.r('#5fa244', x + p - 1, y + s - 1, 1, .5); k.r('#5fa244', x + p + .5, y + s, 1, .5); k.r('#f2c230', x + p, y + s - 2.5, .5, .5); }   // milho
          }
        }
        return;
      }
      for (let s = 0; s < 7; s++) {                                 // folhas de capim
        const gx = x + Math.floor(noise(i + s, j * 2 + 5) * 30) / 2, gy = y + Math.floor(noise(j + s * 2, i + 5) * 28) / 2;
        k.r(s % 2 ? '#6a9a4e' : '#76a856', gx, gy, .5, 2); k.r('#8aba62', gx + .5, gy + .5, .5, 1.5); k.r('#3e6a32', gx, gy + 2, 1, .5);
      }
      if (n > .9) {                                                 // flores do campo
        const fc = ['#f6f0e0', '#f2c230', '#e86a8a', '#b48ae0'][(i + j) % 4];
        for (const [fx, fy] of [[4, 5], [10, 9], [6, 12]]) { k.r(fc, x + fx, y + fy, 1.5, 1.5); k.r('#f2c230', x + fx + .5, y + fy + .5, .5, .5); }
      } else if (n < .07) { for (const [fx, fy] of [[5, 6], [6.5, 6], [5.75, 7.25]]) k.disc('#3f7a32', x + fx, y + fy, 1); k.r('#2a5a24', x + 6, y + 8, .5, 2); }   // trevo
      else if (n > .86 && n < .88) { k.disc('#8a847c', x + 9, y + 9, 2); k.disc('#a8a29a', x + 8.5, y + 8.5, 1); }
    },
    wall(k, c) { fence(k, c, c.n > .5 ? '#538340' : '#50803e'); },
    props: {
      celeiro(k, W, H) {
        k.r('#00000040', 5, 6, W, H);
        const RH = H - 18;
        // telhado de chapa em duas águas (lado de cima mais claro), cumeeira e claraboia
        k.r('#3a1a14', -1, -1, W + 2, RH + 2);
        k.r('#b8382c', 0, 0, W, RH / 2); k.r('#962c22', 0, RH / 2, W, RH / 2);
        for (let s = 2; s < W; s += 4) { k.r('#d0483a', s, 0, 1, RH / 2); k.r('#7a2018', s, RH / 2, 1, RH / 2); }
        k.r('#e8e4d8', 0, RH / 2 - 1, W, 2); k.r('#b8b4a8', 0, RH / 2 + .5, W, .5);
        k.r('#e8e4d8', 0, 0, W, 1); k.r('#e8e4d8', 0, 0, 1, RH); k.r('#e8e4d8', W - 1, 0, 1, RH);
        k.r('#5a6470', W / 2 - 6, 4, 12, 7); k.r('#8fb4d0', W / 2 - 5, 5, 10, 2.5); k.r('#c8e0f0', W / 2 - 5, 5, 3, 1);
        k.r('#2a2a2e', W - 14, RH / 2 - 7, .5, 6); k.r('#2a2a2e', W - 16, RH / 2 - 7, 4, .5); k.r('#2a2a2e', W - 15.5, RH / 2 - 8.5, 3, 1);   // cata-vento
        // fachada vermelha de tábuas, portão com X branco, janela do palheiro
        k.r('#6a1e16', 0, RH, W, H - RH); for (let s = 0; s < W; s += 3) k.r(noise(s, 2) > .5 ? '#a8382c' : '#9a3228', s + .5, RH + .5, 2.5, H - RH - 1);
        k.r('#00000040', 0, RH, W, 1.5); k.r('#e8e4d8', 0, RH + 1.5, W, 1); k.r('#e8e4d8', 0, H - 1, W, 1);
        const dw = 22, dx = W / 2 - dw / 2, dy = RH + 4;
        k.r('#e8e4d8', dx - 1, dy - 1, dw + 2, H - dy); k.r('#7a2018', dx, dy, dw, H - dy - 1);
        for (const half of [0, dw / 2]) for (let s = 0; s < dw / 2; s++) { k.r('#e8e4d8', dx + half + s, dy + s * (H - dy - 1) / (dw / 2), 1, 1); k.r('#e8e4d8', dx + half + dw / 2 - 1 - s, dy + s * (H - dy - 1) / (dw / 2), 1, 1); }
        k.r('#e8e4d8', dx + dw / 2 - .5, dy, 1, H - dy - 1);
        for (const wx of [6, W - 14]) { k.r('#e8e4d8', wx - 1, RH + 4, 10, 8); k.r('#2a1a14', wx, RH + 5, 8, 6); k.r('#ffd36b', wx + .5, RH + 5.5, 3, 5); k.r('#e8e4d8', wx + 3.75, RH + 5, .5, 6); }
        k.r('#d8b04a', dx + 2, H - 2, 6, 1.5); k.r('#e8c860', dx + 14, H - 2.5, 5, 2);       // palha na porta
      },
      fardos(k, W, H) {
        k.r('#00000035', 3, 5, W, H);
        for (let by = 0; by < H; by += 16) for (let bx = 0; bx < W; bx += 16) {
          k.r('#7a5a1c', bx, by, 16, 15.5); k.r('#d0a840', bx + .5, by + .5, 15, 12); k.r('#f0cc68', bx + .5, by + .5, 15, 1.5);
          k.r('#a8822e', bx + .5, by + 12.5, 15, 2.5); k.r('#c09838', bx + .5, by + 12.5, 15, .5);
          for (let s = 1; s < 15; s += 1.5) k.r(noise(s + bx, by + 3) > .5 ? '#b88d2e' : '#e8c060', bx + s, by + 2 + noise(by + 3, s + bx) * 3, .5, 3 + noise(s, bx + 7) * 5);
          for (const t of [4, 11]) { k.r('#7a4a26', bx + t, by, 1, 15.5); k.r('#a87040', bx + t, by, .5, 15.5); }
        }
        for (let s = 0; s < W; s += 3) k.r('#f6dc80', s + noise(s, 1) * 2, -1 + noise(1, s), .5, 1.5);   // palha solta
      },
    },
  };
  // cerca de madeira (Velho Oeste e Fazenda): mourões grossos e duas ripas, no sentido em que a cerca corre
  function fence(k, { x, y, i, j, n, def }, ground) {
    const rows = def.rows, vert = (rows[j - 1]?.[i] === '#' || rows[j + 1]?.[i] === '#') && rows[j][i - 1] !== '#' && rows[j][i + 1] !== '#'
      || ((!i || i === rows[0].length - 1) && j > 0 && j < rows.length - 1);
    k.r(ground, x, y, 16, 16);
    if (vert) {
      k.r('#00000030', x + 7, y, 6, 16);
      for (const rx of [4, 10]) { k.r('#5e3a20', x + rx - .5, y, 3, 16); k.r('#9a6a3c', x + rx - .5, y, 1, 16); k.r('#3a2414', x + rx + 2, y, .5, 16); }
      k.r('#3a2414', x + 3, y + 5, 10, 6); k.r('#7a5030', x + 3.5, y + 5, 9, 5.5); k.r('#a87848', x + 3.5, y + 5, 9, 1); k.r('#2b1a0e', x + 7.5, y + 6.5, 1, 1);
    } else {
      k.r('#00000030', x, y + 10, 16, 5);
      for (const ry of [4, 9]) { k.r('#5e3a20', x, y + ry - .5, 16, 3); k.r('#9a6a3c', x, y + ry - .5, 16, 1); k.r('#3a2414', x, y + ry + 2, 16, .5); }
      if ((i + j) % 2 === 0) { k.r('#3a2414', x + 5, y + 1, 6, 13); k.r('#7a5030', x + 5.5, y + 1, 5, 12.5); k.r('#a87848', x + 5.5, y + 1, 5, 1); k.r('#2b1a0e', x + 7.5, y + 2.5, 1, 1); for (let s = 4; s < 13; s += 3) k.r('#6a4428', x + 6, y + s, 4, .5); }
      else { k.r('#2b1a0e', x + 3, y + 4.5, .5, .5); k.r('#2b1a0e', x + 12, y + 9.5, .5, .5); }
    }
    if (n > .8) { k.r('#a89a48', x + 1, y + 13, .5, 3); k.r('#8c8038', x + 2, y + 12, .5, 4); }
  }

  // pássaros e bichos de cada lugar (ambiente.js desenha)
  const fauna = { west: 'corvo', station: 'pombo', beach: 'gaivota', cemetery: 'corvo', port: 'gaivota', park: 'pardal', city: 'pombo', farm: 'galinha' };

  // Clima de cada lugar (visuals.js): cor e força da sombra geral, cor das luzes e das partículas no ar.
  const LOOK = {
    west: { dark: 'rgba(70,28,8,0.18)', light: '255,170,90', mote: '235,200,140', sun: '255,200,120' },     // fim de tarde
    station: { dark: 'rgba(12,14,34,0.26)', light: '255,214,140', mote: '225,225,235' },
    beach: { dark: 'rgba(0,40,70,0.05)', light: '255,236,170', mote: '255,255,255' },     // sol a pino
    cemetery: { dark: 'rgba(14,26,58,0.50)', light: '255,176,72', mote: '170,255,140' },  // noite de lua azulada, velas quentes e vaga-lumes
    port: { dark: 'rgba(10,22,44,0.28)', light: '255,220,150', mote: '210,220,232' },
    park: { dark: 'rgba(34,12,56,0.30)', light: '255,200,120', mote: '255,220,120' },    // anoitecer de parque
    farm: { dark: 'rgba(40,26,0,0.10)', light: '255,200,110', mote: '230,240,160' },
    city: { dark: 'rgba(48,18,44,0.26)', light: '255,186,110', mote: '255,214,170', sun: '255,150,80' },   // fim de tarde: luz laranja baixa
  };
  // Pontos de luz de cada objeto: [dx, dy, raio] em pixels a partir do canto do objeto (W, H = tamanho).
  const GLOW = {
    casa: (W, H) => [[7, H - 4, 34], [W - 7, H - 4, 34]], saloon: (W, H) => [[7, H - 4, 40], [W / 2, H - 4, 46], [W - 7, H - 4, 40]],
    xerife: (W, H) => [[W - 14, H - 4, 30]],
    bilheteria: (W, H) => [[W / 2, H - 2, 52]], locomotiva: (W, H) => [[3, H - 6, 40], [W - 3, H - 6, 40]], banca: (W, H) => [[W / 2, H - 4, 30]],
    quiosque: (W, H) => [[W / 2, H - 3, 38]], torre: (W, H) => [[W / 2, H - 9, 30]],
    tumulo: () => [[5, 2, 38]], lapide: (W, H, idx) => idx % 2 ? [[13, 11, 30]] : [], abobora: () => [[8, 10, 40]], cripta: (W, H) => [[W / 2, H - 4, 36]],
    predio: (W, H) => [[15, H - 3, 36], [W - 15, H - 3, 36]],
    capela: (W, H) => [[18, H - 7, 40], [W - 18, H - 7, 40], [W / 2, H - 4, 36]],
    guindaste: (W) => [[W / 2, 18, 46]], pilar: () => [[8, -4, 28]],
    carrossel: (W, H) => [[W / 2, H / 2, 70]], roda: (W) => [[W / 2, 6, 56]], tenda: (W, H) => [[W / 2, H - 6, 44]],
    barraca: (W, H) => [[W / 2, H - 6, 36]],
  };
  const look = theme => LOOK[theme] || null;
  // Força do fio claro em volta dos bonecos (skins.js) onde o chão é escuro como o contorno deles. Os valores saíram de
  // ferramentas/medir-contraste.js; nos outros mapas o contorno escuro já basta
  const FIO = { cemetery: 0.6, port: 0.4, city: 0.4 };
  const fio = theme => FIO[theme] || 0;
  const lights = def => {
    const out = [];
    for (const [idx, [i, j, w, h, kind]] of (def.props || []).entries()) for (const [dx, dy, r] of GLOW[kind] ? GLOW[kind](w * 16, h * 16, idx) : [])
      out.push({ x: i * 16 + dx, y: j * 16 + dy - 6, r, ph: noise(i + dx, j + dy) * 10 });
    return out;
  };

  // Pinta o mapa inteiro. Retorna false se o tema não for daqui (só sem tema).
  function paint(g, def, grid) {
    const th = T[def.theme];
    if (!th) return false;
    const k = kit(g), lanes = def.lanes || { rows: [], cols: [] };
    const intact = (def.props || []).filter(([i, j, w, h]) => grid.slice(j, j + h).every(row => row.slice(i, i + w) === '#'.repeat(w)));
    const under = new Set();
    for (const [i, j, w, h] of intact) for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) under.add(a + ',' + b);
    // muros e cercas com volume (paredes.js) vão por cima do chão pronto; sem ele, o desenho simples do tema
    const volume = typeof window !== 'undefined' && window.Paredes && Paredes.tem(def.theme);
    grid.forEach((line, j) => [...line].forEach((tile, i) => {
      const c = { x: i * 16, y: j * 16, i, j, n: noise(i, j), def,
        row: lanes.rows.find(([a, b]) => j >= a && j <= b), col: lanes.cols.find(([a, b]) => i >= a && i <= b) };
      const border = !i || !j || i === line.length - 1 || j === grid.length - 1;
      if (tile === '#' && (border || !under.has(i + ',' + j)) && !volume) { th.wall(k, c); return; }
      th.floor(k, c);
      if (grid[j - 1]?.[i] === '#' && !under.has(i + ',' + (j - 1)) && !(volume && Paredes.solta(def, i, j - 1))) k.r('#0a102440', c.x, c.y, 16, 4);
    }));
    if (volume) for (const [i, j] of Paredes.lista(def, grid)) Paredes.pinta(g, def, grid, i, j);
    // de cima para baixo: o que está mais embaixo fica na frente
    const order = (def.props || []).map((p, idx) => [p, idx]).filter(([p]) => intact.includes(p)).sort(([a], [b]) => a[1] + a[3] - b[1] - b[3]);
    for (const [[i, j, w, h, kind], idx] of order) {
      const draw = th.props[kind];
      if (!draw) continue;
      g.save(); g.translate(i * 16, j * 16);
      // objetos com volume em 5 tons (objetos.js); os que ainda não estão lá são desenhados aqui
      if (!(typeof window !== 'undefined' && window.Objetos && Objetos.pinta(g, kind, w * 16, h * 16, idx))) draw(k, w * 16, h * 16, idx, noise(i, j), i, j, def);
      g.restore();
    }
    return true;
  }
  const kinds = theme => T[theme] ? Object.keys(T[theme].props) : null;
  return { paint, fauna, kinds, look, lights, fio };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Temas;
