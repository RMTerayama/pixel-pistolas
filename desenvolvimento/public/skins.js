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
  const PANTS = ['#2f4a7a', '#1f1f27', '#8c7a52', '#4b5a37', '#e4e4e4', '#6b2a2a', '#3d3d48'];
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

  function buildPlayer(sk, color, pose, team) {
    const [tone, hair, hcol, beard, outfit, pants, acc, hat, shoes, back] = sk;
    const g = HD.grid(GW, GH), { P, D, R, E, RR, L, layer } = g;
    const k = pose.k, f = pose.f | 0, look = pose.look | 0;
    const skin = SKIN_TONES[tone], skD = tint(skin, 0.8);
    const hc = HAIR_COLORS[hcol], hD = tint(hc, 0.72), hL = blend(hc, '#fff4dc', 0.35);
    const cl = color, clD = tint(cl, 0.72), clL = blend(cl, '#ffffff', 0.25);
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
    // ---- cabelo de trás (longo, rabo, black power) fica atrás do tronco
    layer();
    if (hair === 3) E(hx - 1, hy - 3, 13.5, 12, hc);
    if (hair === 4) { RR(hx - 12, hy - 4, 10, 25, 4, hc); layer(); for (let y = hy; y < hy + 18; y += 3) D(hx - 9, y, hD); }
    if (hair === 5) { E(hx - 12, hy + 5, 3, 8, hc); layer(); R(hx - 12, hy - 2, 3, 2, '#d64545'); }
    // moletom: capuz caído atrás da cabeça
    if (outfit === 4) { layer(); E(hx - 7, hy + 9, 6, 5, clD); }

    // ---- perna e pé de trás (mais escuros)
    const leg = (cx, o, col, shoeTint) => {
      layer();
      const top = 42 + by, footTop = 50 - o.lift;
      R(cx - 2 + Math.round(o.dx / 2), top, 5, Math.max(2, footTop - top + 1), col);
      R(cx - 2 + o.dx, footTop - 2, 5, 3, col);
      layer(); foot(cx - 2 + o.dx, footTop + 1, shoeTint);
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
    leg(14, far, pD, 0.8);

    // ---- braço de trás (atrás do tronco; na risada e no "mão no rosto" vem por cima, depois da cabeça)
    const sleeve = outfit === 1 ? skin : outfit === 3 ? '#4a5048' : cl;
    const backArm = () => {
      layer();
      const sx = tx + 2, sy = ty + 2, [hx2, hy2] = [hand[0] + lean, hand[1] + (k === 'up' || k === 'sad' || k === 'laugh' ? 0 : by)];
      const mx = sx + (hx2 - sx) * 0.45, my = sy + (hy2 - sy) * 0.45;
      L(sx, sy, mx, my, armFront ? sleeve : tint(sleeve, 0.8), 4);
      layer(); L(mx, my, hx2, hy2, armFront ? skin : skD, 3);
      layer(); E(hx2, hy2, 1.8, 1.8, armFront ? skin : skD);
    };
    if (!armFront) backArm();

    // ---- perna da frente, quadril e cinto
    leg(20, near, pc, 1);
    layer(); RR(tx + 1, 39 + by, 13, 5, 1, pc);
    layer(); R(tx + 1, 39 + by, 13, 1, '#2a2018'); D(tx + 9, 39 + by, '#e0bd5a');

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
    if (back === 2) { layer(); R(tx + 2, ty + 1, 2, 10, '#4a321c'); }                                                   // alça da mochila
    if (team) { layer(); R(tx + 10, ty, 5, 4, team); R(tx + 10, ty + 4, 5, 1, tint(team, 0.65), D); }                   // faixa do time no ombro
    if (beard === 5) { layer(); RR(hx + 1, ty - 2, 8, 6, 2, hc); }                                                      // barba de lenhador sobre o peito

    // ---- pescoço e cabeça
    layer(); R(hx - 2, ty - 3, 5, 4, skD);
    layer(); E(hx, hy, 10, 9.5, skin);
    // rosto (3/4 olhando para a direita): olhos grandes, brilho, bochecha, boca
    const ey = hy + 1 + look, closed = k === 'laugh' || k === 'sad';
    for (const ex of [hx + 1, hx + 6]) {
      if (closed) { D(ex, ey + 1, LINE); D(ex + 1, ey + 1, LINE); D(ex - (k === 'sad' ? 0 : 1), ey + (k === 'sad' ? 2 : 2), LINE); continue; }
      R(ex, ey, 2, 3, LINE, D); D(ex, ey, WHITE); D(ex + 1, ey + 2, '#5a4a6a');
    }
    R(hx + 1, ey - 2, 2, 1, hD, D); R(hx + 6, ey - 2, 3, 1, hD, D);                                                     // sobrancelhas
    D(hx + 8, hy + 4, blend(skin, '#ff6f6f', 0.3)); D(hx - 1, hy + 4, blend(skin, '#ff6f6f', 0.22));                     // bochechas
    D(hx + 9, hy + 3, skD);                                                                                            // nariz
    if (k === 'laugh') { R(hx + 3, hy + 5, 4, 2, '#5a1f28', D); R(hx + 4, hy + 6, 2, 1, '#e0707a', D); }
    else if (k === 'sad') R(hx + 4, hy + 7, 3, 1, '#6a2f2f', D);
    else { R(hx + 4, hy + 6, 3, 1, '#7a3434', D); D(hx + 7, hy + 5, '#7a3434'); }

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
    if (hair !== 3 && hair !== 4 && hat !== 2 && hat !== 5) { layer(); E(hx - 5, hy + 1, 1.6, 2.2, skin); D(hx - 5, hy + 1, skD); }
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
    module.exports = { OPTIONS, N, norm, migrate, hashSkin, COLORS, COLOR_NAMES, GW, GH, BW, BH, SUB, poseOf, EMOTE_POSE, buildPlayer, buildZombie };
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
  function sprite(sk, color, pose, flip, flash, team = '') {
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

  window.SKINS = { draw, zombie: drawZombie, arm: drawArm, tone: p => SKIN_TONES[norm(p.sk, p.id)[0]],
    current: () => ({ skin: mySkin.slice(), color: myColor }), COLORS, OPTIONS };
})();
