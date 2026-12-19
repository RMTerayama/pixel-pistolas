// Pintura dos mapas temáticos (Velho Oeste, Estação, Praia, Cemitério, Porto e Parque).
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
  T.west = {
    floor(k, c) {
      const { x, y, i, j, n, row } = c;
      k.r(row ? (n > .5 ? '#a8784a' : '#a37347') : (n > .5 ? '#cf9f62' : '#c99a5d'), x, y, 16, 16);
      if (row) {
        k.r('#8f6340', x, y + (j === row[0] ? 6 : 9), 16, 2);
        if (n > .8) { k.r('#8a5f3c', x + 4, y + 3, 2, 2); k.r('#8a5f3c', x + 9, y + 12, 2, 2); }
        return;
      }
      specks(k, x, y, i, j, ['#b88a52', '#dcb37a'], 4);
      if (n > .92) { k.r('#7d8a3c', x + 5, y + 9, 1, 3); k.r('#8f9c45', x + 7, y + 8, 1, 4); k.r('#7d8a3c', x + 9, y + 10, 1, 2); }
      else if (n < .03) { k.r('#8d7a66', x + 6, y + 8, 3, 2); k.r('#a8957f', x + 6, y + 8, 2, 1); }
    },
    wall(k, { x, y }) {
      k.r('#4a2f1b', x, y, 16, 16);
      for (let p = 0; p < 4; p++) { k.r(p % 2 ? '#8a5a33' : '#7f5230', x + p * 4, y, 4, 12); k.r('#5e3a20', x + p * 4 + 3, y, 1, 12); }
      k.r('#b07a45', x, y, 16, 2); k.r('#3a2414', x, y + 12, 16, 4);
      k.r('#2b1a0e', x + 1, y + 4, 1, 1); k.r('#2b1a0e', x + 9, y + 4, 1, 1);
    },
    props: {
      casa(k, W, H, idx) { building(k, W, H, ['#8e4a30', '#6f5a3a', '#7a3b3b'][idx % 3], '#9c6a3c'); },
      saloon(k, W, H) {
        building(k, W, H, '#6b4a2d', '#a8743f');
        k.r('#3d2414', 6, H - 17, W - 12, 10); k.r('#e8c47a', 7, H - 16, W - 14, 8);
        k.txt('SALOON', W / 2, H - 11.5, '#5a2a14', 7);
        k.r('#3b2414', W / 2 - 6, H - 7, 12, 7); k.r('#c58a4a', W / 2 - 5, H - 6, 4, 5); k.r('#c58a4a', W / 2 + 1, H - 6, 4, 5);
      },
      xerife(k, W, H) {
        building(k, W, H, '#5b5048', '#8f7a62');
        k.r('#3d2414', 10, H - 17, W - 20, 10); k.r('#d8cfb8', 11, H - 16, W - 22, 8);
        k.txt('XERIFE', W / 2 + 4, H - 11.5, '#3a2a1a', 7);
        k.disc('#e8b628', 20, H - 12, 3); k.r('#fff1a8', 19, H - 13, 1, 1);
        k.r('#1b1b1b', W - 18, H - 6, 8, 4); for (let b = 0; b < 4; b++) k.r('#9a9a9a', W - 17 + b * 2, H - 6, 1, 4);
      },
      barris(k, W) {
        for (let b = 0; b < W; b += 16) {
          k.disc('#00000033', b + 9, 11, 7); k.disc('#5c3a1f', b + 8, 9, 7); k.disc('#8a5a2e', b + 8, 8, 6);
          k.r('#3d3d3d', b + 2, 5, 12, 1); k.r('#3d3d3d', b + 2, 11, 12, 1); k.disc('#6b4423', b + 8, 8, 3);
        }
      },
      carroca(k, W, H) {
        k.r('#00000033', 3, 5, W, H - 2);
        for (const [wx, wy] of [[3, 0], [W - 13, 0], [3, H - 4], [W - 13, H - 4]]) k.r('#2b1a0e', wx, wy, 10, 4);
        k.r('#5e3a20', -6, H / 2 - 1, 8, 2);
        k.r('#7a4a26', 2, 3, W - 4, H - 6); k.r('#efe3c4', 4, 4, W - 8, H - 9); k.r('#fff8e6', 4, 4, W - 8, 2);
        for (let s = 9; s < W - 6; s += 9) k.r('#cdbf9c', s, 4, 2, H - 9);
        k.r('#a8743f', 4, H - 6, W - 8, 3);
      },
      cacto(k) {
        k.r('#00000033', 4, 13, 10, 3);
        k.r('#3f7a32', 6, 1, 5, 14); k.r('#5fa244', 7, 1, 2, 13);
        k.r('#3f7a32', 2, 4, 3, 6); k.r('#3f7a32', 2, 9, 5, 2); k.r('#5fa244', 2, 4, 1, 5);
        k.r('#3f7a32', 12, 2, 3, 6); k.r('#3f7a32', 10, 7, 5, 2); k.r('#5fa244', 13, 2, 1, 5);
        k.r('#e8e0b0', 5, 3, 1, 1); k.r('#e8e0b0', 11, 6, 1, 1); k.r('#e8e0b0', 7, 10, 1, 1); k.r('#e86a8a', 7, 0, 2, 1);
      },
      feno(k, W) {
        k.r('#00000030', 2, 4, W, 13); k.r('#9b7428', 0, 2, W, 13); k.r('#e0b84f', 0, 2, W, 10); k.r('#f3d27a', 0, 2, W, 2);
        for (let s = 5; s < W; s += 6) k.r('#b88d2e', s, 3, 1, 9);
        k.r('#7a5a24', 0, 7, W, 1);
      },
      poco(k) {
        k.disc('#00000033', 18, 18, 14); k.disc('#5f5a55', 16, 17, 14); k.disc('#8d8a86', 16, 16, 13);
        k.disc('#2f5878', 16, 16, 8); k.disc('#3b6a8f', 15, 15, 6); k.r('#7fb0cf', 12, 13, 3, 1);
        k.r('#4a2f1b', 2, 6, 3, 16); k.r('#4a2f1b', 27, 6, 3, 16); k.r('#6e4a2c', 2, 5, 28, 3); k.r('#8a5a33', 2, 5, 28, 1);
        k.r('#555', 15, 8, 1, 4); k.r('#7a7a7a', 13, 11, 5, 4);
      },
    },
  };
  // casa de madeira vista de cima: telhado e fachada na parte de baixo
  function building(k, W, H, roof, front) {
    k.r('#0000002e', 4, 4, W, H);
    k.r(dk(roof, .6), 0, 0, W, H - 6); k.r(roof, 1, 1, W - 2, H - 9);
    for (let y = 5; y < H - 9; y += 4) k.r('#00000022', 1, y, W - 2, 1);
    for (let y = 1; y < H - 9; y += 4) for (let x = (y % 8 ? 3 : 7); x < W - 2; x += 8) k.r('#00000018', x, y, 1, 4);
    k.r('#ffffff22', 1, 1, W - 2, 1);
    k.r(front, 0, H - 8, W, 8); k.r(dk(front, .8), 0, H - 4, W, 1); k.r(dk(front, .6), 0, H - 1, W, 1);
    k.r('#3b2414', W / 2 - 3, H - 7, 6, 7);
    k.r('#f2c46d', 5, H - 6, 4, 3); k.r('#f2c46d', W - 9, H - 6, 4, 3);
  }

  // ---------------- Estação de trem ----------------
  T.station = {
    floor(k, c) {
      const { x, y, i, j, n, row, def } = c;
      if (row) {
        k.r(n > .5 ? '#6f6a63' : '#69645d', x, y, 16, 16);
        specks(k, x, y, i, j, ['#86807a', '#55514b'], 5);
        for (const s of [2, 10]) { k.r('#5a3d29', x + s, y, 4, 16); k.r('#73503a', x + s, y, 1, 16); }
        const at = j === row[0] ? 10 : 4;
        k.r('#7d838c', x, y + at, 16, 2); k.r('#d5d9de', x, y + at, 16, 1);
        return;
      }
      k.r((i + j) % 2 ? '#b9b4a8' : '#b2ada1', x, y, 16, 16);
      k.r('#a29d91', x, y, 16, 1); k.r('#a29d91', x, y, 1, 16); k.r('#a29d91', x + 8, y + 8, 8, 1);
      if (n > .93) k.r('#9a958a', x + 5, y + 6, 3, 2);
      const lanes = def.lanes.rows;
      if (lanes.some(([a]) => j === a - 1)) {
        k.r('#e8c63a', x, y + 11, 16, 3); for (let d = 1; d < 16; d += 4) k.r('#c9a82a', x + d, y + 12, 2, 1);
        k.r('#6e6a62', x, y + 14, 16, 2);
      }
      if (lanes.some(([, b]) => j === b + 1)) {
        k.r('#6e6a62', x, y, 16, 1); k.r('#e8c63a', x, y + 1, 16, 3);
        for (let d = 1; d < 16; d += 4) k.r('#c9a82a', x + d, y + 2, 2, 1);
      }
    },
    wall(k, { x, y, j }) {
      k.r('#6d372b', x, y, 16, 16);
      for (let b = 0; b < 4; b++) {
        const off = (b + j) % 2 ? 4 : 0;
        for (let s = -off; s < 16; s += 8) k.r(b ? '#9a5040' : '#b05c4a', x + Math.max(0, s), y + b * 4, Math.min(7, 7 + s, 16 - s), 3);
      }
      k.r('#c9806c', x, y, 16, 1); k.r('#4e271f', x, y + 15, 16, 1);
    },
    props: {
      vagao(k, W, H, idx) {
        const body = ['#2f6db5', '#b8412f', '#3f8a5a', '#c98a2a'][idx % 4];
        k.r('#00000035', 2, 4, W, H);
        k.r('#3a3a3a', -2, 13, 3, 5); k.r('#3a3a3a', W - 1, 13, 3, 5);
        k.r('#1d2430', 0, 0, W, H);
        k.r('#cfd4db', 2, 1, W - 4, H - 9);
        for (let s = 5; s < W - 3; s += 6) k.r('#b6bcc5', s, 1, 1, H - 9);
        k.r('#e9ecef', 2, 1, W - 4, 1);
        k.r('#8f97a2', W / 2 - 9, 6, 18, 9); k.r('#a9b0ba', W / 2 - 8, 7, 16, 3); k.r('#6f7782', W / 2 - 5, 11, 10, 2);
        k.r(body, 1, H - 8, W - 2, 7); k.r(dk(body, 1.25), 1, H - 8, W - 2, 1);
        for (let s = 5; s < W - 8; s += 10) { k.r('#9fd3ff', s, H - 6, 6, 3); k.r('#d8f0ff', s, H - 6, 2, 1); }
        k.r(dk(body, .7), W / 2 - 2, H - 7, 4, 6);
      },
      locomotiva(k, W, H) {
        k.r('#00000035', 2, 4, W, H);
        k.r('#1d2430', 0, 0, W, H);
        k.r('#d24a32', 2, 1, W - 4, H - 9); k.r('#f2c230', 2, 8, W - 4, 4); k.r('#ff7a5a', 2, 1, W - 4, 1);
        k.r('#262b35', 3, 2, 10, H - 11); k.r('#9fd3ff', 4, 3, 7, H - 13); k.r('#e6f6ff', 4, 3, 2, 3);
        k.r('#3a3a3a', W - 22, 4, 8, 8); k.r('#555', W - 21, 5, 6, 2); k.r('#3a3a3a', W - 10, 14, 5, 5);
        k.r('#a8381f', 1, H - 8, W - 2, 7); k.r('#f2c230', 1, H - 5, W - 2, 1);
        k.r('#fff4b9', 2, H - 7, 3, 3); k.r('#fff4b9', W - 5, H - 7, 3, 3);
      },
      pilar(k) {
        k.r('#00000030', 5, 6, 11, 12); k.r('#8b857a', 3, 4, 10, 12); k.r('#d8d2c4', 3, 0, 10, 12);
        k.r('#eee9de', 4, 0, 3, 12); k.r('#c2bcae', 2, 0, 12, 2); k.r('#a39d90', 2, 13, 12, 3);
      },
      banco(k, W) {
        k.r('#00000030', 2, 9, W, 6);
        k.r('#4a4a4a', 2, 9, 2, 6); k.r('#4a4a4a', W - 4, 9, 2, 6);
        k.r('#7a4a28', 0, 3, W, 3); k.r('#9a6235', 0, 7, W, 3); k.r('#b67a48', 0, 3, W, 1); k.r('#b67a48', 0, 7, W, 1);
      },
      banca(k, W, H) {
        k.r('#00000030', 3, 4, W, H);
        k.r('#2f5e3c', 0, 0, W, H); k.r('#3f7a4c', 1, 1, W - 2, H - 12); k.r('#4f8f5c', 1, 1, W - 2, 2);
        k.r('#e8c63a', 1, H - 13, W - 2, 2);
        k.r('#2f5e3c', 1, H - 11, W - 2, 10);
        ['#e8473c', '#f6f0e0', '#3b7fd6', '#f2c230', '#c35bd6'].forEach((c, s) => k.r(c, 3 + s * 5, H - 9, 4, 6));
      },
      bilheteria(k, W, H) {
        k.r('#00000030', 4, 5, W, H);
        k.r('#24384d', 0, 0, W, H); k.r('#3b5b7a', 1, 1, W - 2, H - 14); k.r('#4d6f90', 1, 1, W - 2, 2);
        for (let s = 6; s < W - 2; s += 8) k.r('#34516e', s, 3, 1, H - 17);
        k.disc('#24384d', W / 2, 15, 8); k.disc('#f4f1e6', W / 2, 15, 7);
        k.r('#222', W / 2, 10, 1, 5); k.r('#222', W / 2, 15, 4, 1); k.r('#c0392b', W / 2 - 1, 14, 2, 2);
        k.r('#2c4560', 1, H - 13, W - 2, 12);
        k.r('#f2c230', 6, H - 12, W - 12, 6); k.txt('BILHETES', W / 2, H - 9, '#24384d', 6);
        for (let s = 6; s < W - 8; s += 14) k.r('#9fd3ff', s, H - 5, 9, 3);
      },
    },
  };

  // ---------------- Praia ----------------
  const SAND = n => n > .5 ? '#e7cf94' : '#e3ca8e';
  T.beach = {
    floor(k, c) {
      const { x, y, i, j, n, row, def } = c;
      const sea = def.sea || 0;
      if (j <= sea) {
        k.r(j <= 1 ? '#2f8fb4' : j === 2 ? '#3fa4c4' : '#57bccc', x, y, 16, 16);
        k.r('#bfeaf0', x + (i * 5 + j * 3) % 10, y + Math.floor(n * 12), 5, 1);
        k.r('#8fd3e0', x + (i * 7 + j) % 12, y + Math.floor(noise(j, i) * 12), 3, 1);
        return;
      }
      if (row) {
        k.r('#f2efe6', x, y, 16, 16);
        for (let s = 0; s < 16; s++) {
          const wave = Math.round(Math.sin((x + s) * Math.PI / 16) * 4);
          k.r('#2b2b2b', x + s, y + 6 + wave, 1, 4);
        }
        if (j === row[0]) { k.r('#bcb6a6', x, y, 16, 2); k.r('#9a9484', x, y + 2, 16, 1); }
        return;
      }
      k.r(SAND(n), x, y, 16, 16);
      specks(k, x, y, i, j, ['#d6b977', '#f3e1ad'], 5);
      if (j === sea + 1) {
        k.r('#cdb47e', x, y, 16, 5); k.r('#f4fbfb', x, y, 16, 2);
        k.r('#f4fbfb', x + (i % 2 ? 3 : 9), y + 2, 4, 1);
      }
      if (n > .95) { k.r('#f6d6c8', x + 6, y + 7, 3, 2); k.r('#e8b4a2', x + 7, y + 8, 1, 1); }
      else if (n < .04) { k.r('#d2b87c', x + 4, y + 5, 2, 3); k.r('#d2b87c', x + 9, y + 9, 2, 3); }
    },
    wall(k, { x, y, j, n, def }) {
      k.r(j <= (def.sea || 0) ? '#3fa4c4' : SAND(n), x, y, 16, 16);
      if (j <= (def.sea || 0)) k.r('#e8f7f9', x, y + 12, 16, 2);
      k.disc('#4b5459', x + 8, y + 9, 8); k.disc('#6f7a80', x + 8, y + 8, 7);
      k.disc('#86929a', x + 6, y + 6, 4); k.r('#b3bec3', x + 4, y + 4, 3, 1);
      if (n > .6) k.r('#5f7d52', x + 9, y + 3, 3, 2);
    },
    props: {
      barco(k, W, H) {
        k.r('#e8f7f9', 0, H - 4, W - 6, 2);
        k.r('#7a2e22', 2, 3, W - 12, H - 7);
        for (let s = 0; s < H - 7; s++) k.r('#7a2e22', W - 10, 3 + s, Math.max(1, 9 - Math.abs(s - (H - 8) / 2) * .8), 1);
        k.r('#c8553d', 3, 4, W - 14, H - 9);
        for (let s = 0; s < H - 9; s++) k.r('#c8553d', W - 11, 4 + s, Math.max(1, 8 - Math.abs(s - (H - 10) / 2) * .8), 1);
        k.r('#f0ece0', 3, 4, W - 14, 2);
        k.r('#a97447', 6, 7, W - 20, H - 15); for (let s = 10; s < H - 8; s += 4) k.r('#8e5f39', 6, s, W - 20, 1);
        k.r('#6e4a2c', 18, 7, 4, H - 15); k.r('#6e4a2c', 34, 7, 4, H - 15);
        k.r('#d8b47a', 24, 2, 2, H - 4);
      },
      quiosque(k, W, H) {
        k.r('#00000030', 4, 5, W, H);
        k.r('#7a4a2a', 0, H - 9, W, 9); k.r('#f6f0e0', 3, H - 7, W - 6, 3);
        k.disc('#6b8f2f', 7, H - 2, 2); k.disc('#6b8f2f', W - 8, H - 2, 2); k.r('#e8473c', W / 2 - 1, H - 7, 2, 3);
        k.r('#9a6f26', -1, -2, W + 2, H - 7); k.r('#d9a441', 0, -1, W, H - 10);
        for (let s = 2; s < W - 1; s += 3) k.r('#c08c30', s, -1, 1, H - 10);
        k.r('#f0c463', 0, -1, W, 2);
        for (let s = 0; s < W; s += 4) k.r('#b07f2a', s, H - 11, 2, 3);
      },
      guardasol(k, W, H, idx) {
        const [a, b] = [['#e8473c', '#f6f0e0'], ['#3b7fd6', '#f6f0e0'], ['#f2c230', '#e8473c'], ['#3fae6a', '#f2c230']][idx % 4];
        k.r(['#3b7fd6', '#e86a8a', '#3fae6a', '#f2c230'][idx % 4], 4, 18, 11, 12); k.r('#ffffff55', 4, 18, 11, 2);
        k.disc('#00000030', 19, 18, 13);
        k.wedges(16, 14, 13, [a, b], 8);
        k.disc('#ffffff40', 12, 10, 2); k.disc('#7a5a3a', 16, 14, 1);
      },
      coqueiro(k) {
        k.disc('#00000028', 11, 14, 9);
        k.r('#6e4b2a', 6, 7, 5, 9); k.r('#8a6239', 6, 7, 3, 9); for (let s = 8; s < 16; s += 3) k.r('#5a3d22', 6, s, 5, 1);
        for (const [dx, dy] of [[1, 0], [-1, 0], [1, -.6], [-1, -.6], [.6, .7], [-.6, .7], [0, -1]])
          for (let s = 0; s < 6; s++) k.r(s % 2 ? '#3f9a4a' : '#2f7d3a', 7 + Math.round(dx * s * 2.2), 4 + Math.round(dy * s * 2.2), 3, 3);
        k.r('#6b4a2a', 6, 5, 2, 2); k.r('#6b4a2a', 9, 6, 2, 2); k.r('#4fb85a', 7, 3, 2, 1);
      },
      castelo(k) {
        k.r('#00000025', 3, 12, 13, 4);
        k.r('#c9a560', 1, 8, 14, 7); k.r('#d8b46e', 1, 3, 4, 10); k.r('#d8b46e', 11, 3, 4, 10); k.r('#e6c785', 6, 5, 4, 8);
        for (const t of [1, 11]) { k.r('#e6c785', t, 2, 1, 1); k.r('#e6c785', t + 2, 2, 1, 1); }
        k.r('#555', 7, 0, 1, 5); k.r('#e8473c', 8, 0, 4, 2); k.r('#a8854a', 7, 10, 2, 4);
      },
      torre(k, W, H) {
        k.r('#00000030', 4, 6, W, H);
        k.r('#d8d2c4', 3, H - 10, 3, 10); k.r('#d8d2c4', W - 6, H - 10, 3, 10);
        k.r('#9a8f7a', 12, H - 8, 8, 8); for (let s = H - 7; s < H; s += 2) k.r('#c9bea5', 12, s, 8, 1);
        k.r('#b8b2a4', 1, 0, W - 2, H - 9);
        for (let s = 0; s < 5; s++) k.r(s % 2 ? '#f2efe6' : '#e0473c', 2, 1 + s * 4, W - 4, 4);
        k.r('#e0473c', 1, H - 11, W - 2, 4); k.txt('SOS', W / 2, H - 9, '#fff', 5);
        k.r('#555', W - 4, -10, 1, 11); k.r('#e0473c', W - 3, -10, 6, 4);
      },
    },
  };

  // ---------------- Cemitério (noite) ----------------
  T.cemetery = {
    floor(k, c) {
      const { x, y, i, j, n, row, col } = c;
      if (row || col) {                   // caminho de pedras irregulares (rejunte escuro, topo claro)
        k.r('#3a362e', x, y, 16, 16);
        for (let r = 0; r < 4; r++) for (let q = -1; q < 4; q++) {
          const sx = x + q * 5 + (r % 2 ? 2 : 0) + Math.floor(noise(i * 4 + q, j * 4 + r) * 2), sy = y + r * 4;
          const w = 4 + (noise(q + i, r + j) > .6 ? 1 : 0), c = noise(i + q * 3, j + r * 5);
          const x0 = Math.max(x, sx), x1 = Math.min(x + 16, sx + w);
          if (x1 - x0 < 1) continue;
          k.r(c > .66 ? '#6a6456' : c > .33 ? '#615b4e' : '#575246', x0, sy, x1 - x0, 3);
          k.r('#7a7464', x0, sy, x1 - x0, 1);
          if (c > .85) k.r('#4f6b48', x0, sy + 2, 1, 1);           // musgo entre as pedras
        }
        return;
      }
      k.r(n > .5 ? '#2c3f33' : '#29392f', x, y, 16, 16);
      for (let s = 0; s < 4; s++) k.r('#3a5240', x + Math.floor(noise(i + s, j * 2) * 15), y + Math.floor(noise(j + s * 2, i) * 13), 1, 3);
      if (n > .96) { k.r('#9b6fd6', x + 5, y + 6, 2, 2); k.r('#e0d070', x + 10, y + 9, 2, 2); }
      else if (n > .88) k.r('#c8d0e012', x, y + 4, 16, 8);
    },
    wall(k, { x, y, n }) {
      k.r('#3d3c45', x, y, 16, 16);
      k.r('#5c5b66', x + 1, y + 1, 6, 5); k.r('#5c5b66', x + 8, y + 1, 7, 5);
      k.r('#56555f', x + 1, y + 7, 4, 5); k.r('#56555f', x + 6, y + 7, 9, 5);
      k.r('#787682', x, y, 16, 1); k.r('#2a2930', x, y + 13, 16, 3);
      if (n > .6) k.r('#4f6b48', x + Math.floor(n * 10), y, 4, 2);
    },
    props: {
      lapide(k, W, H, idx) {
        k.r('#00000045', 4, 12, 12, 3);
        if (idx % 3 === 1) {
          k.r('#4f4d58', 6, 1, 5, 14); k.r('#8d8b96', 7, 0, 3, 13); k.r('#4f4d58', 3, 3, 11, 4); k.r('#8d8b96', 4, 3, 9, 3);
        } else {
          k.r('#4f4d58', 3, 2, 10, 13); k.r('#8d8b96', 4, 2, 8, 9); k.r('#8d8b96', 5, 1, 6, 1); k.r('#a9a7b2', 4, 2, 8, 1);
          k.r('#6a6873', 4, 11, 8, 3); k.r('#5a5862', 7, 4, 2, 6); k.r('#5a5862', 5, 6, 6, 1);
        }
        if (idx % 2) {                    // flores e uma vela acesa (a luz vem de GLOW.lapide)
          k.r('#c9475a', 3, 14, 2, 1);
          k.r('#ffd36b33', 11, 9, 3, 3); k.r('#e8e2c8', 12, 11, 1, 4); k.r('#ffd36b', 12, 10, 1, 1);
        }
      },
      tumulo(k, W) {
        k.r('#00000045', 3, 5, W, 12);
        k.r('#4f4d58', 1, 2, W - 2, 13); k.r('#7d7b86', 2, 2, W - 4, 9); k.r('#9a98a3', 2, 2, W - 4, 1);
        k.r('#5f5d68', W / 2 - 1, 3, 3, 7); k.r('#5f5d68', W / 2 - 4, 5, 9, 2);
        k.r('#5c5a64', 2, 11, W - 4, 4);
        k.r('#ffd36b22', 1, -1, 8, 8); k.r('#e8e2c8', 4, 3, 2, 4); k.r('#ffd36b', 4, 1, 2, 2);
      },
      capela(k, W, H) {
        k.r('#00000045', 5, 6, W, H);
        k.r('#26232f', 0, 0, W, H - 14); k.r('#4a4560', 2, 2, W / 2 - 2, H - 18); k.r('#3e3a4c', W / 2, 2, W / 2 - 2, H - 18);
        for (let s = 6; s < H - 16; s += 5) k.r('#00000025', 2, s, W - 4, 1);
        k.r('#55545e', W / 2 - 8, -2, 16, 16); k.r('#6d6c78', W / 2 - 7, -1, 14, 2);
        k.r('#c9c4b0', W / 2 - 1, -14, 2, 12); k.r('#c9c4b0', W / 2 - 4, -11, 8, 2);
        k.r('#55545e', 0, H - 14, W, 14); k.r('#6d6c78', 0, H - 14, W, 1);
        k.r('#1d1a24', W / 2 - 8, H - 12, 16, 12); k.r('#1d1a24', W / 2 - 6, H - 14, 12, 2);
        k.r('#3a2d28', W / 2 - 1, H - 12, 2, 12);
        for (const wx of [14, W - 22]) { k.r('#ffd36b18', wx - 3, H - 14, 14, 14); k.r('#8e5bc2', wx, H - 11, 8, 8); k.r('#c25b7a', wx + 4, H - 11, 4, 4); k.r('#2a2830', wx + 3, H - 11, 1, 8); }
        k.r('#6a6873', W / 2 - 12, H - 1, 24, 2);
      },
      cripta(k, W, H) {
        k.r('#00000045', 5, 6, W, H);
        k.r('#2e2b38', 0, 0, W, H - 12); k.r('#45414f', 2, 2, W - 4, H - 16); k.r('#55515f', 2, 2, W - 4, 2);
        for (let s = 8; s < W - 4; s += 10) k.r('#3a3644', s, 4, 2, H - 20);
        k.r('#5c5a64', 0, H - 12, W, 12); k.r('#787682', 0, H - 12, W, 1);
        for (let s = 6; s < W; s += 16) k.r('#8d8b96', s, H - 11, 4, 11);
        k.r('#141219', W / 2 - 7, H - 10, 14, 10); k.r('#2a2632', W / 2 - 6, H - 9, 5, 9); k.r('#2a2632', W / 2 + 1, H - 9, 5, 9);
        k.r('#b8b6c2', W / 2 - 14, 4, 28, 9); k.txt('R.I.P.', W / 2, 8.5, '#2e2b38', 7);
      },
      anjo(k, W, H) {
        k.r('#00000045', 6, 8, W - 4, H - 6);
        k.r('#4f4d58', 3, 12, W - 6, H - 12); k.r('#7d7b86', 4, 12, W - 8, H - 18); k.r('#5f5d68', 4, H - 6, W - 8, 6);
        k.r('#a3a1ae', 4, 2, 8, 12); k.r('#a3a1ae', W - 12, 2, 8, 12); k.r('#c9c7d2', 5, 2, 6, 2); k.r('#c9c7d2', W - 11, 2, 6, 2);
        k.r('#b8b6c2', W / 2 - 4, 1, 8, 17); k.r('#d2d0da', W / 2 - 4, 1, 3, 17);
        k.disc('#c9c7d2', W / 2, -1, 3); k.r('#e8d77a', W / 2 - 4, -6, 8, 1);
      },
      arvore(k) {
        k.disc('#00000035', 9, 14, 6);
        k.r('#3a2d28', 6, 5, 4, 11); k.r('#4a3a33', 6, 5, 2, 11);
        k.r('#4a3a33', 2, 3, 5, 2); k.r('#4a3a33', 1, -1, 2, 5); k.r('#4a3a33', 9, 2, 5, 2); k.r('#4a3a33', 13, -3, 2, 6);
        k.r('#4a3a33', 7, -5, 2, 10); k.r('#4a3a33', 5, -7, 2, 3); k.r('#4a3a33', 9, -8, 1, 4);
        k.r('#15151d', 12, -5, 4, 2); k.r('#15151d', 13, -6, 2, 1); k.r('#e8c63a', 15, -5, 1, 1);
      },
      abobora(k) {
        k.r('#ffb84220', -3, -1, 22, 18);
        k.disc('#a0521c', 8, 10, 6); k.disc('#e07b28', 8, 9, 6);
        k.r('#b85f1e', 5, 4, 1, 11); k.r('#b85f1e', 11, 4, 1, 11); k.r('#4f6b28', 7, 1, 2, 3);
        k.r('#ffd36b', 5, 8, 2, 2); k.r('#ffd36b', 10, 8, 2, 2); k.r('#ffd36b', 6, 12, 5, 1); k.r('#ffd36b', 7, 11, 1, 1);
      },
    },
  };

  // ---------------- Porto ----------------
  T.port = {
    floor(k, c) {
      const { x, y, i, j, n, row } = c;
      if (row) {
        k.r(n > .5 ? '#4a4e55' : '#474b52', x, y, 16, 16);
        specks(k, x, y, i, j, ['#5a5e65', '#3c4046'], 4);
        if (j === row[0]) k.r('#d8dadc', x, y, 16, 1);
        if (j === row[1]) k.r('#d8dadc', x, y + 15, 16, 1);
        if (j === row[0] && i % 2 === 0) k.r('#e6c02c', x + 2, y + 15, 12, 2);
        return;
      }
      k.r(n > .5 ? '#8e9296' : '#8a8e92', x, y, 16, 16);
      if (i % 3 === 0) k.r('#777b80', x, y, 1, 16);
      if (j % 3 === 0) k.r('#777b80', x, y, 16, 1);
      specks(k, x, y, i, j, ['#9a9ea2', '#7f8388'], 3);
      if (n > .92) { k.r('#6d7176', x + 4, y + 6, 7, 4); k.r('#6d7176', x + 6, y + 5, 3, 6); }
    },
    wall(k, { x, y, j }) {
      k.r('#7d7a72', x, y, 16, 16); k.r('#b9b5aa', x, y, 16, 11); k.r('#e6c02c', x, y, 16, 3);
      for (let s = 0; s < 4; s++) k.r('#2a2a2a', x + s * 4 + (j % 2) * 2, y, 2, 3);
      k.r('#8c887e', x, y + 11, 16, 5); k.r('#a39f94', x, y + 11, 16, 1);
    },
    props: {
      conteiner(k, W, H, idx) {
        const c = ['#c4422f', '#2f6fb0', '#3f8a4c', '#e08a2c', '#7a4aa0', '#2a8f94'][idx % 6];
        k.r('#00000038', 4, 5, W, H);
        k.r(dk(c, .55), 0, 0, W, H);
        k.r(c, 1, 1, W - 2, H - 7); k.r(dk(c, 1.25), 1, 1, W - 2, 1);
        if (W >= H) for (let s = 3; s < W - 2; s += 3) k.r(dk(c, .8), s, 2, 1, H - 9);
        else for (let s = 3; s < H - 7; s += 3) k.r(dk(c, .8), 2, s, W - 4, 1);
        for (const [cx, cy] of [[1, 1], [W - 3, 1], [1, H - 9], [W - 3, H - 9]]) k.r('#2a2a2a', cx, cy, 2, 2);
        k.r(dk(c, .75), 1, H - 6, W - 2, 5);
        for (let s = 4; s < W - 3; s += W >= H ? 12 : 8) k.r('#d8d8d8', s, H - 5, 1, 3);
        if (W >= H && W >= 64) { k.r('#f2f2f2', W / 2 - 12, (H - 7) / 2 - 2, 24, 6); k.txt('PIXEL', W / 2, (H - 7) / 2 + 1, dk(c, .6), 5); }
      },
      guindaste(k, W, H) {
        k.r('#00000035', 5, 6, W, H);
        k.r('#c99a1e', 6, 4, W - 12, 5); k.r('#c99a1e', 6, H - 14, W - 12, 5);
        for (let s = 0; s < W - 16; s += 2) { k.r('#b8891a', 8 + s, 9 + Math.floor(s * (H - 24) / (W - 16)), 2, 2); k.r('#b8891a', 8 + s, H - 16 - Math.floor(s * (H - 24) / (W - 16)), 2, 2); }
        for (const [lx, ly] of [[1, 1], [W - 12, 1], [1, H - 17], [W - 12, H - 17]]) {
          k.r('#3a3a3a', lx, ly, 11, 11); k.r('#e8b628', lx + 1, ly + 1, 9, 9);
          for (let s = 0; s < 3; s++) k.r('#2a2a2a', lx + 2 + s * 3, ly + 1, 1, 9);
        }
        k.r('#3a3a3a', W / 2 - 8, 13, 16, 14); k.r('#e8b628', W / 2 - 7, 14, 14, 9); k.r('#9fd3ff', W / 2 - 5, 16, 10, 4);
        k.r('#222', W / 2 - 1, 27, 2, 9); k.r('#555', W / 2 - 3, 36, 6, 3);
        k.r('#e8b628', 1, H - 7, W - 2, 6); k.r('#c99a1e', 1, H - 2, W - 2, 1);
      },
      caixas(k, W) {
        for (let b = 0; b < W; b += 16) {
          k.r('#00000033', b + 3, 4, 15, 13);
          k.r('#6e4a24', b, 1, 16, 15); k.r('#b07a3e', b + 1, 1, 14, 11); k.r('#c98f50', b + 1, 1, 14, 1);
          for (let t = 0; t < 10; t++) { k.r('#7a5025', b + 2 + t, 2 + t, 2, 1); k.r('#7a5025', b + 12 - t, 2 + t, 2, 1); }
          k.r('#8a5a2e', b + 1, 12, 14, 3);
        }
      },
      tambores(k, W, H, idx) {
        for (let b = 0; b < W; b += 16) {
          const c = (idx + b / 16) % 2 ? '#a8342a' : '#2f5f9a';
          k.disc('#00000033', b + 9, 11, 7); k.disc(dk(c, .65), b + 8, 9, 7); k.disc(c, b + 8, 8, 6);
          k.disc(dk(c, .85), b + 8, 8, 3); k.r('#c9c9c9', b + 10, 5, 2, 2);
        }
      },
    },
  };

  // ---------------- Parque de diversões ----------------
  const FUN = ['#e8473c', '#3b7fd6', '#f2c230', '#3fae6a', '#c35bd6'];
  T.park = {
    floor(k, c) {
      const { x, y, i, j, n, row, col } = c;
      if (row || col) {
        k.r(n > .5 ? '#c46a4e' : '#bf654a', x, y, 16, 16);
        for (let b = 0; b < 4; b++) k.r('#a65842', x, y + b * 4, 16, 1);
        for (let b = 0; b < 4; b++) k.r('#a65842', x + ((b + i) % 2 ? 4 : 12), y + b * 4, 1, 4);
        return;
      }
      k.r((i + j) % 2 ? '#e2cfa8' : '#dcc79f', x, y, 16, 16);
      k.r('#c7b18a', x, y, 16, 1); k.r('#c7b18a', x, y, 1, 16); k.r('#d2bd95', x + 8, y + 1, 1, 15);
      for (let s = 0; s < 3; s++) if (noise(i + s, j) > .55) k.r(FUN[(i + j + s) % 5], x + Math.floor(noise(i, j + s) * 14), y + Math.floor(noise(j, i + s) * 14), 1, 1);
      if (n > .95) { k.r('#fff6d0', x + 5, y + 7, 2, 2); k.r('#fff6d0', x + 9, y + 10, 2, 1); }
    },
    wall(k, { x, y, n }) {
      k.r('#2a5c30', x, y, 16, 16);
      k.disc('#3f8a46', x + 4, y + 6, 5); k.disc('#3f8a46', x + 11, y + 6, 5);
      k.disc('#55a35a', x + 4, y + 4, 2); k.disc('#55a35a', x + 11, y + 4, 2);
      k.r('#244f2a', x, y + 12, 16, 4);
      if (n > .5) { k.r('#f2c230', x + 3, y + 3, 1, 1); k.r('#e86a8a', x + 11, y + 7, 1, 1); }
    },
    props: {
      carrossel(k, W, H) {
        const cx = W / 2, cy = H / 2;
        k.disc('#00000035', cx + 3, cy + 4, W / 2 - 2);
        k.disc('#a8742a', cx, cy, W / 2 - 1);
        k.wedges(cx, cy, W / 2 - 4, ['#e8473c', '#f6f0e0'], 12);
        for (let a = 0; a < 16; a++) {
          const t = a / 16 * 2 * Math.PI;
          k.disc(a % 2 ? '#f2c230' : '#fff6a8', Math.round(cx + Math.cos(t) * (W / 2 - 3)), Math.round(cy + Math.sin(t) * (H / 2 - 3)), 1);
        }
        k.disc('#c9962a', cx, cy, 6); k.disc('#f2c230', cx, cy, 4); k.disc('#fff6a8', cx - 1, cy - 1, 1);
        k.r('#444', cx, cy - 14, 1, 12); k.r('#3b7fd6', cx + 1, cy - 14, 7, 4);
      },
      roda(k, W, H) {
        const cx = W / 2, cy = 6, R = 26;
        k.r('#00000035', 4, H - 10, W, 12);
        k.r('#5b5f6a', 0, H - 14, W, 14); k.r('#787d89', 0, H - 14, W, 2); k.r('#43464f', 0, H - 2, W, 2);
        for (let s = 0; s < 20; s++) { k.r('#8b909b', cx - 22 + s, cy + 2 + s * 1.6, 3, 2); k.r('#8b909b', cx + 20 - s, cy + 2 + s * 1.6, 3, 2); }
        for (let a = 0; a < 8; a++) {
          const t = a / 8 * 2 * Math.PI;
          for (let s = 4; s < R; s += 2) k.r('#c9ccd4', Math.round(cx + Math.cos(t) * s), Math.round(cy + Math.sin(t) * s), 1, 1);
        }
        for (let a = 0; a < 72; a++) {
          const t = a / 72 * 2 * Math.PI;
          k.r('#e8ebf0', Math.round(cx + Math.cos(t) * R), Math.round(cy + Math.sin(t) * R), 2, 2);
        }
        for (let a = 0; a < 8; a++) {
          const t = a / 8 * 2 * Math.PI + .2, gx = Math.round(cx + Math.cos(t) * R), gy = Math.round(cy + Math.sin(t) * R);
          k.r('#2a2a2a', gx - 4, gy, 8, 7); k.r(FUN[a % 5], gx - 3, gy + 1, 6, 5); k.r('#ffffff66', gx - 3, gy + 1, 6, 1);
        }
        k.disc('#555', cx, cy, 4); k.disc('#f2c230', cx, cy, 2);
        k.r('#f2c230', W / 2 - 20, H - 11, 40, 7); k.txt('RODA-GIGANTE', W / 2, H - 7.5, '#5b2a14', 5);
      },
      tenda(k, W, H) {
        k.r('#00000035', 5, 6, W, H);
        for (let s = 0; s < W; s += 8) k.r((s / 8) % 2 ? '#f6f0e0' : '#e8473c', s, 4, 8, H - 12);
        for (let s = 0; s < W; s += 8) k.r((s / 8) % 2 ? '#d9d2c0' : '#b8352c', s, 4, 8, 3);
        for (let s = 0; s < W; s += 8) k.disc('#f2c230', s + 4, H - 8, 4);
        k.r('#e8473c', W / 2 - 12, -2, 24, 8); k.r('#f6f0e0', W / 2 - 4, -2, 8, 8);
        k.r('#444', W / 2, -12, 1, 12); k.r('#3b7fd6', W / 2 + 1, -12, 8, 4);
        k.r('#2a1a1a', W / 2 - 7, H - 14, 14, 14); k.r('#4a2a2a', W / 2 - 5, H - 12, 10, 12);
        k.r('#f2c230', W / 2 - 18, 10, 36, 9); k.txt('CIRCO', W / 2, 14.5, '#8a1f1a', 7);
      },
      barraca(k, W, H, idx) {
        const c = FUN[idx % 5];
        k.r('#00000033', 4, 5, W, H);
        k.r('#8a5a2e', 0, H - 12, W, 12); k.r('#a8743f', 0, H - 12, W, 2);
        k.r('#fff6d0', 6, H - 9, W - 12, 7); k.txt(['PIPOCA', 'DOCES', 'TIRO', 'PESCA', 'SORVETE'][idx % 5], W / 2, H - 5.5, '#5b2a14', 5);
        for (let s = 0; s < W; s += 6) k.r((s / 6) % 2 ? '#f6f0e0' : c, s, 0, 6, H - 14);
        for (let s = 0; s < W; s += 6) k.disc((s / 6) % 2 ? '#f6f0e0' : c, s + 3, H - 14, 3);
        k.r('#ffffff40', 0, 0, W, 2);
      },
      xicara(k, W, H, idx) {
        const c = FUN[(idx + 2) % 5];
        k.disc('#00000030', W / 2 + 2, H / 2 + 3, 14);
        k.disc('#d8d2c4', W / 2, H / 2, 14); k.disc('#eee9de', W / 2 - 1, H / 2 - 1, 12);
        k.r(c, W / 2 + 8, H / 2 - 3, 6, 5); k.r('#eee9de', W / 2 + 10, H / 2 - 2, 2, 3);
        k.disc(dk(c, .7), W / 2, H / 2, 10); k.disc(c, W / 2, H / 2 - 1, 9); k.disc(dk(c, .6), W / 2, H / 2, 6);
        k.r('#ffffff60', W / 2 - 6, H / 2 - 7, 4, 2);
      },
      balao(k) {
        k.r('#00000030', 4, 13, 10, 3);
        k.r('#8a5a2e', 3, 9, 10, 6); k.r('#a8743f', 3, 9, 10, 1); k.r('#333', 4, 15, 2, 1); k.r('#333', 10, 15, 2, 1);
        for (const [bx, by] of [[4, 1], [10, 0], [7, -5], [13, -4]]) k.r('#dddddd', bx, by + 3, 1, 9 - by);
        [[4, 1, '#e8473c'], [10, 0, '#3b7fd6'], [7, -5, '#f2c230'], [13, -4, '#3fae6a']].forEach(([bx, by, c]) => {
          k.disc(c, bx, by, 3); k.r('#ffffffaa', bx - 1, by - 2, 1, 1);
        });
      },
      lixeira(k) {
        k.disc('#00000030', 9, 11, 6);
        k.disc('#1d5a33', 8, 9, 6); k.disc('#3fae6a', 8, 8, 5); k.disc('#2e7d4a', 8, 8, 3); k.r('#eee', 7, 7, 3, 2);
      },
    },
  };

  // pássaros e bichos de cada lugar (ambiente.js desenha)
  const fauna = { west: 'corvo', station: 'pombo', beach: 'gaivota', cemetery: 'corvo', port: 'gaivota', park: 'pardal' };

  // Clima de cada lugar (visuals.js): cor e força da sombra geral, cor das luzes e das partículas no ar.
  const LOOK = {
    west: { dark: 'rgba(70,28,8,0.18)', light: '255,170,90', mote: '235,200,140', sun: '255,200,120' },     // fim de tarde
    station: { dark: 'rgba(12,14,34,0.26)', light: '255,214,140', mote: '225,225,235' },
    beach: { dark: 'rgba(0,40,70,0.05)', light: '255,236,170', mote: '255,255,255' },     // sol a pino
    cemetery: { dark: 'rgba(8,14,44,0.66)', light: '255,176,72', mote: '170,255,140' },  // noite de lua azulada, velas quentes e vaga-lumes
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
    tumulo: () => [[5, 2, 34]], lapide: (W, H, idx) => idx % 2 ? [[12, 12, 26]] : [], abobora: () => [[8, 10, 40]], cripta: (W, H) => [[W / 2, H - 4, 36]],
    capela: (W, H) => [[18, H - 7, 40], [W - 18, H - 7, 40], [W / 2, H - 4, 36]],
    guindaste: (W) => [[W / 2, 18, 46]],
    carrossel: (W, H) => [[W / 2, H / 2, 70]], roda: (W) => [[W / 2, 6, 56]], tenda: (W, H) => [[W / 2, H - 6, 44]],
    barraca: (W, H) => [[W / 2, H - 6, 36]],
  };
  const look = theme => LOOK[theme] || null;
  const lights = def => {
    const out = [];
    for (const [idx, [i, j, w, h, kind]] of (def.props || []).entries()) for (const [dx, dy, r] of GLOW[kind] ? GLOW[kind](w * 16, h * 16, idx) : [])
      out.push({ x: i * 16 + dx, y: j * 16 + dy - 6, r, ph: noise(i + dx, j + dy) * 10 });
    return out;
  };

  // Pinta o mapa inteiro. Retorna false se o tema não for daqui (fazenda e cidade ficam com ambiente.js).
  function paint(g, def, grid) {
    const th = T[def.theme];
    if (!th) return false;
    const k = kit(g), lanes = def.lanes || { rows: [], cols: [] };
    const intact = (def.props || []).filter(([i, j, w, h]) => grid.slice(j, j + h).every(row => row.slice(i, i + w) === '#'.repeat(w)));
    const under = new Set();
    for (const [i, j, w, h] of intact) for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) under.add(a + ',' + b);
    grid.forEach((line, j) => [...line].forEach((tile, i) => {
      const c = { x: i * 16, y: j * 16, i, j, n: noise(i, j), def,
        row: lanes.rows.find(([a, b]) => j >= a && j <= b), col: lanes.cols.find(([a, b]) => i >= a && i <= b) };
      const border = !i || !j || i === line.length - 1 || j === grid.length - 1;
      if (tile === '#' && (border || !under.has(i + ',' + j))) { th.wall(k, c); return; }
      th.floor(k, c);
      if (grid[j - 1]?.[i] === '#' && !under.has(i + ',' + (j - 1))) k.r('#0a102440', c.x, c.y, 16, 4);
    }));
    // de cima para baixo: o que está mais embaixo fica na frente
    const order = (def.props || []).map((p, idx) => [p, idx]).filter(([p]) => intact.includes(p)).sort(([a], [b]) => a[1] + a[3] - b[1] - b[3]);
    for (const [[i, j, w, h, kind], idx] of order) {
      const draw = th.props[kind];
      if (!draw) continue;
      g.save(); g.translate(i * 16, j * 16);
      draw(k, w * 16, h * 16, idx, noise(i, j));
      g.restore();
    }
    return true;
  }
  const kinds = theme => T[theme] ? Object.keys(T[theme].props) : null;
  return { paint, fauna, kinds, look, lights };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Temas;
