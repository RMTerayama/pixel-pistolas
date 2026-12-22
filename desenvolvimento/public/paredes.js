// Pixel Pistolas — paredes, muros e cercas com volume em 5 tons (mesmo motor dos objetos, objetos.js).
// Cada quadradinho é um desenho próprio, escolhido pelos vizinhos: do lado ligado a outra parede a forma passa da
// beirada e é recortada rente, então o muro sai contínuo. Vista de cima e de frente: o topo aparece sempre e a face
// só quando há chão embaixo. A colisão não muda (vem da grade do mapa); temas.js guarda o desenho simples de reserva.
(() => {
  const node = typeof window === 'undefined';
  const HD = node ? require('./hd2d') : window.HD2D, O = node ? require('./objetos') : window.Objetos;
  const { quadro, SUB, M } = O, { tabuas, deitadas, palha, gasta, musgo } = O.pecas;
  const T = 48, PER = 2, VOLTA = T * PER;                    // 48 subpixels por quadradinho; as texturas repetem a cada 2
  const mod = (a, n) => ((a % n) + n) % n;
  const rnd = (x, y = 0) => { const v = Math.sin(77 * x + 19 * y + 3.7) * 7351; return v - Math.floor(v); };
  // tijolos e pedras que continuam no quadradinho vizinho (larg divide 96)
  const blocos = (larg, alt, s = 0) => (x, y) => {
    const j = Math.floor(y / alt), X = mod(x + (mod(j, 2) ? larg / 2 : 0), VOLTA), q = Math.floor(X / larg), v = y - j * alt, u = X - q * larg, k = rnd(q + s, j);
    return v < 1 || u < 1 ? -0.5 : (k - 0.5) * 0.4 + (v < 2 ? 0.16 : 0) + (v >= alt - 1 ? -0.12 : 0);
  };

  // ---------- muro cheio: topo + face. e = { face, topo, altura, tf (textura da face), tt (textura do topo), laje }
  // devolve [x0, x1, y0, yf]: extensão do desenho e onde a face começa
  function muro(o, q, e) {
    const x0 = q.O ? -12 : 0, x1 = q.L ? 60 : 48, y0 = q.N ? -12 : 0, yf = q.S ? 60 : T - e.altura, ux = q.u * T, uy = q.w * T;
    if (!q.S) {
      o.part(o.B(x0, yf - 2, x1 - x0, e.altura + 2, { b: q.L && q.O ? 0 : 1.5 }), e.face, { d: 0.04, textura: (x, y) => e.tf(x + ux, y - yf) - (y < yf + 3 ? 0.42 : y < yf + 5 ? 0.18 : 0) - (y > T - 3 ? 0.3 : 0) - (q.SO && !q.S && x < 3 ? 0.4 : 0) });
    }
    const aba = q.S ? 0 : 2;                                   // a capa passa um pouco da face
    o.part(o.B(x0 - (q.O ? 0 : 1), y0 - (q.N ? 0 : 1), x1 - x0 + (q.O ? 0 : 1) + (q.L ? 0 : 1), yf - y0 + aba + (q.N ? 0 : 1), { b: 2.5, n: [0, -0.35, 0.92] }), e.topo, { textura: (x, y) => {
      const reto = !(q.N && q.S) || q.O && q.L, a = mod(reto ? x + ux : y + uy, e.laje);
      return (a < 1 ? -0.5 : a < 2 ? 0.14 : 0) + (rnd(Math.floor(mod(reto ? x + ux : y + uy, VOLTA) / e.laje), 5) - 0.5) * 0.16 + (e.tt ? e.tt(x + ux, y + uy) : 0);
    } });
    // miolo do topo, mais escuro que o chão: a moldura clara só aparece onde o muro termina (e nas quinas de dentro)
    const g = 7, mx0 = q.O ? -12 : g, mx1 = q.L ? 60 : T - g, my0 = q.N ? -12 : g, my1 = q.S ? 60 : yf - g + 3;
    o.part(o.corta(o.B(mx0, my0, mx1 - mx0, my1 - my0, { b: 0 }), (x, y) => !(q.NO && x < g && y < g || q.NL && x >= T - g && y < g || q.SO && q.S && x < g && y >= T - g || q.SL && x >= T - g && y >= T - g)),
      e.miolo, { d: -0.3, textura: (x, y) => (e.tm || e.tf)(x + ux, y + uy) * 0.7 - (!q.N && y < my0 + 2 || !q.O && x < mx0 + 2 ? 0.3 : 0) });
    return [x0, x1, y0, yf];
  }
  const cartaz = (o, x, y, w, h, papel, faixa) => { o.part(o.B(x, y, w, h, { b: 0 }), papel, { d: 0.05 }); o.part(o.B(x + 1, y + 1, w - 2, 4, { b: 0 }), faixa, { linha: false }); for (let r = y + 7; r < y + h - 1; r += 2) o.fila(x + 2, x + w - 3 - (r % 4 ? 3 : 0), r, '#8a7a88'); };

  const D = {};
  // ---------- cercas: vê-se o chão entre as tábuas
  function cerca(o, q, { ripa, poste, enfeite }) {
    const deitada = q.L || q.O, pe = q.N || q.S, x0 = q.O ? -12 : 3, x1 = q.L ? 60 : 45, y0 = q.N ? -12 : 4, y1 = q.S ? 60 : 44;
    const veio = s => (x, y) => (rnd(Math.floor((x + q.u * T + rnd(y + s) * 9) / 9), Math.floor(y) + s) > 0.86 ? -0.26 : 0), veioV = (x, y) => (rnd(Math.floor(x), Math.floor((y + q.w * T + rnd(x) * 9) / 9)) > 0.86 ? -0.26 : 0);
    if (pe) for (const x of [11, 29]) o.part(o.B(x, y0, 8, y1 - y0, { b: 1.5 }), ripa, { d: x > 20 ? -0.06 : 0.06, textura: veioV });
    if (deitada) for (const y of [9, 26]) {
      if (q.v === 3 && q.L && q.O && !pe && y === 9) {       // tábua quebrada no meio
        o.part(o.corta(o.B(x0, y, x1 - x0, 9, { b: 1.5 }), (x, b) => x < 17 + (b % 3) * 1.5 || x > 32 - (b % 4)), ripa, { textura: veio(y) }); continue;
      }
      o.part(o.B(x0, y, x1 - x0, 9, { b: 1.5 }), ripa, { textura: veio(y) });
    }
    if ((q.u + q.w) % 2 && (deitada && !pe && q.L && q.O || pe && !deitada && q.N && q.S)) {      // só pregos: o mourão vem de dois em dois
      if (!pe) for (const y of [12, 29]) { o.sobre(6, y, '#4a2a24'); o.sobre(41, y + 2, '#4a2a24'); }
    } else {
      const so = pe && !deitada, px = so ? 8 : 17, pw = so ? 32 : 14, ph = so ? 15 : 39, py = so ? (q.S ? 16 : 29) : 5;
      if (so) {                                                // travessa que segura as duas ripas
        o.part(o.B(px, py, pw, ph, { b: 2, r: 3 }), poste, { d: 0.05, textura: veio(3) }); o.part(o.B(px + 1, py, pw - 2, 5, { b: 1, r: 2 }), poste, { d: 0.3, linha: false });
        for (const x of [14, 32]) { o.p(x, py + 9, '#4a2a24'); o.p(x + 1, py + 9, '#4a2a24'); o.p(x, py + 8, '#ffe6b0'); }
      } else {
      o.part(o.Cil(px, 5, pw, 39, 0.6), poste, { textura: (x, y) => veioV(x * 1.3, y) + (y > 40 ? -0.25 : 0) });
      o.part(o.E(px + pw / 2, 5.5, pw / 2 + 0.4, 4), poste, { d: 0.28, textura: (x, y) => { const d = Math.hypot((x - px - pw / 2 + 0.5) / pw * 2, (y - 5) / 4); return d > 0.45 && d < 0.68 ? -0.32 : 0; } });
      for (const y of deitada ? [13, 30] : [22]) { o.p(px + pw / 2 - 1, y, '#4a2a24'); o.p(px + pw / 2, y, '#4a2a24'); o.p(px + pw / 2 - 1, y - 1, '#ffe6b0'); }
      }
    }
    enfeite(o, q, { deitada, pe });
  }
  const tufo = (o, x, c) => { for (const [dx, h] of [[0, 7], [2, 10], [4, 8], [6, 11], [8, 6]]) o.part(o.C(x + dx, 46, 1.3, x + dx + (dx - 4) * 0.5, 46 - h, 0.6), c, { linha: false, d: dx % 4 ? 0.1 : -0.1 }); };
  D.west = (o, q) => cerca(o, q, { ripa: '#c0743c', poste: '#a85c30', enfeite: (o, q, { pe }) => {
    if (q.v === 1) tufo(o, 3, '#c8a83c');
    if (q.v === 2 && !pe && (q.u + q.w) % 2) {                 // laço de corda pendurado na ripa
      o.part(o.corta(o.E(24, 22, 10, 12), (x, y) => ((x - 24) / 7) ** 2 + ((y - 22) / 9) ** 2 > 1), '#f0d08a', { textura: (x, y) => ((x + y) % 4 < 1 ? -0.45 : 0) });
      o.part(o.B(21, 9, 6, 9, { b: 1 }), '#e0b868', { textura: (x, y) => (y % 3 === 0 ? -0.4 : 0) });
    }
  } });
  D.farm = (o, q) => cerca(o, q, { ripa: '#d09a62', poste: '#b47a48', enfeite: (o, q, { pe }) => {
    if (q.v === 1) tufo(o, 36, '#5cae3e');
    if (q.v === 2) {                                           // trepadeira com flores
      for (const [x, y] of pe ? [[13, 10], [17, 16], [13, 22], [16, 29], [12, 35]] : [[6, 12], [11, 15], [15, 11], [37, 28], [42, 31], [34, 32]]) o.part(o.E(x, y, 3.4, 2.8), '#4fa03c', { d: 0.1 });
      for (const [x, y, c] of pe ? [[14, 15, '#ff7ab8'], [14, 30, '#fff0f8']] : [[10, 12, '#ff7ab8'], [40, 28, '#fff0f8'], [36, 31, '#ffd84a']]) { o.part(o.E(x, y, 1.7, 1.7), c, { linha: false, d: 0.2 }); o.p(x, y, '#ffb020'); }
    }
  } });

  // ---------- pedras da praia: a pedra da emenda é a mesma nos dois lados, por isso o monte sai inteiro
  const lasca = s => (x, y) => { const a = (x + y * 0.55 + s * 7) % 23, b = (x * 0.4 - y + s * 5 + 90) % 19; return (a < 1.2 ? -0.3 : 0) + (b < 1 ? -0.22 : 0) + (rnd(Math.floor(x / 2) + s, Math.floor(y / 2)) > 0.92 ? 0.2 : 0); };
  D.beach = (o, q) => {
    const P = ['#a89a94', '#988c90', '#b4a698'];
    if (q.N && q.O && q.L) o.part(o.E(24, 2, 17, 12, 2.4), P[1], { textura: lasca(4), d: -0.08 });
    for (const [lig, x] of [[q.O, 0], [q.L, 48]]) if (lig) o.part(o.E(x, 20, 13, 12, 2.4), P[1], { textura: (a, b) => lasca(2)(a - x + 40, b), d: -0.06 });
    if (q.N) o.part(o.E(24, 0, 14, 11, 2.4), P[1], { textura: lasca(3), d: -0.06 });
    if (q.S) o.part(o.E(24, 48, 14, 11, 2.4), P[1], { textura: (a, b) => lasca(3)(a, b - 48), d: -0.06 });
    const g = [[23, 25, 20, 18], [26, 24, 19, 19], [24, 26, 21, 17], [22, 24, 19, 18]][q.v % 4];
    o.part(o.E(...g, 2.5), P[q.v % 3], { textura: lasca(q.v) });
    const c = [[37, 37, 9, 8], [9, 38, 8, 7], [36, 36, 10, 9], [38, 38, 8, 7]][q.v % 4];
    o.part(o.E(...c, 2.4), P[(q.v + 1) % 3], { textura: lasca(q.v + 3) });
    if (q.v % 4 !== 1) o.part(o.E(8, 40, 5.5, 4.6, 2.2), P[2], {});
    if (q.v % 3 === 0 && q.v !== 3) { for (const [x, y, r] of [[14, 13, 5], [19, 10, 5.5], [24, 9, 4]]) o.part(o.E(x, y, r, r * 0.62), '#6fae4a', { linha: false }); }
    if (q.v === 1) { for (const [x, y] of [[33, 26], [36, 29], [31, 30]]) { o.part(o.E(x, y, 2.2, 2), '#fff0e0', { d: 0.1 }); o.p(x, y, '#8a6a78'); } }     // cracas
    if (q.v === 3 && !q.mar) {                                 // siri descansando em cima
      o.part(o.E(24, 14, 5.5, 3.8), '#f0502e'); for (const s of [-1, 1]) { o.part(o.E(24 + s * 7.5, 10.5, 2.3, 2.1), '#ff6a3a'); o.p(24 + s * 2, 10, '#fff8f0'); o.p(24 + s * 2, 9, '#2a1428'); for (const k of [0, 2]) o.p(24 + s * (6 + k), 16 + k, '#b83420'); }
    }
  };

  // ---------- muros cheios
  D.station = (o, q) => {
    const [, , , yf] = muro(o, q, { altura: 24, face: '#c05a42', topo: '#c4beb8', miolo: '#a84c3c', laje: 24, tf: blocos(12, 5, 3), tt: gasta(2) });
    if (q.S) return;
    if (q.v === 3) cartaz(o, 11, yf + 5, 24, 15, '#fff2d8', q.u ? '#3a7ed8' : '#e0483a');
    if (q.v === 1) { o.part(o.B(17, yf + 6, 14, 11, { b: 1 }), '#7a7690'); for (let y = yf + 8; y < yf + 16; y += 2) o.fila(19, 28, y, '#2e2440'); }          // grelha de ventilação
  };
  D.city = (o, q) => {
    const [, , , yf] = muro(o, q, { altura: 24, face: '#b4564c', topo: '#aeaab8', miolo: '#8e4448', laje: 48, tf: blocos(12, 5, 8), tt: gasta(4) });
    if (q.S) return;
    if (q.v === 3) cartaz(o, 6, yf + 5, 15, 16, '#ffe27a', '#e0483a'), cartaz(o, 23, yf + 6, 14, 14, '#e6f2ff', '#8a4ad0');
    if (q.v === 1) {                                           // pichação: uma estrela e um risco
      const c = q.u ? '#5ad8ff' : '#ff7ad0';
      for (const [a, b, d, e] of [[8, 19, 12, 9], [12, 9, 16, 19], [16, 19, 7, 13], [7, 13, 17, 13], [17, 13, 8, 19], [22, 17, 27, 11], [27, 11, 31, 17], [31, 17, 38, 10]]) o.part(o.C(a, yf + b, 0.8, d, yf + e, 0.8), c, { linha: false, d: 0.1 });
    }
  };
  D.cemetery = (o, q) => {
    const [, , , yf] = muro(o, q, { altura: 23, face: '#8683a0', topo: '#a5a2bc', miolo: '#6c6888', laje: 24, tf: (x, y) => blocos(24, 8, 6)(x, y) + gasta(3)(x, y), tt: gasta(7) });
    if (!q.S) {
      if (q.v === 0) musgo(o, 6, yf + 1, 20, q.u);
      if (q.v === 1) { for (const [x, y] of [[30, 4], [31, 6], [30, 8], [32, 9], [33, 11], [32, 13], [33, 15], [28, 9], [27, 11]]) o.col(x, yf + y, yf + y + 1, '#3c3554'); }   // rachadura
      if (q.v === 3) { musgo(o, 28, yf + 1, 14, 5); for (const [x, y] of [[8, 14], [12, 17], [17, 18], [22, 17]]) o.part(o.E(x, yf + y, 3, 2.4), '#4f8a4a', { linha: false }); }
    } else if (q.v % 3 === 0) for (const [x, y, r] of [[12, 14, 5], [17, 17, 4], [31, 34, 4.5]]) o.part(o.E(x, y, r, r * 0.6), '#5f9a50', { linha: false });
  };
  const zebra = (x, y) => mod(x + y, 16) < 8;
  D.port = (o, q) => {
    const [x0, x1, , yf] = muro(o, q, { altura: 23, face: '#a09cac', topo: '#c0bcc4', miolo: '#9c9aac', laje: 48, tf: (x, y) => (mod(x, 48) < 1 ? -0.45 : 0) + gasta(5)(x, y), tt: gasta(9) });
    if (!q.S) {
      o.part(o.B(x0, yf + 6, x1 - x0, 9, { b: 0 }), '#ffc42e', { linha: false, outra: ['#4a4258', zebra], textura: (x, y) => (y < yf + 7 ? 0.14 : y > yf + 13 ? -0.25 : 0) + gasta(1)(x, y) });
      if (q.v === 1) for (const [x, h] of [[12, 7], [13, 5], [35, 6]]) for (let y = 0; y < h; y++) o.sobre(x, T - 8 + y, '#a8643c');                       // ferrugem
    } else if (!q.O || !q.L) {                                  // beirada pintada nos muros em pé
      for (const [ab, x] of [[!q.O, 1], [!q.L, 41]]) if (ab) o.part(o.B(x, q.N ? -12 : 2, 6, 80, { b: 0 }), '#ffc42e', { linha: false, outra: ['#4a4258', zebra], textura: gasta(1) });
    }
    if (q.S && q.v === 2) { o.part(o.E(24, 24, 6, 5), '#6a6680'); o.part(o.E(24, 21, 5, 3.6), '#8a86a0'); }                                                     // cabeço de amarrar navio
  };
  // cerca viva: tufos em posições fixas do mapa, iguais dos dois lados da emenda
  D.park = (o, q) => {
    const x0 = q.O ? -14 : 2, x1 = q.L ? 62 : 46, y0 = q.N ? -14 : 3, y1 = q.S ? 62 : 45, V = '#3f9a48';
    o.part(o.B(x0, y0, x1 - x0, y1 - y0, { b: 0, r: 4 }), V, { d: -0.55 });
    for (let gy = -2; gy <= 7; gy++) for (let gx = -2; gx <= 6; gx++) {
      const wx = mod(gx + q.u * 4, 8), wy = mod(gy + q.w * 5, 10); let x = gx * 12 + 6 + (rnd(wx, wy) - 0.5) * 5, y = gy * 9.6 + 5 + (rnd(wy, wx + 3) - 0.5) * 4; const r = 6 + rnd(wx + 9, wy) * 1.8;
      // perto de uma ponta livre o tufo recua para dentro
      if (x < x0 - 6 || x > x1 + 6 || y < y0 - 6 || y > y1 + 6) continue;
      if (!q.O) x = Math.max(x, x0 - 2 + r); if (!q.L) x = Math.min(x, x1 + 2 - r); if (!q.N) y = Math.max(y, y0 - 2 + r * 0.85); if (!q.S) y = Math.min(y, y1 + 1 - r * 0.85);
      const frente = !q.S && y > 27;
      o.part(o.E(x, y, r, r * 0.85), rnd(wx, wy + 5) > 0.7 ? '#58b04e' : V, { d: frente ? -0.26 : 0.02, textura: (a, b) => (rnd(Math.floor(a / 2) + wx * 9, Math.floor(b / 2) + wy) - 0.5) * 0.34 });
    }
    for (const [i, [x, y]] of [[13, 13], [33, 20], [22, 33]].entries()) if ((q.v + i) % 4 < 2) {
      const c = ['#ff6a9a', '#fff4f8', '#ffd23e'][(q.v + i) % 3];
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) o.part(o.E(x + dx, y + dy, 1.7, 1.7), c, { linha: false, d: 0.15 }); o.p(x, y, '#f08a1a');
    }
  };

  // ---------- o que sobra de um objeto grande que uma granada abriu: bloco do mesmo material, com a beirada lascada
  const MAD = ['madeira', '#c08850'], RESTO = {
    casa: MAD, saloon: ['madeira', '#c8743c'], xerife: ['madeira', '#a89a88'], barris: ['madeira', '#c47838'], carroca: ['madeira', '#c8743c'], feno: ['palha', '#dca82e'], poco: ['pedra', '#a09aa8'],
    vagao: ['metal', ['#3a7ed8', '#e0483a', '#3fa85a', '#f5a02c']], locomotiva: ['metal', '#6a6880'], banco: ['madeira', '#b8703c'], banca: ['madeira', '#35a860'], bilheteria: ['madeira', '#3f78b8'],
    barco: ['madeira', '#a86a3c'], quiosque: ['palha', '#d8a84a'], torre: ['madeira', '#e06a4a'], guardasol: ['madeira', '#e8d0a0'],
    capela: ['pedra', '#a09db4'], cripta: ['pedra', '#8e8ba4'], anjo: ['pedra', '#b0aec4'], tumulo: ['pedra', '#9a98b0'],
    conteiner: ['metal', ['#e04a38', '#3a7ed8', '#3fa85a', '#f59a2c', '#9a58cc', '#2aa8a8']], guindaste: ['metal', '#e0a030'], caixas: ['madeira', '#c8904c'], tambores: ['metal', '#4a80b8'],
    carrossel: ['madeira', '#d8604a'], roda: ['metal', '#a878c8'], tenda: ['madeira', '#e06a58'], barraca: ['madeira', '#d08a4c'], xicara: ['pedra', '#d8b0c8'],
    celeiro: ['madeira', '#c84a34'], fardos: ['palha', '#dca82e'], carro: ['metal', '#8a88a0'], predio: ['tijolo', '#c46a4a'], barreira: ['pedra', '#b0acb8'], floreira: ['tijolo', '#c8704e'],
  };
  function resto(o, q) {
    const [mat, cores] = RESTO[q.de] || MAD, cor = Array.isArray(cores) ? cores[q.k] : cores;
    const tf = { madeira: tabuas(8, 2), palha: palha(6, 2), pedra: blocos(16, 8, 4), tijolo: blocos(12, 5, 4), metal: x => (mod(x, 8) < 1 ? -0.4 : mod(x, 8) < 3 ? 0.18 : 0) }[mat];
    const dente = x => 2 + rnd(Math.floor(mod(x + q.u * T, VOLTA) / 4), 7) * 7;                                 // recorte da beirada de cima
    const x0 = q.O ? -12 : 0, x1 = q.L ? 60 : 48, y0 = q.N ? -12 : 0, yf = q.S ? 60 : 26;
    const topo = o.B(x0, y0, x1 - x0, yf - y0 + 2, { b: 1.5, n: [0, -0.2, 0.9] });
    o.part(q.N ? topo : o.corta(topo, (x, y) => y > dente(x)), cor, { d: -0.34, textura: mat === 'madeira' ? (x, y) => deitadas(8, 3)(x + q.u * T, y + q.w * T) : (x, y) => tf(x + q.u * T, y + q.w * T) });
    if (!q.S) o.part(o.B(x0, 24, x1 - x0, 24, { b: q.L && q.O ? 0 : 1.5 }), cor, { textura: (x, y) => tf(x + q.u * T, y - 24) - (y > 45 ? 0.3 : 0) + (y < 26 ? 0.25 : 0) });
    // buraco chamuscado e lascas
    const [bx, by, r] = [[16, 14, 8], [31, 12, 9], [24, 17, 7], [12, 20, 6]][q.v % 4];
    if (q.v % 3 === 0) o.part(o.E(bx, by, r, r * 0.6), '#4a3448', { d: -0.3 });
    for (let i = 0; i < (q.v % 3 === 0 ? 4 : q.v % 3); i++) { const x = 6 + rnd(q.v, i) * 34, y = 8 + rnd(i, q.v) * 14; o.part(o.C(x, y, 1.4, x + 6 - rnd(i, 3) * 3, y - 3 + rnd(i) * 6, 1), cor, { d: 0.2 }); }
  }

  // ---------- escolha do desenho de cada quadradinho
  const VAZADA = new Set(['west', 'farm', 'beach']);           // aparece chão em volta: sombra própria, sem bloco quadrado
  const naGrade = (grid, i, j) => grid[j] && grid[j][i];
  const dono = (def, i, j) => (def.props || []).find(([x, y, w, h]) => i >= x && j >= y && i < x + w && j < y + h);
  const inteiro = (grid, [x, y, w, h]) => { for (let b = y; b < y + h; b++) for (let a = x; a < x + w; a++) if (naGrade(grid, a, b) !== '#') return false; return true; };
  const tem = theme => !!D[theme];
  function escolha(def, grid, i, j) {
    const p = dono(def, i, j), solta = !p && VAZADA.has(def.theme), borda = !i || !j || j === grid.length - 1 || i === grid[0].length - 1;
    // liga com parede do mesmo tipo; fora do mapa continua (menos embaixo, para a face do muro aparecer)
    const liga = (a, b) => {
      if (naGrade(grid, a, b) === undefined) return !solta && !p && b < grid.length;
      if (grid[b][a] !== '#') return false;
      const d = dono(def, a, b);
      return p ? d === p : !d || !inteiro(grid, d) && !solta;
    };
    const q = { N: liga(i, j - 1), L: liga(i + 1, j), S: liga(i, j + 1), O: liga(i - 1, j), u: i % PER, w: j % PER, v: Math.floor(rnd(i * 1.3, j * 2.1) * (p ? 3 : 8)), de: p ? p[4] : '', k: p && RESTO[p[4]] && Array.isArray(RESTO[p[4]][1]) ? def.props.indexOf(p) % RESTO[p[4]][1].length : 0, mar: def.theme === 'beach' && j <= (def.sea || 0) };
    // SO sem S = o muro da esquerda desce e faz sombra na face; os outros são quinas de dentro (vizinho na diagonal aberto)
    q.SO = q.O && (q.S ? !liga(i - 1, j + 1) : liga(i - 1, j + 1)); q.NO = q.N && q.O && !liga(i - 1, j - 1); q.NL = q.N && q.L && !liga(i + 1, j - 1); q.SL = q.S && q.L && !liga(i + 1, j + 1);
    if (p) q.SO = q.NO = q.NL = q.SL = false;                // o material dos destroços não usa as quinas: menos desenhos
    q.solta = solta; q.borda = borda;
    return q;
  }
  const chave = (theme, q) => [q.de || theme, q.k, +q.N, +q.L, +q.S, +q.O, +q.SO, +q.NO, +q.NL, +q.SL, q.u, q.w, q.v, +q.mar].join('|');
  function desenha(theme, q) { const o = quadro(T, T); if (q.de) resto(o, q); else D[theme](o, q); return o.fim(); }
  const cache = new Map();
  function pronto(theme, q) {
    const k = chave(theme, q); let c = cache.get(k);
    if (c) return c;
    const out = HD.finish(desenha(theme, q));
    c = document.createElement('canvas'); c.width = out.w; c.height = out.h;
    const g = c.getContext('2d'), img = g.createImageData(out.w, out.h); img.data.set(out.data); g.putImageData(img, 0, 0);
    cache.set(k, c); return c;
  }
  function pinta(g, def, grid, i, j) {
    if (!tem(def.theme) || typeof document === 'undefined') return false;
    const q = escolha(def, grid, i, j), c = pronto(def.theme, q), x = i * 16, y = j * 16, r = (cor, a, b, w, h) => { g.fillStyle = cor; g.fillRect(x + a, y + b, w, h); };
    if (q.solta) {
      if (q.mar) {                                             // espuma em volta da pedra
        for (const [cor, k] of [['#e6fbfb', 0], ['#7ed6de', 1]]) for (let v = -5 + k; v < 5 - k; v += 1 / 3) { const m = Math.round((8.6 - k) * Math.sqrt(1 - (v / (5 - k)) ** 2) * 3) / 3; r(cor, 8 - m, 11 + v, 2 * m, 1 / 3); }
      } else if (def.theme === 'beach') for (let v = -3.4; v < 3.4; v += 1 / 3) { const m = Math.round(8 * Math.sqrt(1 - (v / 3.4) ** 2) * 3) / 3; r('rgba(40,20,50,.26)', 9.3 - m, 13.3 + v, 2 * m, 1 / 3); }
      else {
        const cor = 'rgba(40,18,40,.24)';
        if (q.L || q.O) { const a = q.O ? 0 : 2, b = q.L ? 16 : 15; r(cor, a, 13, b - a, 3); }
        if (q.N || q.S) { const a = q.N ? 0 : 3, b = q.S ? 16 : 15; r(cor, 13, a, 2.7, b - a); }
        if (!(q.L || q.O || q.N || q.S)) r(cor, 6, 13, 9, 2.4);
      }
    }
    // do lado ligado corta rente à beirada; do lado livre deixa o contorno passar
    const a = q.O ? M + 1 : 0, b = q.N ? M + 1 : 0, e = q.L ? M + 1 + T : c.width, f = q.S ? M + 1 + T : c.height;
    const antes = g.imageSmoothingEnabled, esc = g.getTransform ? g.getTransform().a : 3;
    g.imageSmoothingEnabled = esc % SUB !== 0;
    g.drawImage(c, a, b, e - a, f - b, x + (a - M - 1) / SUB, y + (b - M - 1) / SUB, (e - a) / SUB, (f - b) / SUB);
    g.imageSmoothingEnabled = antes;
    return true;
  }
  // quadradinhos que são parede de verdade (não estão embaixo de um objeto inteiro)
  function lista(def, grid) {
    const out = [], dentro = new Set();
    for (const p of def.props || []) if (inteiro(grid, p)) for (let b = p[1]; b < p[1] + p[3]; b++) for (let a = p[0]; a < p[0] + p[2]; a++) dentro.add(a + ',' + b);
    for (let j = 0; j < grid.length; j++) for (let i = 0; i < grid[j].length; i++) if (grid[j][i] === '#' && !dentro.has(i + ',' + j)) out.push([i, j]);
    return out;
  }
  // prepara alguns desenhos do mapa; true = fez algo agora (chame de novo no próximo quadro)
  const prontas = new Set();
  function adianta(def, max = 6) {
    if (prontas.has(def) || !tem(def.theme)) return false;
    let n = 0;
    for (const [i, j] of lista(def, def.rows)) { const q = escolha(def, def.rows, i, j); if (cache.has(chave(def.theme, q))) continue; pronto(def.theme, q); if (++n >= max) return true; }
    prontas.add(def); return n > 0;
  }
  const solta = (def, i, j) => VAZADA.has(def.theme) && !dono(def, i, j);
  const api = { desenha, escolha, lista, tem, pinta, adianta, solta, TEMAS: Object.keys(D), RESTO, chave, T, M };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else window.Paredes = api;
})();
