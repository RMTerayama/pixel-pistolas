// Pixel Pistolas — personagens personalizáveis (pele, cabelo, barba, roupa, calça, acessório, chapéu, calçado, costas)
// Sprites desenhados em "meio pixel" do mundo (2x mais detalhe) e guardados em cache.
(function () {
  // ---------- opções ----------
  // cores da roupa vêm do shared.js (fonte única com o servidor)
  const G0 = (typeof module !== 'undefined' && module.exports) ? require('./shared') : window.GAME;
  const COLORS = G0.COLORS;
  const COLOR_NAMES = G0.COLOR_NAMES;
  const SKIN_TONES = ['#ffdcb8', '#f2c79a', '#e0a878', '#c18555', '#9a6238', '#6e4326', '#4a2c19'];
  const HAIR_COLORS = ['#1d1a1c', '#4b2f1d', '#8a5a2b', '#e3c26b', '#c4532c', '#dedede', '#3a7bd5', '#e06aa8', '#4fbf62', '#8c52d9'];
  const OPTIONS = [
    { key: 'pele', label: 'Pele', names: ['Clara', 'Média clara', 'Média', 'Morena', 'Morena escura', 'Escura', 'Bem escura'] },
    { key: 'cabelo', label: 'Cabelo', names: ['Careca', 'Curto', 'Moicano', 'Black power', 'Longo', 'Rabo de cavalo', 'Topete', 'Franja', 'Cacheado'] },
    { key: 'corCabelo', label: 'Cor do cabelo', names: ['Preto', 'Castanho', 'Castanho claro', 'Loiro', 'Ruivo', 'Grisalho', 'Azul', 'Rosa', 'Verde', 'Roxo'] },
    { key: 'barba', label: 'Barba', names: ['Sem barba', 'Bigode', 'Cavanhaque', 'Por fazer', 'Cheia', 'Lenhador', 'Bigodão', 'Costeletas'] },
    { key: 'roupa', label: 'Roupa', names: ['Camiseta', 'Regata', 'Jaqueta', 'Colete tático', 'Moletom', 'Terno', 'Listrada', 'Havaiana'] },
    { key: 'calca', label: 'Calça', names: ['Jeans', 'Preta', 'Cáqui', 'Militar', 'Branca', 'Vinho', 'Cinza'] },
    { key: 'acessorio', label: 'Acessório', names: ['Nenhum', 'Óculos escuros', 'Tapa-olho', 'Óculos redondos', 'Cicatriz', 'Fone de ouvido', 'Máscara', 'Brinco'] },
    // eixos novos entram sempre no fim (o servidor aceita até 10 valores de 0 a 31)
    { key: 'chapeu', label: 'Chapéu', names: ['Nenhum', 'Boné', 'Gorro', 'Bandana', 'Coroa', 'Capacete', 'Cartola', 'Caubói'] },
    { key: 'calcado', label: 'Calçado', names: ['Sapato', 'Tênis', 'Bota', 'Chinelo', 'Coturno', 'Tênis colorido'] },
    { key: 'costas', label: 'Costas', names: ['Nada', 'Capa', 'Mochila', 'Asas', 'Jetpack'] },
  ];
  const N = OPTIONS.map(o => o.names.length);
  const OLD_AXES = 7;                  // visual salvo antes de chapéu, calçado e costas

  // ---------- utilidades de cor ----------
  function hex2rgb(h) { const n = parseInt(String(h).slice(1, 7), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function sh(h, f) { const [r, g, b] = hex2rgb(h); const c = v => Math.max(0, Math.min(255, Math.round(v * f))); return [c(r), c(g), c(b)]; }
  const RGB = h => hex2rgb(h);

  function hashSkin(id) {
    let s = (id * 2654435761) >>> 0;
    const nx = () => { s = (s * 1103515245 + 12345) >>> 0; return s >>> 8; };
    return N.map(n => nx() % n);
  }
  // Visual antigo (7 valores): boné, gorro e bandana eram os cabelos 6-8 e viram chapéu sobre cabelo curto;
  // topete, franja e cacheado (9-11) passam a 6-8. Calçado e costas começam no primeiro item.
  function migrate(sk) {
    const out = sk.slice(0, OLD_AXES), hair = out[1] | 0;
    let hat = 0;
    if (hair >= 6 && hair <= 8) { hat = hair - 5; out[1] = 1; }
    else if (hair >= 9 && hair <= 11) out[1] = hair - 3;
    out[OLD_AXES] = hat;
    return out;
  }
  // Sem visual (ou inválido): sorteia um a partir do id. Valores fora da faixa dão a volta.
  function norm(sk, id) {
    if (!Array.isArray(sk) || sk.length < OLD_AXES) return hashSkin(id || 1);
    if (sk.length < N.length) sk = migrate(sk);
    return N.map((n, i) => ((sk[i] | 0) % n + n) % n);
  }
  // ---------- sprites HD-2D (grade autoral 33x54 = 3 subpixels por pixel do mundo, virado para a direita) ----------
  // Chibi: cabeça grande (~40% da altura), corpo compacto, mãos e pés legíveis. Cada parte é uma região:
  // a luz, a luz de contorno, o contorno colorido e o AA vêm de hd2d.js (finish). Só o braço da arma
  // (o da frente) é desenhado pelo game.js, porque gira com a mira.
  const HD = (typeof module !== 'undefined' && module.exports) ? require('./hd2d') : window.HD2D;
  const SUB = 3;                       // subpixels por pixel do mundo
  const GW = 33, GH = 54;              // 11 x 18 pixels do mundo (a hitbox não muda)
  const LINE = '#2b1d2a', WHITE = '#fffaf0';
  const tint = (h, f) => sh(h, f);
  const blend = (a, b, f) => HD.mix(RGB(a), RGB(b), f);

  // Emotes com pose de corpo (índices de C.EMOTES): GG, VEM, BORA, CALMA = braço para cima;
  // KKKKK, VACILOU = risada; ♪ ♫ = dancinha; F, FOI MAL, CORAÇÃO PARTIDO = mão no rosto.
  const EMOTE_POSE = { 0: 'up', 2: 'up', 7: 'up', 8: 'up', 1: 'laugh', 5: 'laugh', 3: 'dance', 4: 'sad', 6: 'sad', 11: 'sad' };
  // pose a partir do que o jogo sabe: {moving, t, jz, rising, dash, look, emote}
  function poseOf(o = {}) {
    const t = o.t || 0, look = o.look > 0 ? 1 : o.look < 0 ? -1 : 0;
    const em = EMOTE_POSE[o.emote];
    if (o.dash) return { k: 'dash', f: 0, look };
    if (o.jz > 0.5) return { k: o.rising === false ? 'fall' : 'jump', f: 0, look: 0 };
    if (em) return { k: em, f: Math.floor(t * 5) % 2, look: 0 };
    if (o.moving) return { k: 'walk', f: Math.floor(t * 10) % 4, look };
    return { k: 'idle', f: Math.floor(t * 1.6) % 2, look };
  }

  // ---------- personagens montados a partir das folhas PNG (public/arte/personagens) ----------
  // Cada opção (cabelo "Longo", roupa "Terno"...) é um PNG com os 17 quadros de QUADROS lado a lado e uma linha
  // por camada da categoria (FOLHAS). As camadas de todas as folhas são empilhadas na ORDEM abaixo. Cores
  // "marcador" (personagens.json) viram a pele, o cabelo ou a roupa do jogador: cor * a + k em cada canal.
  // Alfa 255 = material (ganha luz no acabamento do hd2d.js); alfa 254 = detalhe pintado sobre o material da
  // camada (conta como a mesma parte); alfa 128-253 = detalhe solto. Detalhe tem a cor exata (sem luz).
  // A luz por parte considera "parte" = mesma camada e mesma cor no PNG. Guia: docs/ARTE-PERSONAGENS.md.
  const QUADROS = [['idle', 0], ['idle', 1], ['walk', 0], ['walk', 1], ['walk', 2], ['walk', 3], ['jump', 0], ['fall', 0], ['dash', 0],
    ['up', 0], ['up', 1], ['laugh', 0], ['laugh', 1], ['dance', 0], ['dance', 1], ['sad', 0], ['sad', 1]];
  const FOLHAS = {
    corpo: { camadas: ['mao', 'cabeca', 'olhos', 'orelha'] },          // pele (tom vem do marcador de pele)
    cabelo: { eixo: 1, camadas: ['cabeloTras', 'cabelo'] },
    barba: { eixo: 3, camadas: ['barbaPeito', 'barba'] },
    roupa: { eixo: 4, camadas: ['capuz', 'manga', 'tronco'] },
    calca: { eixo: 5, camadas: ['pernaTras', 'pernaFrente', 'quadril'] },
    acessorio: { eixo: 6, camadas: ['acessorio'] },
    chapeu: { eixo: 7, camadas: ['chapeu'] },
    calcado: { eixo: 8, camadas: ['peTras', 'peFrente'] },
    costas: { eixo: 9, camadas: ['costas', 'alca'] },
  };
  // de trás para a frente; TIME = faixa do time no ombro (desenhada aqui, não é arte)
  const ORDEM = ['costas', 'cabeloTras', 'capuz', 'pernaTras', 'peTras', 'manga', 'mao', 'pernaFrente', 'peFrente', 'quadril', 'tronco',
    'alca', 'TIME', 'barbaPeito', 'cabeca', 'olhos', 'barba', 'cabelo', 'orelha', 'chapeu', 'acessorio'];
  const BRACO_NA_FRENTE = ['laugh', 'sad'];      // risada e "mão no rosto": o braço de trás vem por cima de tudo
  const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const arquivoDe = (cat, op) => op === null || op === undefined ? cat + '.png' : `${cat}/${op}-${slug(OPTIONS[FOLHAS[cat].eixo].names[op])}.png`;
  const arquivos = () => Object.entries(FOLHAS).flatMap(([cat, d]) => d.eixo === undefined ? [arquivoDe(cat)] : OPTIONS[d.eixo].names.map((_, i) => arquivoDe(cat, i)));
  const QIDX = new Map(QUADROS.map(([k, f], i) => [k + f, i]));
  const CAMADA = new Map();
  for (const [cat, d] of Object.entries(FOLHAS)) d.camadas.forEach((c, row) => CAMADA.set(c, { cat, row }));

  // arte carregada: {ombro, opcoes, folhas: Map(arquivo -> {width, height, data}), marcas: Map(rgb -> marcador)}
  let ARTE = null, limparCache = () => {};
  function usarArte(manifesto, folhas) {
    if (!manifesto || !Array.isArray(manifesto.grade) || manifesto.grade[0] !== GW || manifesto.grade[1] !== GH) throw Error('personagens.json inválido');
    const marcas = new Map();
    for (const m of manifesto.marcadores || []) { const c = HD.hex2rgb(m.cor); marcas.set((c[0] << 16) | (c[1] << 8) | c[2], m); }
    ARTE = { ombro: manifesto.ombro || [], opcoes: manifesto.opcoes || {}, folhas, marcas };
    limparCache();
  }
  const VIZ = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [-2, 0], [2, 0], [0, 2]];
  const troca = (m, cor) => [0, 1, 2].map(i => Math.max(0, Math.min(255, Math.round(cor[i] * m.a[i] + m.k[i]))));

  function buildPlayer(sk, color, pose, team) {
    if (!ARTE) return null;
    const g = HD.grid(GW, GH), { R, D, layer } = g;
    const q = QIDX.get(pose.k + (pose.f | 0)) ?? 0, look = pose.look | 0;
    const cores = { roupa: RGB(color), pele: RGB(SKIN_TONES[sk[0]]), cabelo: RGB(HAIR_COLORS[sk[2]]), fixo: [0, 0, 0] };
    const op = cat => FOLHAS[cat].eixo === undefined ? null : sk[FOLHAS[cat].eixo];
    const meta = cat => ARTE.opcoes[arquivoDe(cat, op(cat))] || {};
    const semOrelha = meta('cabelo').escondeOrelha || meta('chapeu').escondeOrelha;
    const ordem = BRACO_NA_FRENTE.includes(pose.k) ? ORDEM.filter(c => c !== 'manga' && c !== 'mao').concat(['manga', 'mao']) : ORDEM;
    const regioes = new Map();
    let proxima = 100;                    // as regiões do grid (layer) ficam abaixo de 100
    for (const nome of ordem) {
      if (nome === 'TIME') {
        const o = ARTE.ombro[q];
        if (team && o) { layer(); R(o[0], o[1], 5, 4, team); R(o[0], o[1] + 4, 5, 1, tint(team, 0.65), D); }
        continue;
      }
      if (nome === 'orelha' && semOrelha) continue;
      const { cat, row } = CAMADA.get(nome), file = arquivoDe(cat, op(cat)), img = ARTE.folhas.get(file);
      if (!img) continue;
      const info = ARTE.opcoes[file] || {}, luz = info.luz !== false;
      const dy = nome === 'olhos' || info.olhar ? look : 0;   // olhar para cima/baixo move olhos (e óculos)
      const d = img.data, W = img.width, x0 = q * GW, y0 = row * GH;
      if (x0 + GW > W || y0 + GH > img.height) continue;
      for (let y = 0; y < GH; y++) {
        const ty = y + dy;
        if (ty < 0 || ty >= GH) continue;
        for (let x = 0; x < GW; x++) {
          const o = ((y0 + y) * W + x0 + x) * 4, a = d[o + 3];
          if (a < 128) continue;
          const raw = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2], m = ARTE.marcas.get(raw);
          const cor = m && cores[m.canal] ? troca(m, cores[m.canal]) : [d[o], d[o + 1], d[o + 2]];
          const key = nome + ':' + raw;
          let r = regioes.get(key);
          if (!r) regioes.set(key, r = proxima++);
          const i = ty * GW + x;
          g.px[i] = cor;
          if (a === 255 && luz) { g.det[i] = 0; g.reg[i] = r; continue; }
          g.det[i] = 1;
          // detalhe sobre o material da camada (alfa 254): fica na parte do material vizinho, como um risco pintado nela
          if (a === 254 && luz) {
            // a parte que mais aparece em volta (8 vizinhos; se nenhum, 2 pixels de distância)
            const conta = new Map();
            for (const [ox, oy] of VIZ) {
              if (conta.size && (Math.abs(ox) === 2 || Math.abs(oy) === 2)) break;
              const nx = x + ox, ny = y + oy;
              if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
              const n = ((y0 + ny) * W + x0 + nx) * 4;
              if (d[n + 3] === 255) { const nk = nome + ':' + ((d[n] << 16) | (d[n + 1] << 8) | d[n + 2]); conta.set(nk, (conta.get(nk) || 0) + 1); }
            }
            let topo = null;
            for (const [nk, c] of conta) if (!topo || c > conta.get(topo)) topo = nk;
            if (topo) { let nr = regioes.get(topo); if (!nr) regioes.set(topo, nr = proxima++); r = nr; }
            g.reg[i] = r;
          } else if (!g.reg[i]) {
            // detalhe solto: sem nada embaixo, entra na parte de um material vizinho da mesma camada (se houver)
            for (const [ox, oy] of VIZ.slice(0, 4)) {
              const nx = x + ox, ny = y + oy;
              if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
              const n = ((y0 + ny) * W + x0 + nx) * 4;
              if (d[n + 3] === 255) { const nk = nome + ':' + ((d[n] << 16) | (d[n + 1] << 8) | d[n + 2]); let nr = regioes.get(nk); if (!nr) regioes.set(nk, nr = proxima++); r = nr; break; }
            }
            g.reg[i] = r;
          }
        }
      }
    }
    return g;
  }

  // ---------- zumbis (mesma grade, contorno, luz e animação dos personagens) ----------
  // kind 0 Zumbi, 1 Corredor, 2 Brutamontes. v (0-3) varia roupa e cabelo.
  // frame: 0 parado, 1-4 andando/correndo, 5 mordendo. Os olhos brilham (posições em g.eyes).
  const ROT = { blood: '#8e2430', bloodD: '#5e1620', dark: '#251621', bone: '#efe6c8' };
  function buildWalker(kind, v, frame) {
    const g = HD.grid(GW, GH), { P, D, R, E, RR, L, layer, X } = g;
    const runner = kind === 1, bite = frame === 5, step = frame >= 1 && frame <= 4 ? frame - 1 : -1;
    const skin = runner ? '#c89a80' : '#93b86e', skD = tint(skin, 0.78);
    const eye = runner ? '#ff4a3a' : '#f6ffd8';
    const top = runner ? ['#c4402f', '#d07a2a', '#3f7f8a', '#7a8a3a'][v] : ['#4a6a98', '#6a5040', '#56663a', '#6e3a4a'][v];
    const pants = runner ? '#3a3a34' : ['#3d4a6a', '#4a4238', '#3c4436', '#4e4a5a'][v];
    const hair = runner ? ['#5a3a26', '#3a2a22', '#7a5030', '#2a2020'][v] : ['#2e3a30', '#3a3030', '#4a4a40', '#2a2622'][v];
    // pose
    let lean = runner ? 3 : 1, by = 0, near = { dx: 0, lift: 0 }, far = { dx: 0, lift: 0 };
    if (step >= 0) {
      const a = runner ? 5 : 2;
      const s = [[a, -a, 0, runner ? 3 : 1, 0], [0, 0, 0, runner ? 3 : 1, -1], [-a, a, runner ? 3 : 1, 0, 0], [0, 0, runner ? 3 : 1, 0, -1]][step];
      near = { dx: s[0], lift: s[2] }; far = { dx: s[1], lift: s[3] }; by = s[4];
    }
    if (bite) lean += 2;
    const hx = 18 + lean, hy = 17 + by + (runner ? 1 : 2), tx = 10 + Math.floor(lean / 2), ty = 28 + by;
    const inHead = (x, y) => ((x - hx) / 9.85) ** 2 + ((y - hy) / 9.35) ** 2 <= 1;
    // braço de trás: o zumbi estende os dois para a frente; o corredor balança
    const arm = (sx, sy, ex, ey, cl, sk) => {
      layer(); L(sx, sy, sx + (ex - sx) * 0.4, sy + (ey - sy) * 0.4, cl, 4);
      layer(); L(sx + (ex - sx) * 0.4, sy + (ey - sy) * 0.4, ex, ey, sk, 3);
      layer(); E(ex, ey, 2, 1.8, sk); D(ex + 2, ey - 1, sk); D(ex + 2, ey + 1, sk);
    };
    const sw = step < 0 ? 0 : [2, 0, -2, 0][step];
    if (runner && !bite) arm(tx + 4, ty + 3, tx - 3 - sw * 2, ty + 9, tint(top, 0.75), skD);
    else arm(tx + 4, ty + 3, 30, ty + 2 + (bite ? -4 : 0) + sw / 2, runner ? skD : tint(top, 0.75), skD);
    // pernas
    const leg = (cx, o, col) => {
      layer(); const footTop = 50 - o.lift;
      R(cx - 2 + Math.round(o.dx / 2), 42 + by, 5, footTop - 42 - by + 1, col);
      R(cx - 2 + o.dx, footTop - 2, 5, 3, col);
      if (runner) { layer(); R(cx - 2 + o.dx, footTop - 3, 5, 4, o === far ? skD : skin); }
      layer();
      const bare = runner || v === 3;
      RR(cx - 2 + o.dx, footTop + 1, 7, 3, 1, bare ? (o === far ? skD : skin) : (o === far ? '#3a2c26' : '#5a4232'));
      if (bare) { D(cx + 3 + o.dx, footTop + 1, skD); D(cx + 1 + o.dx, footTop + 1, skD); }
    };
    leg(14, far, tint(pants, 0.75));
    leg(20, near, pants);
    if (!runner) { D(21 + near.dx, 46 + by, skin); D(22 + near.dx, 46 + by, skD); D(21 + near.dx, 47 + by, skD); }   // rasgo no joelho
    layer(); RR(tx + 1, 39 + by, 13, 4, 1, pants);
    // tronco
    layer();
    if (runner) {                                                                     // regata vermelha rasgada
      RR(tx, ty, 15, 12, 3, top); layer(); R(tx + 1, ty, 3, 3, skin); R(tx + 11, ty, 3, 3, skin);
      for (let x = tx + 1; x < tx + 14; x += 3) X(x, ty + 11);
      D(tx + 6, ty + 5, ROT.blood); D(tx + 7, ty + 6, ROT.bloodD); D(tx + 11, ty + 8, ROT.blood);
    } else {                                                                          // jaqueta aberta sobre camiseta cinza
      RR(tx, ty, 15, 12, 3, top); layer(); R(tx + 8, ty + 1, 4, 11, '#8a8a86');
      for (let x = tx; x < tx + 15; x += 2) X(x, ty + 12);                             // barra esfarrapada
      X(tx, ty + 11); X(tx + 14, ty + 11);
      D(tx + 3, ty + 6, skin); D(tx + 4, ty + 6, skD); D(tx + 3, ty + 7, skD);          // buraco
      D(tx + 9, ty + 7, ROT.blood); D(tx + 10, ty + 8, ROT.bloodD); D(tx + 9, ty + 3, ROT.blood);
    }
    // cabeça pendendo para a frente
    layer(); R(hx - 3, ty - 3, 5, 4, skD);
    layer(); E(hx, hy, 9.5, 9, skin);
    layer(); E(hx - 5, hy + 1, 1.5, 2, skin); D(hx - 5, hy + 2, ROT.blood);           // orelha mordida
    for (const [x, y] of [[-3, -4], [-6, 3], [4, -6], [-1, 5]]) D(hx + x, hy + y, skD); // manchas
    // olhos fundos que brilham
    g.eyes = [];
    for (const ex of [hx + 1, hx + 6]) {
      E(ex + 0.5, hy + 1.5, 2, 2, blend(skin, '#2a1630', 0.55), null, D);           // órbita funda (sombra, não moldura)
      R(ex, hy + 1, 2, 2, eye, D); D(ex, hy + 1, runner ? '#ffd0c0' : '#ffffff'); g.eyes.push([ex + 0.5, hy + 1.5]);
    }
    R(hx, hy - 2, 3, 1, skD, D); R(hx + 5, hy - 2, 3, 1, skD, D);                     // sobrancelha caída
    // boca aberta com dentes
    const open = bite ? 4 : 3;
    R(hx + 2, hy + 5, 6, open, ROT.dark, D);
    for (let x = hx + 2; x < hx + 8; x += 2) D(x, hy + 5, ROT.bone);
    D(hx + 3, hy + 4 + open, ROT.bone); D(hx + 6, hy + 4 + open, ROT.bone);
    D(hx + 8, hy + 6, ROT.blood); D(hx + 8, hy + 7, ROT.bloodD);
    // cabelo desgrenhado (o do corredor voa para trás)
    layer();
    E(hx - 1, hy - 4, 10, 6.5, hair, (x, y) => y <= hy - 3 - (x > hx + 4 ? 2 : 0) || x < hx - 6);
    const spikes = runner ? [[-12, -6], [-13, -2], [-10, -10], [-6, -12], [-1, -12], [3, -11]] : [[-8, -9], [-3, -11], [2, -11], [6, -9], [-10, -3], [8, -5]];
    for (const [dx, dy] of spikes) L(hx + dx * 0.6, hy + dy * 0.6, hx + dx, hy + dy, hair, 2);
    // braço da frente
    if (runner && !bite) arm(tx + 9, ty + 3, tx + 17 + sw * 2, ty + 6 - Math.abs(sw), top, skin);
    else arm(tx + 9, ty + 4, 32, ty + 4 + (bite ? -4 : 0) - sw / 2, runner ? skin : top, skin);
    return g;
  }
  // Brutamontes: grade maior (45x66 = 15x22 do mundo), cabeça pequena entre os ombros, colete aberto,
  // punhos enormes com algemas e corrente.
  const BW = 45, BH = 66;
  function buildBrute(v, frame) {
    const g = HD.grid(BW, BH), { D, R, E, RR, L, layer } = g;
    const bite = frame === 5, step = frame >= 1 && frame <= 4 ? frame - 1 : -1;
    const skin = '#9b90b6', skD = tint(skin, 0.74), line = tint(skin, 0.45);
    const vest = ['#24222c', '#3a2a22', '#22302a', '#33242e'][v], pants = ['#383a4a', '#3a342e', '#34383a', '#3a3040'][v];
    const iron = '#7a6450', ironD = '#4e3e32', eye = '#ffa22a';
    const sw = step < 0 ? 0 : [2, 0, -2, 0][step], by = step === 1 || step === 3 ? -1 : 0;
    const near = { dx: step < 0 ? 0 : [3, 0, -3, 0][step], lift: step === 3 ? 2 : 0 }, far = { dx: -near.dx, lift: step === 1 ? 2 : 0 };
    const lean = bite ? 3 : 1;
    const arm = (sx, sy, fx, fy, col, front) => {
      layer(); L(sx, sy, (sx + fx) / 2, (sy + fy) / 2, col, 8);
      layer(); L((sx + fx) / 2, (sy + fy) / 2, fx, fy - 3, col, 7);
      layer(); R(fx - 4, fy - 6, 9, 3, front ? iron : ironD); D(fx - 3, fy - 6, '#a08a70');        // algema
      layer(); E(fx, fy + 1, front ? 5 : 4.5, 4.5, col);                                       // punho
      D(fx + 1, fy, tint(col, 0.75)); D(fx + 3, fy, tint(col, 0.75));
      if (!bite) for (let i = 0; i < 5; i++) {                                                  // corrente solta da algema
        const cx = fx - 6 - Math.floor(i / 2), cy = fy - 4 + i * 2;
        D(cx, cy, i % 2 ? '#6a6a76' : '#b4b4c0'); D(cx, cy + 1, '#4a4a54');
      }
    };
    // braço de trás
    if (bite) arm(12 + lean, 26, 38, 24, skD, false); else arm(12 + lean, 26, 9 + sw, 50, skD, false);
    // pernas grossas e pés descalços
    const leg = (cx, o, col, sk) => {
      layer(); const footTop = 61 - o.lift;
      L(cx, 46 + by, cx + o.dx, footTop - 1, col, 8);
      layer(); RR(cx - 4 + o.dx, footTop, 11, 5, 2, sk); D(cx + 4 + o.dx, footTop, tint(sk, 0.8));
    };
    leg(17, far, tint(pants, 0.75), skD);
    leg(28, near, pants, skin);
    layer(); RR(11, 42 + by, 23, 7, 2, pants); D(26, 50 + by, skin); D(27, 51 + by, skD);
    // tronco enorme: peito à mostra, colete aberto, corcunda
    layer(); RR(8 + lean, 20 + by, 28, 25, 7, skin);
    // colete aberto: painel das costas estreito, ombro coberto e a frente aberta mostrando o peito
    layer(); RR(8 + lean, 21 + by, 6, 22, 3, vest); RR(10 + lean, 20 + by, 14, 5, 2, vest);
    layer(); RR(30 + lean, 21 + by, 6, 21, 3, vest);
    for (let y = 26; y < 42; y += 4) D(10 + lean, y + by, tint(vest, 1.6));
    for (const [x, y] of [[21, 28], [27, 28], [22, 34], [26, 34], [22, 38], [26, 38]]) D(x + lean, y + by, tint(skin, 0.82));   // músculos
    R(20 + lean, 31 + by, 9, 1, tint(skin, 0.84), D); R(24 + lean, 32 + by, 1, 10, tint(skin, 0.86), D);
    D(19 + lean, 26 + by, ROT.blood); D(20 + lean, 27 + by, ROT.bloodD); D(30 + lean, 36 + by, ROT.blood);
    // cabeça pequena, careca, com cicatriz costurada, enfiada nos ombros
    const hx = 28 + lean, hy = 17 + by + (bite ? 2 : 0);
    layer(); R(hx - 6, hy + 4, 10, 5, skD);
    layer(); E(hx, hy, 7.5, 7.5, skin);
    for (let y = hy - 6; y <= hy + 1; y += 2) { D(hx - 3, y, line); D(hx - 4, y, line); D(hx - 2, y, line); }
    L(hx - 3, hy - 7, hx - 3, hy + 2, line, 1, D);
    R(hx + 1, hy - 2, 6, 1, skD, D);                                                            // testa franzida
    g.eyes = [];
    for (const ex of [hx + 1, hx + 5]) { R(ex - 1, hy - 1, 3, 2, ROT.dark, D); D(ex, hy - 1, eye); D(ex + 1, hy - 1, '#ffe0a0'); g.eyes.push([ex + 0.5, hy - 1]); }
    const open = bite ? 4 : 2;
    R(hx + 1, hy + 3, 6, open, ROT.dark, D); D(hx + 1, hy + 3, ROT.bone); D(hx + 4, hy + 3, ROT.bone); D(hx + 6, hy + 3, ROT.bone);
    D(hx + 2, hy + 2 + open, ROT.bone); D(hx + 5, hy + 2 + open, ROT.bone);
    // braço da frente
    if (bite) arm(30 + lean, 27, 42, 28, skin, true); else arm(31 + lean, 27, 35 - sw, 51, skin, true);
    return g;
  }
  const buildZombie = (kind, v, frame) => kind === 2 ? buildBrute(v, frame) : buildWalker(kind, v, frame);
  // No Node (testes) só a parte de dados e as grades puras: o resto depende do navegador.
  if (typeof module !== 'undefined' && module.exports) {
    // Node: lê as folhas na hora (testes e ferramentas). Sem arte, buildPlayer devolve null.
    const carregarDaPasta = (dir = require('path').join(__dirname, 'arte', 'personagens')) => {
      const fs = require('fs'), path = require('path'), PNG = require('../png');
      const manifesto = JSON.parse(fs.readFileSync(path.join(dir, 'personagens.json'), 'utf8'));
      const folhas = new Map();
      for (const f of arquivos()) { const file = path.join(dir, f); if (fs.existsSync(file)) folhas.set(f, PNG.decode(fs.readFileSync(file))); }
      usarArte(manifesto, folhas);
      return folhas.size;
    };
    try { carregarDaPasta(); } catch { ARTE = null; }
    module.exports = { OPTIONS, N, norm, migrate, hashSkin, COLORS, COLOR_NAMES, GW, GH, BW, BH, SUB, poseOf, EMOTE_POSE, buildPlayer, buildZombie,
      QUADROS, FOLHAS, ORDEM, arquivoDe, arquivos, usarArte, carregarDaPasta, SKIN_TONES, HAIR_COLORS, temArte: () => !!ARTE };
    return;
  }

  // ---------- canvas e cache ----------
  function toCanvas(gd, flip, flash) {
    const out = HD.finish(gd, { flip, flash });
    const c = document.createElement('canvas'); c.width = out.w; c.height = out.h;
    const ctx = c.getContext('2d'), img = ctx.createImageData(out.w, out.h);
    img.data.set(out.data); ctx.putImageData(img, 0, 0);
    // primeira linha com pixel (para a barra de vida dos zumbis ficar logo acima da cabeça)
    let top = 0;
    search: for (; top < out.h; top++) for (let x = 0; x < out.w; x++) if (out.data[(top * out.w + x) * 4 + 3]) break search;
    c.top = top;
    if (gd.eyes) c.eyes = gd.eyes.map(([x, y]) => [(flip ? gd.w - 1 - x : x) + 1, y + 1]);
    return c;
  }
  const cache = new Map(), MAX_CACHE = 2400;
  function cached(key, make) {
    let c = cache.get(key);
    if (!c) { if (cache.size > MAX_CACHE) cache.clear(); c = make(); cache.set(key, c); }
    return c;
  }
  limparCache = () => cache.clear();
  function sprite(sk, color, pose, flip, flash, team = '') {
    if (!ARTE) return null;              // folhas ainda carregando
    const key = sk.join(',') + color + pose.k + pose.f + pose.look + (flip ? 'f' : '') + (flash ? 'w' : '') + team;
    return cached(key, () => toCanvas(buildPlayer(sk, color, pose, team), flip, flash));
  }

  // posição na tela: pés (última linha da grade) em (x, y+7), centro da grade em x
  const place = (c, x, y) => [x - c.width / (2 * SUB), y + 7 - (c.height - 1) / SUB];

  // Desenha o personagem com os pés em (x, y+7). Retorna true se desenhou.
  // o: {moving, t, jz, flip, flash, team, rising, dash, look, emote}
  function draw(ctx, p, x, y, o) {
    const sk = norm(p.sk, p.id), pose = poseOf(o);
    const shirt = o.team || p.c || '#888';   // nos modos de time a roupa é da cor do time
    const c = sprite(sk, shirt, pose, o.flip, false, o.team || '');
    if (!c) return false;
    const [dx, dy] = place(c, x, y), w = c.width / SUB, h = c.height / SUB;
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, dx, dy, w, h);
    if (o.flash > 0) {
      const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, o.flash * 8);
      ctx.drawImage(sprite(sk, shirt, pose, o.flip, true, o.team || ''), dx, dy, w, h);
      ctx.globalAlpha = ga;
    }
    ctx.imageSmoothingEnabled = prev;
    return true;
  }

  // Carrega personagens.json e as folhas (a prévia solo traz tudo embutido em window.PP_ARTE).
  // Lê os bytes do PNG direto (png-leitor.js): o canvas mudaria cores de marcadores e detalhes.
  const PASTA = 'arte/personagens/';
  async function bytesDe(f) {
    const pre = window.PP_ARTE;
    const r = await fetch(pre ? pre.arquivos[f] : PASTA + f, { cache: 'no-cache' });
    if (!r.ok) throw Error(f + ': ' + r.status);
    return new Uint8Array(await r.arrayBuffer());
  }
  async function carregarArte() {
    try {
      const pre = window.PP_ARTE;
      const manifesto = pre ? pre.manifesto : await (await fetch(PASTA + 'personagens.json', { cache: 'no-cache' })).json();
      const lidas = await Promise.all(arquivos().map(f => bytesDe(f).then(PNGLeitor.ler).then(img => [f, img], err => { console.warn('[arte]', f, err && err.message); return null; })));
      usarArte(manifesto, new Map(lidas.filter(Boolean)));
    } catch (err) { console.warn('[arte] personagens não carregaram:', err && err.message); }
  }
  if (window.PNGLeitor) carregarArte();

  function zombieSprite(kind, v, frame, flip, flash) {
    return cached('z' + kind + v + frame + (flip ? 'f' : '') + (flash ? 'w' : ''), () => toCanvas(buildZombie(kind, v, frame), flip, flash));
  }
  const EYE_GLOW = ['246,255,216', '255,74,58', '255,162,42'];
  // Desenha o zumbi com os pés em (x, y+7), como os personagens. Devolve a altura visível (para a barra de vida).
  function drawZombie(ctx, z, x, y, o) {
    const c = zombieSprite(z.kind, z.v, o.frame, o.flip, false);
    const [dx, dy] = place(c, x, y), w = c.width / SUB, h = c.height / SUB;
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, dx, dy, w, h);
    if (o.flash > 0) {
      const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, o.flash * 8);
      ctx.drawImage(zombieSprite(z.kind, z.v, o.frame, o.flip, true), dx, dy, w, h);
      ctx.globalAlpha = ga;
    }
    // olhos que brilham: halo aditivo em subpixels em volta de cada olho
    if (c.eyes) {
      const op = ctx.globalCompositeOperation, col = EYE_GLOW[z.kind] || EYE_GLOW[0];
      ctx.globalCompositeOperation = 'lighter';
      for (const [ex, ey] of c.eyes) {
        const gx = dx + ex / SUB, gy = dy + ey / SUB;
        ctx.fillStyle = `rgba(${col},.16)`; ctx.fillRect(gx - 1, gy - 2 / 3, 2 + 1 / 3, 1 + 2 / 3);
        ctx.fillStyle = `rgba(${col},.28)`; ctx.fillRect(gx - 1 / 3, gy - 1 / 3, 1, 1);
      }
      ctx.globalCompositeOperation = op;
    }
    ctx.imageSmoothingEnabled = prev;
    return h - c.top / SUB;
  }

  // Braço da frente (o da arma), no referencial já girado para a mira: x para a frente, ombro em (0, 0).
  // Em subpixels (1/3 do pixel do mundo), com contorno, manga na cor da roupa e mão no tom da pele.
  // flipped = o contexto foi espelhado no eixo y (personagem olhando para a esquerda): a luz troca de lado.
  function drawArm(ctx, color, skinTone, flipped) {
    const u = 1 / SUB, top = flipped ? 3 * u : -4 * u, bot = flipped ? -4 * u : 3 * u;
    const c = HD.hex2rgb(color), s = HD.hex2rgb(skinTone), css = a => `rgb(${a[0]},${a[1]},${a[2]})`;
    ctx.fillStyle = LINE; ctx.fillRect(-u, -5 * u, 18 * u, 10 * u); ctx.fillRect(17 * u, -4 * u, u, 8 * u);
    ctx.fillStyle = css(c); ctx.fillRect(0, -4 * u, 9 * u, 8 * u);
    ctx.fillStyle = css(HD.mix(c, HD.LIGHT, 0.3)); ctx.fillRect(0, top, 9 * u, u);
    ctx.fillStyle = css(HD.mix(HD.mul(c, 0.72), HD.SHADE, 0.25)); ctx.fillRect(0, bot, 9 * u, u);
    ctx.fillStyle = css(s); ctx.fillRect(9 * u, -4 * u, 8 * u, 8 * u);
    ctx.fillStyle = css(HD.mix(s, HD.LIGHT, 0.3)); ctx.fillRect(9 * u, top, 8 * u, u);
    ctx.fillStyle = css(HD.mix(HD.mul(s, 0.74), HD.SHADE, 0.25)); ctx.fillRect(9 * u, bot, 8 * u, u);
    ctx.fillStyle = LINE; ctx.fillRect(16 * u, top, u, u); ctx.fillRect(16 * u, bot, u, u);   // dedos arredondados
  }

  // ---------- editor na tela de entrada ----------
  let mySkin = null, myColor = null;
  try { mySkin = JSON.parse(localStorage.getItem('pp_skin')); } catch {}
  mySkin = norm(mySkin, Math.floor(Math.random() * 9999) + 1);
  myColor = localStorage.getItem('pp_color');
  if (G0.OLD_COLORS && G0.OLD_COLORS.includes(myColor)) myColor = COLORS[G0.OLD_COLORS.indexOf(myColor)];   // paleta antiga: mesmo nome, tom novo
  if (!COLORS.includes(myColor)) myColor = COLORS[Math.floor(Math.random() * COLORS.length)];
  const save = () => { localStorage.setItem('pp_skin', JSON.stringify(mySkin)); localStorage.setItem('pp_color', myColor); };
  save();

  function buildEditor() {
    const host = document.getElementById('skin-editor');
    if (!host) return;
    host.innerHTML = '';
    const style = document.createElement('style');
    style.textContent = `
      #skin-editor { display: grid; grid-template-columns: 96px 1fr; gap: 6px 12px; margin: 14px 0 4px; align-items: start; }
      #skin-editor canvas { width: 96px; height: 132px; image-rendering: pixelated; display: block; background:
        radial-gradient(circle at 50% 75%, #33453a 0 40%, #1a2a1d 72%); border: 3px solid #6d6485; }
      .sk-rows { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 6px; }
      .sk-row { display: grid; grid-template-columns: 18px 1fr 18px; align-items: stretch; gap: 2px; }
      .sk-row div { background: #0d0b14; border: 1px solid #39334c; padding: 2px 3px; text-align: center; min-width: 0; }
      .sk-row small { display: block; font-size: 9px; color: #8d86a3; line-height: 1.1; }
      .sk-row span { display: block; font-size: 11px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.3; }
      .sk-row button { margin: 0; padding: 0; width: 18px; font-size: 9px; box-shadow: 2px 2px 0 #000; background: #6d6485; color: #fff; border: 2px solid #000; }
      .sk-row button:hover { background: #f1c40f; color: #000; }
      .sk-colors { grid-column: 1 / -1; display: grid; grid-template-columns: auto repeat(10, 1fr); gap: 4px; align-items: center; font-size: 11px; color: #8d86a3; }
      .sk-colors i { height: 16px; border: 2px solid #000; cursor: pointer; display: block; }
      .sk-colors i.on { outline: 2px solid #fff; outline-offset: 1px; }
      .sk-colors small { grid-column: 1 / -1; font-size: 10px; color: #7d7694; text-align: right; margin-top: -2px; }
      .sk-rand { width: 94px; height: 24px; margin: 6px 0 0; padding: 0; font-size: 11px; background: #9b59b6; color: #fff; box-shadow: 2px 2px 0 #000; border: 2px solid #000; }
      .sk-title { grid-column: 1 / -1; font-size: 13px; color: #c9c2db; }
    `;
    host.appendChild(style);
    const title = document.createElement('div'); title.className = 'sk-title'; title.textContent = 'Seu personagem';
    host.appendChild(title);
    const left = document.createElement('div');
    const cvs = document.createElement('canvas'); cvs.width = 48; cvs.height = 66; left.appendChild(cvs);
    const rand = document.createElement('button'); rand.type = 'button'; rand.className = 'sk-rand'; rand.textContent = '🎲 Aleatório';
    left.appendChild(rand);
    host.appendChild(left);
    const rows = document.createElement('div'); rows.className = 'sk-rows'; host.appendChild(rows);
    const valueEls = [];
    OPTIONS.forEach((o, i) => {
      const r = document.createElement('div'); r.className = 'sk-row';
      r.innerHTML = `<button type="button" aria-label="anterior">◀</button><div><small>${o.label}</small><span></span></div><button type="button" aria-label="próximo">▶</button>`;
      const [prevB, nextB] = r.querySelectorAll('button');
      prevB.onclick = () => { mySkin[i] = (mySkin[i] - 1 + N[i]) % N[i]; refresh(); };
      nextB.onclick = () => { mySkin[i] = (mySkin[i] + 1) % N[i]; refresh(); };
      valueEls.push(r.querySelector('span'));
      rows.appendChild(r);
    });
    const sw = document.createElement('div'); sw.className = 'sk-colors';
    sw.innerHTML = '<span>Cor da roupa</span>';
    COLORS.forEach((c, i) => {
      const e = document.createElement('i'); e.style.background = c; e.title = COLOR_NAMES[i];
      e.onclick = () => { myColor = c; refresh(); };
      sw.appendChild(e);
    });
    const hint = document.createElement('small'); hint.textContent = 'nos modos de time, a roupa fica na cor do time'; sw.appendChild(hint);
    host.appendChild(sw);
    rand.onclick = () => { mySkin = N.map(n => Math.floor(Math.random() * n)); myColor = COLORS[Math.floor(Math.random() * COLORS.length)]; refresh(); };

    function refresh() {
      save();
      valueEls.forEach((el, i) => { el.textContent = OPTIONS[i].names[mySkin[i]]; });
      [...sw.querySelectorAll('i')].forEach((e, i) => e.classList.toggle('on', COLORS[i] === myColor));
    }
    refresh();
    // prévia animada 1:1 (1 pixel da grade = 1 pixel do canvas): parado, anda, pula, vira, acena
    const g = cvs.getContext('2d');
    (function anim(now) {
      if (document.getElementById('login').style.display === 'none') { requestAnimationFrame(anim); return; }
      const t = now / 1000, phase = Math.floor(t / 2.2) % 5, local = t % 2.2;
      const moving = phase === 1 || phase === 3, flip = phase === 3 || phase === 4;
      const jz = phase === 2 ? Math.max(0, Math.sin(Math.min(1, local / 0.7) * Math.PI) * 5) : 0;
      const rising = local < 0.35;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cvs.width, cvs.height);
      g.setTransform(SUB, 0, 0, SUB, 0, 0); g.imageSmoothingEnabled = false;
      const x = 49 / 6, y = 22 - 7 - 2 / 3;             // pés na grade exata (sem meio pixel)
      HD.shadow(g, x, y + 6.5, 5.5, jz);
      const o = { moving, t, jz, rising, flip, flash: 0, emote: phase === 4 && local > 0.3 ? 0 : undefined };
      draw(g, { sk: mySkin, c: myColor }, x, y - jz, o);
      if (!(o.emote === 0)) {                             // braço da frente com a pistola
        g.save(); g.translate(x, y - jz); if (flip) g.scale(-1, 1);
        drawArm(g, myColor, SKIN_TONES[mySkin[0]], false);
        g.fillStyle = '#181922'; g.fillRect(4, -1, 6, 4 / 3); g.fillRect(4 + 1 / 3, 0, 1 + 1 / 3, 2);
        g.fillStyle = '#6a6a78'; g.fillRect(4 + 1 / 3, -2 / 3, 5, 1 / 3);
        g.restore();
      }
      requestAnimationFrame(anim);
    })(0);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildEditor); else buildEditor();

  window.SKINS = { draw, pronto: () => !!ARTE, recarregar: carregarArte, zombie: drawZombie, arm: drawArm, tone: p => SKIN_TONES[norm(p.sk, p.id)[0]],
    current: () => ({ skin: mySkin.slice(), color: myColor }), COLORS, OPTIONS };
})();
