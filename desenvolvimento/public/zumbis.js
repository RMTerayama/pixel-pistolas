// Pixel Pistolas — zumbis da horda no estilo v3 (volume em 5 tons, como os personagens). Só o desenho:
// skins.js guarda em cache, espelha e acende os olhos. Grades puras (rodam no Node).
//   desenha(kind, v, quadro, so) -> grade { w, h, px, reg, det, eyes }
//   kind: 0 Zumbi, 1 Corredor, 2 Brutamontes; v (0-3) varia roupa e cabelo
//   quadro: 0 parado, 1-8 andando, 9 mordendo (boca aberta), 10 mordendo (boca fechada)
(() => {
  const node = typeof window === 'undefined';
  const HD = node ? require('./hd2d') : window.HD2D, V = node ? require('./volume') : window.Volume;
  const { tons } = HD, { clareia, tras, elip, caps, uniao, corta, osso, tela } = V;
  const GW = 33, GH = 54, BW = 45, BH = 66, PASSOS = 8, MORDE = [9, 10];
  const PRETO = '#1c0c1e', DENTE = '#fff3c4', DENTE2 = '#cdb27a', BOCA = '#4a0f22', LINGUA = '#e8607a', SANGUE = '#a01c34', SANGUE2 = '#64102a';
  const onda = (x, y) => Math.sin(x * 0.9 + Math.sin(y * 0.7) * 2) * Math.sin(y * 0.8 + x * 0.3) > 0.62 ? -0.3 : 0;   // manchas na pele

  // so = desenha só um pedaço ('cabeca', 'tronco' ou 'pernas'): o zumbi desmonta ao morrer (queda.js)
  function comeco(W, H, so) {
    const t = tela(W, H); t.slot('z');
    if (so) {
      let vale = false;
      for (const k of ['part', 'p', 'fila', 'sobre']) { const f = t[k]; t[k] = (...a) => { if (vale) f(...a); }; }
      t.pedaco = nome => { vale = nome === so; };
    } else t.pedaco = () => {};
    t.fim = eyes => ({ w: W, h: H, px: t.slots.get('z').px, reg: new Int16Array(W * H), det: new Uint8Array(W * H).fill(1), eyes: so && so !== 'cabeca' ? undefined : eyes });
    return t;
  }
  // mão em garra na ponta do braço: palma e três dedos
  function garra(t, x, y, r, dir, abre, s = 1) {
    for (const a of [-abre, 0, abre]) t.part(caps(x, y, 1.3 * s, x + dir * 3.9 * s * Math.cos(a), y + 3.9 * s * Math.sin(a), 0.85 * s), r);
    t.part(elip(x, y, 2.7 * s, 2.5 * s), r);
  }
  // pé descalço ou sapato velho no fim da perna
  function pe(t, x, y, giro, r, sapato, s = 1) {
    const c = Math.cos(giro), n = Math.sin(giro), q = (a, b) => [x + (a * c - b * n) * s, y + (a * n + b * c) * s];
    t.part(uniao(caps(...q(-1.2, 1.4), 2.4 * s, ...q(1.4, 2), 2.4 * s), caps(...q(1.4, 2.2), 2.2 * s, ...q(4.6, 2.8), 1.9 * s)), r);
    if (sapato) { t.part(caps(...q(-2.4, 4), 1.2 * s, ...q(5.6, 4), 1.2 * s), tons('#4a3a44')); t.p(...q(2, 0.6), DENTE2); }
    else for (const a of [3.4, 5]) t.p(...q(a, 2.6), r[0]);
  }

  // ---------- Zumbi: arrasta os pés com os braços esticados, um olho maior que o outro e a língua de fora
  function zumbi(v, quadro, so) {
    const t = comeco(GW, GH, so), { part, p, fila, sobre, pedaco } = t;
    const morde = MORDE.includes(quadro), abre = quadro === 9, i = quadro >= 1 && quadro <= PASSOS ? quadro - 1 : -1, w = i / PASSOS * Math.PI * 2;
    const pele = tons('#8cc152'), roupa = tons(['#4a7ac8', '#b0683a', '#8a56b0', '#c8485a'][v]), calca = tons(['#54608e', '#6a5a4a', '#4e6a5a', '#5a4a68'][v]);
    const cab = tons(['#5a3a6e', '#6e4426', '#2e4a4a', '#8a8a94'][v], { l: 0.2, h: 0.4 }), camisa = tons('#d8d0bc');
    const anda = i >= 0, bal = anda ? Math.sin(w) : 0, by = anda ? Math.abs(Math.cos(w)) * 1.4 - 0.4 : 0, lean = morde ? 3 : 1 + bal * 0.7;
    const bx = 13.5, bacia = 39 + by, px = 13.5 + lean * 0.5, py = 31 + by, cx = 15 + lean, cy = 16.5 + by + (anda ? Math.cos(w * 2) * 0.5 : 0);
    // pernas: a de trás arrasta (quase não sai do chão)
    const perna = (tr, fase, hx) => {
      const s = anda ? Math.sin(w + fase) : 0, dx = anda ? Math.cos(w + fase) * 5 : tr ? -3.6 : 3.4, alt = Math.max(0, s) * (tr ? 1.2 : 3);
      const [kx, ky, fx, fy] = osso(hx, bacia, bx + dx, 48.4 - alt, 6.6, 6.4, 1), c = tr ? tras(calca) : calca, m = tr ? tras(pele) : pele;
      part(caps(kx, ky, 2.5, fx, fy, 2), m);                                                    // canela de fora
      part(uniao(caps(hx, bacia, 4, kx, ky, 3.5), corta(caps(kx, ky, 3.4, fx, fy - 2, 3), (x, y) => y < fy - 2.4 + (Math.round(x) % 2 ? 1.4 : 0))), c, { d: tr ? 0 : 0.14 });
      if (!tr) { p(kx - 1, ky, pele[3]); p(kx, ky, pele[2]); p(kx + 1, ky + 1, pele[1]); p(kx, ky + 1, pele[1]); }   // rasgo no joelho
      pe(t, fx, fy, alt * 0.12, tr ? tras(pele) : tons('#a06a44'), !tr);                       // perdeu um sapato
    };
    // braço esticado para a frente
    const braco = (tr, sy, alvoY) => {
      const c = tr ? tras(roupa) : roupa, m = tr ? tras(pele) : pele, sx = px + (tr ? 3 : -1), ax = morde ? 27.5 : 26 + bal * (tr ? -1 : 1);
      const [ex, ey, mx, my] = osso(sx, sy, ax, alvoY, 7, 7.4, -1);
      part(caps(ex, ey, 2.6, mx, my, 2), m, { textura: onda });
      if (!tr) { p(ex + 3, ey - 1, SANGUE); p(ex + 4, ey, SANGUE2); }
      garra(t, mx, my, m, 1, abre ? 0.85 : 0.55);
      part(corta(caps(sx, sy, 3.7, ex, ey, 3.3), (x, y) => x < ex + 0.5 + (Math.round(y) % 2 ? 1.4 : 0)), c, { d: tr ? 0.1 : 0.04 });   // manga rasgada
    };
    pedaco('tronco');
    braco(true, py - 3, py - 4.5 + (abre ? -3 : 0));
    pedaco('pernas');
    perna(true, Math.PI, bx + 2);
    perna(false, 0, bx - 1.2);
    pedaco('tronco');
    // tronco: jaqueta aberta em cima de camiseta suja, barra esfarrapada
    const corpo = corta(uniao(elip(px, py, 7.6, 7.4, 2.6), elip(bx + 0.4, bacia - 3, 6.8, 4.4, 2.6)), (x, y) => y < bacia + 0.6 - (Math.round(x + 60) % 3 === 0 ? 1.6 : 0));
    part(corpo, camisa);
    for (const [a, b] of [[3, 0], [4, 1], [3, 1], [4, 2], [2, 3], [3, 4]]) sobre(px + a, py + b, a + b > 4 ? SANGUE2 : SANGUE);
    part(corta(corpo, (x, y) => x < px + 0.6 + (y - py) * 0.12 || x > px + 6), roupa, { dobras: [[px - 5, py + 3, px - 1, py + 1.6, 0.35], [px - 5, py - 2, px - 2, py - 1, 0.25]] });
    if (v === 1) { part(caps(px + 2.8, py - 6, 1, px + 3.4, py + 1, 1.5), tons('#e8b83a')); }         // gravata de escritório
    if (v === 2) { sobre(px - 4, py + 4, '#ffd45a'); sobre(px - 3, py + 4, '#ffd45a'); }
    p(px - 4, py + 6, pele[2]); p(px - 3, py + 6, pele[1]); p(px - 4, py + 7, pele[1]);
    pedaco('cabeca');
    // cabeça
    part(caps(cx - 1, cy + 6, 2.6, px + 1, py - 6, 3), pele, { d: -0.35 });
    const cranio = uniao(elip(cx - 0.4, cy - 1.2, 9, 8.6, 2.15), elip(cx + 1.6, cy + 1.6, 7.4, 6.6, 2.2));
    if (v === 0 || v === 3) part(uniao(elip(cx - 5, cy + 1, 6, 7), caps(cx - 7, cy + 4, 3.4, cx - 8.4, cy + (v === 3 ? 13 : 8) + bal, 1.4)), cab, { textura: (x, y) => Math.sin(x * 2 + y * 0.3) > 0.5 ? -0.3 : 0 });
    const queixo = abre ? 4.4 : morde ? 0.4 : 2.4;                                               // a mandíbula despenca
    part(uniao(elip(cx + 2.6, cy + 6 + queixo * 0.7, 5, 3.2, 2.3), caps(cx - 1.4, cy + 3, 2.6, cx, cy + 5.6 + queixo * 0.6, 2.6)), pele, { d: -0.08 });
    part(cranio, pele, { textura: onda, th: [-0.2, 0.12, 0.7, 0.95] });
    // boca
    const X = Math.round(cx), Y = Math.round(cy), fundo = Math.round(queixo);
    for (let j = 0; j <= fundo; j++) fila(X, X + 7, Y + 6 + j, j > 2 ? SANGUE2 : BOCA);
    for (const a of [0, 2, 3, 6]) p(X + a, Y + 6, a === 3 ? DENTE2 : DENTE);
    if (fundo > 0) for (const a of [1, 4, 5]) p(X + a, Y + 6 + fundo, DENTE);
    if (!morde) { part(caps(X + 4.6, Y + 8, 1.2, X + 5.6 + bal * 0.6, Y + 11, 1.2), tons(LINGUA)); }
    // cabelo ralo, cérebro à mostra (1) ou moicano caído (2)
    const tufo = pts => part(uniao(...pts.map(([a, b, c, d, r]) => caps(cx + a, cy + b, r, cx + c, cy + d + bal * 0.4, 0.7))), cab, { d: 0.08 });
    if (v === 0) { part(corta(elip(cx - 0.8, cy - 1.8, 9.6, 8.8, 2.1), (x, y) => y < cy - 5 - (x - cx) * 0.25 + (Math.round(x + 60) % 3 ? 0 : 1.6)), cab); tufo([[2, -8, 6, -12, 1.6], [-3, -9, -5, -13, 1.6], [0, -9, 1, -13.4, 1.6]]); }
    if (v === 1) {
      const m = tons('#f08aa0'); part(corta(elip(cx - 1, cy - 3, 8, 8.8, 2.1), (x, y) => y < cy - 5), m, { textura: (x, y) => Math.sin(x * 1.5 + Math.sin(y * 1.6) * 1.6) > 0.45 ? -0.5 : 0 });
      fila(X - 8, X + 7, Y - 5, DENTE2); for (let a = -8; a < 8; a += 3) p(X + a, Y - 6, DENTE);
    }
    if (v === 2) tufo([[-6, -6, -9, -9, 2], [-3, -8, -6, -13, 2.2], [1, -8.6, -1, -14, 2.2], [5, -7.4, 5, -12.6, 2]]);
    if (v === 3) part(corta(elip(cx - 1, cy - 1.8, 9.6, 9, 2.1), (x, y) => y < cy - 6 || x < cx - 5 - (y - cy) * 0.2), cab, { textura: (x, y) => Math.sin(x * 2 + y * 0.3) > 0.5 ? -0.3 : 0 });
    // orelha mordida, olheira, um olho arregalado e outro caído
    part(elip(cx - 4.6, cy + 2, 1.9, 2.3), pele, { d: 0.15 }); p(cx - 6, cy + 1, SANGUE); p(cx - 5, cy + 2, pele[0]);
    part(elip(X + 2.5, Y + 0.6, 3.4, 3.4), tons('#5c7a4a'), { linha: false, d: -0.3 }); part(elip(X + 8, Y + 0.6, 2, 2.6), tons('#5c7a4a'), { linha: false, d: -0.3 });
    part(elip(X + 2.5, Y + 0.6, 2.7, 2.7), tons('#f4ffb8'), { linha: false, th: [-0.5, -0.1, 0.2, 0.8] }); part(elip(X + 8, Y + 1, 1.5, 1.6), tons('#f4ffb8'), { linha: false, th: [-0.5, -0.1, 0.2, 0.8] });
    p(X + 3, Y + 1, PRETO); p(X + 4, Y + 1, PRETO); p(X + 8, Y + 1, PRETO);
    fila(X, X + 4, Y - 3, pele[0]); fila(X + 7, X + 9, Y - 2, pele[0]);
    p(X + 6, Y + 3, pele[0]); p(X + 6, Y + 4, pele[0]);                                          // nariz comido
    pedaco('tronco');
    braco(false, py - 1.5, py - 0.5 + (abre ? -3 : 0));
    return t.fim([[X + 2.5, Y + 0.5], [X + 8, Y + 1]]);
  }

  // ---------- Corredor: magrelo, inclinado, braços jogados para trás, olhos vermelhos
  const passo = q => {
    q = ((q % 1) + 1) % 1;
    if (q < 0.4) { const u = q / 0.4; return [9 - 18 * u, 0, u > 0.75 ? 0.5 : -0.1]; }
    const u = (q - 0.4) / 0.6; return [-9 + 18 * u, 1.5 + Math.sin(u * Math.PI) * 9, u < 0.55 ? 0.9 - u : -0.3];
  };
  function corredor(v, quadro, so) {
    const t = comeco(GW, GH, so), { part, p, fila, sobre, pedaco } = t;
    const morde = MORDE.includes(quadro), abre = quadro === 9, i = quadro >= 1 && quadro <= PASSOS ? quadro - 1 : -1, c = i / PASSOS, anda = i >= 0;
    const pele = tons('#86c8c0'), roupa = tons(['#ffd23e', '#3ec8d8', '#f0f0f0', '#ff6ab0'][v]), calca = tons(['#3a4a9a', '#8a2f4e', '#2f7a5a', '#5a3a8a'][v]), faixa = tons(['#e83a3a', '#ff8a1e', '#3a6af0', '#7ae04a'][v]);
    const cab = tons(['#3a2030', '#e8e0d0', '#7a3a1e', '#283a5a'][v], { l: 0.2, h: 0.4 });
    const q = anda ? Math.cos(c * Math.PI * 4) : 0, by = 1.6 + q * 0.9, bal = anda ? Math.sin(c * Math.PI * 2) : 0;
    const bx = 13, bacia = 39 + by * 0.6, px = 15.5, py = 32 + by, cx = 19 + (morde ? 1 : 0), cy = 18.5 + by;
    const perna = (tr, ps) => {
      const hx = bx + (tr ? 1.6 : -1), [kx, ky, fx, fy] = osso(hx, bacia, bx + ps[0], 48.6 - ps[1], 7, 7, 1), m = tr ? tras(pele) : pele;
      part(caps(kx, ky, 2.3, fx, fy, 1.8), m); p(kx, ky, m[3]);
      part(caps(hx, bacia, 3.9, hx + (kx - hx) * 0.85, bacia + (ky - bacia) * 0.85, 3.5), tr ? tras(calca) : calca, { d: 0.1 });
      pe(t, fx, fy, ps[2], m, false);
    };
    const braco = tr => {
      const m = tr ? tras(pele) : pele, sx = px + (tr ? 2 : -2.4), sy = py - 3, s = tr ? -1 : 1;
      if (morde) { const [ex, ey, mx, my] = osso(sx, sy, 28, py - 3 + (tr ? -3 : 2) + (abre ? -2 : 1), 6.6, 7, -1); part(caps(sx, sy, 2.7, ex, ey, 2.3), m); part(caps(ex, ey, 2.3, mx, my, 1.8), m); garra(t, mx, my, m, 1, abre ? 0.9 : 0.5); return; }
      const [ex, ey, mx, my] = osso(sx, sy, 4 + (tr ? 2 : 0), py - 3 + s * bal * 3 + (tr ? -4 : 2), 6.4, 6.6, 1);
      part(caps(sx, sy, 2.7, ex, ey, 2.3), m); part(caps(ex, ey, 2.3, mx, my, 1.8), m); garra(t, mx, my, m, -1, 0.5);
    };
    pedaco('tronco');
    braco(true);
    pedaco('pernas');
    perna(true, anda ? passo(c + 0.5) : [-6, 0, 0]);
    perna(false, anda ? passo(c) : [5, 0, 0]);
    pedaco('tronco');
    // tronco magro: costelas aparecendo e regata rasgada
    const corpo = uniao(caps(px, py - 1.5, 6.4, bx + 0.6, bacia - 1.5, 5));
    part(corpo, pele);
    part(corta(corpo, (x, y) => y > py - 4 && y < bacia - 1 - (Math.round(x + 60) % 3 === 0 ? 2 : 0) && !(x > px + 1 && y < py - 1)), roupa, { dobras: [[px + 3, py + 2, px - 2, py + 4, 0.35]] });
    for (const a of [0, 2, 4]) { sobre(px + 3, py + a - 1, pele[2]); sobre(px + 4, py + a - 1, pele[1]); sobre(px + 5, py + a - 1, pele[1]); sobre(px + 4, py + a, pele[3]); }
    sobre(px - 3, py + 2, SANGUE); sobre(px - 2, py + 3, SANGUE2); sobre(px - 3, py + 3, SANGUE);
    part(corta(elip(bx + 0.4, bacia, 5.6, 3), (x, y) => y > bacia - 1.4), calca);
    pedaco('cabeca');
    // cabeça esticada para a frente
    const X = Math.round(cx), Y = Math.round(cy);
    part(caps(cx - 3, cy + 5, 2.4, px + 1, py - 4, 2.8), pele, { d: -0.35 });
    part(uniao(caps(cx - 9, cy - 4, 1.5, cx - 14, cy - 5 - bal * 1.6, 1.1), caps(cx - 9, cy - 3, 1.4, cx - 13, cy - 1 + bal * 1.6, 1)), tras(faixa), { d: 0.2 });   // pontas da faixa
    const boca = abre ? 5 : morde ? 2 : 3;
    part(elip(cx + 2.4, cy + 5 + boca * 0.55, 5.4, 3.2, 2.3), pele, { d: -0.06 });
    part(uniao(elip(cx - 0.6, cy - 1.4, 8.8, 8, 2.15), elip(cx + 1.8, cy + 1.2, 7.2, 6, 2.2)), pele, { textura: onda, th: [-0.2, 0.12, 0.7, 0.95] });
    // cabelo espetado pelo vento
    part(uniao(...[[-6, -4, -12, -8], [-4, -7, -10, -12], [0, -8, -5, -14], [4, -7.4, 0, -13]].map(([a, b, d, e], n) => caps(cx + a, cy + b, 2.4, cx + d, cy + e + (n % 2 ? bal : -bal) * 0.6, 0.7)), corta(elip(cx - 0.8, cy - 1.8, 9.2, 8.4, 2.1), (x, y) => y < cy - 5)), cab, { d: 0.05 });
    part(corta(elip(cx - 0.4, cy - 1.4, 9.4, 8.6, 2.1), (x, y) => y > cy - 5.4 && y < cy - 2.6), faixa);
    part(elip(cx - 4.8, cy + 1.6, 1.8, 2.3), pele, { d: 0.15 }); p(cx - 5, cy + 2, pele[0]);
    // boca rosnando com dentes em cima e embaixo
    for (let j = 0; j <= boca; j++) fila(X, X + 8, Y + 4 + j, BOCA);
    for (let a = 0; a <= 8; a++) { if (a % 3 !== 2) p(X + a, Y + 4, DENTE); if (a % 3 !== 0) p(X + a, Y + 4 + boca, a % 2 ? DENTE : DENTE2); }
    if (boca > 3) fila(X + 2, X + 6, Y + 7, LINGUA);
    // olhos em brasa, com sobrancelhas furiosas
    for (const [a, l] of [[1, 4], [7, 3]]) {
      for (let j = -1; j < 3; j++) fila(X + a, X + a + l - 1, Y + j, PRETO);
      for (let j = 0; j < 2; j++) fila(X + a, X + a + l - 2, Y + j, j ? '#ff3a2a' : '#ff6a3a'); p(X + a + 1, Y, '#ffe08a'); p(X + a + 1, Y + 1, '#ffb04a');
    }
    p(X + 1, Y - 2, PRETO); p(X + 2, Y - 2, PRETO); p(X + 3, Y - 1, PRETO); p(X + 4, Y - 1, PRETO); p(X + 7, Y - 1, PRETO); p(X + 8, Y - 2, PRETO); p(X + 9, Y - 2, PRETO);
    p(X + 5, Y + 2, pele[1]); p(X + 6, Y + 2, pele[0]);
    pedaco('tronco');
    braco(false);
    return t.fim([[X + 2, Y + 0.5], [X + 8, Y + 0.5]]);
  }

  // ---------- Brutamontes: montanha roxa de cabeça pequena, algemas com corrente
  function bruto(v, quadro, so) {
    const t = comeco(BW, BH, so), { part, p, fila, sobre, pedaco } = t;
    const morde = MORDE.includes(quadro), abre = quadro === 9, i = quadro >= 1 && quadro <= PASSOS ? quadro - 1 : -1, w = i / PASSOS * Math.PI * 2, anda = i >= 0;
    const pele = tons('#a184d8'), colete = tons(['#8a5a2e', '#3f4a5c', '#8a2f3e', '#3f6a3a'][v]), calca = tons(['#4a5a9a', '#6a5a40', '#4a4a54', '#7a4a6a'][v]), ferro = tons('#a8b0c0');
    const s = anda ? Math.sin(w) : 0, by = anda ? Math.abs(Math.cos(w)) * 1.8 - 0.6 : 0, lean = morde ? 2.5 : s;
    const bx = 21, bacia = 47 + by, px = 21 + lean, py = 31 + by, cx = 28 + lean, cy = 18 + by + (abre ? -1 : morde ? 2 : 0);
    const perna = (tr, fase) => {
      const dx = anda ? Math.cos(w + fase) * 5.5 : tr ? -5.5 : 5.5, alt = anda ? Math.max(0, Math.sin(w + fase)) * 4 : 0, hx = bx + (tr ? -3.5 : 4);
      const [kx, ky, fx, fy] = osso(hx, bacia, bx + dx * 1.25, 58.6 - alt, 6.8, 6.6, 1), m = tr ? tras(pele) : pele;
      part(caps(kx, ky, 4, fx, fy, 3.4), m);
      part(corta(uniao(caps(hx, bacia, 6.2, kx, ky, 5.2), caps(kx, ky, 5.2, fx, fy - 2, 4.6)), (x, y) => y < fy - 1.6 + (Math.round(x) % 2 ? 1.5 : 0)), tr ? tras(calca) : calca, { d: 0.08, dobras: [[kx - 4, ky, kx + 1, ky + 1, 0.35]] });
      if (!tr) { part(elip(kx - 0.5, ky - 1, 2.7, 2.4, 3), clareia(calca, 0.35)); p(kx - 3, ky - 2, DENTE); p(kx + 2, ky + 1, DENTE); }   // remendo
      pe(t, fx, fy + 0.4, 0, m, false, 1.32);
    };
    const corrente = (x, y) => { for (let n = 0; n < 5; n++) { const a = x - n * 0.5 - s * n * 0.4, b = y + n * 2; p(a, b, ferro[3]); p(a + 1, b, ferro[2]); p(a, b + 1, ferro[1]); p(a + 1, b + 1, ferro[0]); } };
    const braco = tr => {
      const m = tr ? tras(pele) : pele, sx = px + (tr ? 9 : -10), sy = py - 6, bl = tr ? -s : s;
      const alvo = morde ? [tr ? 41 : 37, tr ? 25 : 35 + (abre ? -7 : 0)] : [tr ? 38 + bl * 3 : 8 + bl * 4, 50 + by - Math.abs(bl)];
      const [ex, ey, mx, my] = osso(sx, sy, alvo[0], alvo[1], 11, 11.5, morde ? -1 : tr ? -1 : 1);
      part(caps(ex, ey, 4.6, mx, my, 3.8), m, { textura: onda });
      part(caps(sx, sy, 6.8, ex, ey, 5), m, { textura: onda });
      const ux = (mx - ex) / 11.5, uy = (my - ey) / 11.5, gx = mx - ux * 3.4, gy = my - uy * 3.4;
      part(caps(gx - uy * 3, gy + ux * 3, 2.2, gx + uy * 3, gy - ux * 3, 2.2), tr ? tras(ferro) : ferro);      // algema
      part(elip(mx + ux * 1.5, my + uy * 1.5, 5.3, 4.9, 2.4), m, { d: 0.05 });                                     // punho
      for (const a of [-2, 0.4, 2.8]) { p(mx + a + ux * 3, my + uy * 3 + 1, m[0]); p(mx + a + ux * 3, my + uy * 3 + 2, m[0]); p(mx + a + ux * 3 - 1, my + uy * 3, m[3]); }
      if (!morde && !tr) corrente(gx - 6, gy + 1);
    };
    pedaco('tronco');
    braco(true);
    pedaco('pernas');
    perna(true, Math.PI);
    perna(false, 0);
    part(elip(bx + 0.4, bacia - 0.6, 10.4, 5, 2.6), calca);
    pedaco('tronco');
    // tronco: corcunda, peitoral e barriga
    const corpo = uniao(elip(px - 1, py - 6, 14.4, 10, 2.4), elip(bx + lean * 0.5 + 0.6, py + 5, 12, 11, 2.5));
    part(corpo, pele, { textura: onda, dobras: [[px + 1, py - 1, px + 10, py - 1.6, 0.4], [px + 5, py - 6, px + 5, py - 1, 0.25], [px - 1, py + 12, px + 9, py + 12, 0.3]] });
    p(px + 5, py + 7, pele[0]); p(px + 5, py + 8, pele[0]); p(px + 6, py + 7, pele[1]);                             // umbigo
    for (const [a, b] of [[8, 2], [9, 3], [8, 3], [10, 4]]) sobre(px + a, py + b, a === 8 ? SANGUE : SANGUE2);
    part(corta(corpo, (x, y) => y > py - 11 && y < py + 14 - (Math.round(x + 60) % 4 === 0 ? 2 : 0) && x < px - 1 - (y - py) * 0.12), colete, { dobras: [[px - 11, py + 4, px - 4, py + 5, 0.35], [px - 12, py - 2, px - 7, py - 1, 0.25]] });
    part(corta(corpo, (x, y) => y > py - 7 && y < py + 11 && x > px + 10.4), colete);
    for (const b of [1, 5, 9]) { sobre(px - 3 - b * 0.12, py + b, ferro[4]); sobre(px - 3 - b * 0.12, py + b + 1, ferro[1]); }
    part(corta(elip(bx + 0.4, bacia - 2, 10.8, 5, 3), (x, y) => y > bacia - 1.4 && y < bacia + 1.8), tons('#5a3a2a')); part(elip(bx + 5, bacia + 0.4, 2.3, 2, 3), tons('#f5b820'));
    pedaco('cabeca');
    // cabeça pequena afundada nos ombros
    const X = Math.round(cx), Y = Math.round(cy), q = abre ? 4 : morde ? 1 : 2;
    part(elip(cx + 0.6, cy + 6 + q * 0.6, 7.2, 4.6, 2.4), pele, { d: -0.04 });                                         // queixada
    part(elip(cx, cy - 0.6, 7.4, 7.6, 2.2), pele, { th: [-0.2, 0.12, 0.7, 0.95] });
    if (v === 1) part(caps(cx - 3, cy - 7, 1.8, cx + 1, cy - 12 + s * 0.4, 0.8), tons('#e8502e'));                    // tufo
    if (v === 2) { part(corta(elip(cx - 0.4, cy - 1.6, 8, 8, 2.1), (x, y) => y < cy - 3.4), tons('#f0c030')); part(caps(cx + 2, cy - 3.6, 1.2, cx + 9.6, cy - 3, 1), tons('#f0c030')); }   // capacete de obra
    if (v === 3) for (const a of [-4, 0, 4]) part(caps(cx + a, cy - 6.4, 1.4, cx + a * 1.3, cy - 11, 0.6), ferro);     // pregos
    if (v !== 2) { for (let b = -6; b <= -1; b++) p(X - 3, Y + b, SANGUE2); for (const b of [-5, -3, -1]) { p(X - 4, Y + b, pele[0]); p(X - 2, Y + b, pele[0]); } }   // cicatriz costurada
    part(elip(cx - 5.6, cy + 1.6, 1.8, 2.3), pele, { d: 0.15 }); part(elip(cx - 5.6, cy + 4.4, 1, 1), tons('#f5b820'), { linha: false });
    for (let j = 0; j <= q; j++) fila(X - 3, X + 6, Y + 5 + j, BOCA);
    if (q > 2) fila(X - 1, X + 4, Y + 8, LINGUA);
    for (const a of [-2, 1, 3]) p(X + a, Y + 5, DENTE2);
    for (const a of [-3, 5]) { p(X + a, Y + 5 + q, DENTE); p(X + a + 1, Y + 5 + q, DENTE); p(X + a, Y + 4 + q, DENTE); p(X + a, Y + 3 + q, DENTE); }   // presas
    for (const [a, l] of [[-1, 3], [4, 3]]) { fila(X + a - 1, X + a + l - 1, Y, PRETO); fila(X + a - 1, X + a + l - 1, Y + 1, PRETO); fila(X + a, X + a + 1, Y, '#ffd04a'); fila(X + a, X + a + 1, Y + 1, '#ff8a1e'); }
    part(caps(cx - 2, cy - 2, 1.6, cx + 6.4, cy - 2, 1.5), pele, { d: 0.12 }); p(X + 2, Y - 1, pele[0]); p(X + 3, Y - 1, pele[0]);             // testa pesada
    p(X + 2, Y + 3, pele[0]); p(X + 4, Y + 3, pele[0]); p(X + 3, Y + 2, pele[3]);
    pedaco('tronco');
    braco(false);
    return t.fim([[X, Y + 0.5], [X + 5, Y + 0.5]]);
  }

  const desenha = (kind, v, quadro, so) => [zumbi, corredor, bruto][kind](v, quadro, so);
  const api = { desenha, GW, GH, BW, BH, PASSOS, MORDE };
  if (node) module.exports = api; else window.Zumbis = api;
})();
