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
  // No Node (testes) só a parte de dados: o resto depende do navegador.
  if (typeof module !== 'undefined' && module.exports) { module.exports = { OPTIONS, N, norm, migrate, hashSkin, COLORS, COLOR_NAMES }; return; }

  // ---------- desenho do sprite (grade interna 18x30, virado para a direita) ----------
  const IW = 18, IH = 30, SW = IW + 2, SH = IH + 2;   // +1 de contorno em cada lado
  function build(sk, color, frame, flip, flash, team) {
    const [tone, hair, hcol, beard, outfit, pants, acc, hat, shoes, back] = sk;
    const px = new Array(IW * IH).fill(null);
    const P = (x, y, c) => { if (x >= 0 && y >= 0 && x < IW && y < IH && c) px[y * IW + x] = Array.isArray(c) ? c : RGB(c); };
    const R = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(x + i, y + j, c); };
    const skin = SKIN_TONES[tone], skS = sh(skin, 0.82), skD = sh(skin, 0.68);
    const hc = HAIR_COLORS[hcol], hD = sh(hc, 0.7), hL = sh(hc, 1.3);
    const cl = color, clD = sh(cl, 0.7), clL = sh(cl, 1.18), clDD = sh(cl, 0.5);
    const pc = PANTS[pants], pD = sh(pc, 0.72);

    // costas (atrás de tudo; o personagem olha para a direita, então as costas ficam à esquerda)
    switch (back) {
      case 1: { // capa que abre para baixo
        const cape = sh(cl, 0.55), capeD = sh(cl, 0.4);
        for (let y = 15; y <= 26; y++) { const w = 2 + Math.floor((y - 15) / 4); R(4 - w, y, w, 1, y % 4 === 3 ? capeD : cape); }
        R(4, 14, 3, 1, capeD); break;
      }
      case 2: // mochila
        R(0, 15, 4, 8, '#6b4a2a'); R(0, 15, 4, 1, '#8a6238'); R(1, 18, 2, 3, '#5a3a22'); P(1, 18, '#d4b04a'); break;
      case 3: // asas
        R(1, 11, 3, 9, '#f4f4f4'); R(0, 13, 1, 7, '#d8d8e0'); R(2, 10, 2, 1, '#ffffff');
        for (const y of [13, 16, 19]) P(1, y, '#c8c8d4'); R(2, 20, 2, 1, '#d8d8e0'); break;
      case 4: // jetpack (solta fogo quando está no ar)
        R(0, 14, 4, 9, '#8c8c98'); R(0, 14, 4, 1, '#b4b4c0'); R(1, 16, 2, 2, '#e74c3c'); R(1, 23, 2, 1, '#3d3d48');
        if (frame === 3) { P(1, 24, '#ffb347'); P(2, 24, '#ff6a3d'); P(1, 25, '#ffe08a'); P(2, 26, '#ffb347'); }
        break;
    }
    // pernas e calçados (frame: 0 parado, 1/2 andando, 3 no ar)
    const lUp = frame === 1 || frame === 3 ? 1 : 0, rUp = frame === 2 || frame === 3 ? 1 : 0;
    R(5, 24, 3, 4 - lUp, pD); R(10, 24, 3, 4 - rUp, pc);
    const foot = (x, y) => {           // (x, y) = canto superior esquerdo do pé (4 x 2)
      switch (shoes) {
        case 1: R(x, y, 4, 1, '#f0f0f0'); R(x, y + 1, 4, 1, '#9a9aa8'); P(x + 1, y, cl); break;            // tênis
        case 2: R(x, y - 2, 3, 2, '#5a3a22'); R(x, y, 4, 2, '#5a3a22'); R(x, y + 1, 4, 1, '#3b2a22'); P(x + 3, y, '#7a5236'); break; // bota
        case 3: R(x, y, 4, 1, skin); R(x, y + 1, 4, 1, '#3a7bd5'); P(x + 1, y, '#3a7bd5'); break;          // chinelo
        case 4: R(x, y - 2, 3, 2, '#1f1f27'); R(x, y, 4, 2, '#1f1f27'); P(x + 1, y - 2, '#55555f'); P(x + 1, y - 1, '#55555f'); R(x, y + 1, 4, 1, '#0e0e14'); break; // coturno
        case 5: R(x, y, 4, 1, cl); R(x, y + 1, 4, 1, '#f0f0f0'); P(x + 3, y, clL); break;                // tênis colorido
        default: R(x, y, 4, 2, '#3b2a22'); P(x + 3, y, '#5a4234');                                       // sapato
      }
    };
    foot(4, 28 - lUp); foot(10, 28 - rUp);
    // Costuras e volume nas pernas preservam a cor escolhida.
    R(5, 24, 1, 3 - lUp, sh(pc, 0.58)); R(11, 24, 1, 3 - rUp, sh(pc, 1.18));
    P(6, 26 - lUp, sh(pc, 0.9)); P(12, 26 - rUp, sh(pc, 0.85));
    // cinto
    R(4, 23, 10, 1, '#2a2018'); P(9, 23, '#d4b04a');
    // braço de trás
    R(3, 16, 1, 6, clDD); P(3, 22, skS);
    // tronco
    R(4, 15, 10, 8, cl); R(4, 15, 1, 8, clD); R(4, 22, 10, 1, clD); R(5, 15, 8, 1, clL);
    if (back === 2) { R(5, 15, 1, 8, '#4a321c'); }      // alça da mochila
    switch (outfit) {
      case 1: // regata
        R(4, 15, 2, 2, skin); R(12, 15, 2, 2, skin); R(3, 16, 1, 6, skS); break;
      case 2: // jaqueta aberta
        R(9, 15, 2, 8, '#e8e8e8'); R(8, 16, 1, 6, clDD); R(11, 16, 1, 6, clD); R(5, 15, 3, 1, clDD); R(12, 15, 2, 1, clDD); break;
      case 3: // colete tático
        R(4, 15, 10, 8, '#3d423b'); R(5, 15, 8, 7, cl); R(6, 18, 2, 2, clDD); R(10, 18, 2, 2, clDD); R(5, 21, 8, 1, clD); R(3, 16, 1, 6, '#2c302b'); break;
      case 4: // moletom com capuz
        R(2, 7, 2, 8, clD); R(3, 13, 3, 2, clD); R(6, 19, 6, 2, clD); P(9, 16, '#eeeeee'); P(9, 17, '#eeeeee'); P(11, 16, '#eeeeee'); break;
      case 5: // terno
        R(7, 15, 4, 8, '#eeeeee'); R(8, 15, 2, 6, '#b02a2a'); P(8, 21, '#801d1d'); R(6, 15, 1, 7, clDD); R(11, 15, 1, 7, clDD); break;
      case 6: // listrada
        for (let y = 16; y <= 22; y += 2) R(4, y, 10, 1, sh(cl, 1.55)); break;
      case 7: // havaiana
        for (const [x, y] of [[5, 16], [9, 17], [12, 16], [6, 19], [11, 20], [8, 21], [7, 17]]) { P(x, y, '#ffe08a'); P(x + 1, y, '#ff8fa3'); } break;
    }
    // pescoço e cabeça
    R(8, 14, 3, 1, skS);
    R(4, 4, 10, 10, skin); P(4, 4, null); P(13, 4, null); P(4, 13, null); P(13, 13, null);
    R(4, 5, 1, 8, skS); R(5, 13, 8, 1, skS);
    P(6, 8, skD); P(6, 9, skD); P(7, 9, skS);                  // orelha
    P(8, 6, sh(skin, 1.08)); P(9, 6, sh(skin, 1.08)); P(8, 12, skS);
    P(14, 9, skS); P(14, 10, skD);                             // nariz
    P(11, 8, '#ffffff'); P(11, 9, '#ffffff'); P(12, 8, '#1a1418'); P(12, 9, '#1a1418'); // olho
    P(11, 7, hD); P(12, 7, hD);                                // sobrancelha
    P(12, 11, '#8a4436'); P(13, 11, '#8a4436');                // boca

    // barba (antes do cabelo para costeletas ficarem por baixo do boné)
    switch (beard) {
      case 1: R(11, 10, 4, 1, hc); break;
      case 2: R(11, 10, 4, 1, hc); R(11, 12, 3, 2, hc); P(12, 12, hD); break;
      case 3: for (let y = 10; y <= 13; y++) for (let x = 7; x <= 13; x++) if ((x + y) % 2 === 0 && !(y === 11 && x >= 12)) P(x, y, skD); break;
      case 4: R(7, 8, 2, 3, hc); R(7, 11, 8, 3, hc); R(11, 10, 4, 1, hc); P(12, 11, '#8a4436'); P(13, 11, '#8a4436'); R(8, 13, 6, 1, hD); break;
      case 5: R(7, 8, 2, 3, hc); R(7, 11, 8, 3, hc); R(11, 10, 4, 1, hc); R(8, 14, 6, 3, hc); R(9, 17, 4, 1, hD); P(12, 11, '#8a4436'); P(10, 15, hL); break;
      case 6: R(10, 10, 6, 1, hc); P(10, 9, hc); P(15, 9, hc); break;
      case 7: R(7, 8, 2, 5, hc); break;
    }
    // cabelo
    switch (hair) {
      case 0: P(8, 5, sh(skin, 1.15)); P(9, 5, sh(skin, 1.15)); break;
      case 1: R(4, 3, 10, 2, hc); R(5, 2, 8, 1, hc); R(4, 5, 2, 5, hc); R(12, 5, 2, 1, hc); R(5, 2, 4, 1, hL); break;
      case 2: R(7, 0, 4, 5, hc); R(8, 0, 2, 1, hL); R(4, 5, 3, 1, skS); R(11, 5, 2, 1, skS); break;
      case 3: for (let y = 0; y <= 8; y++) for (let x = 1; x <= 16; x++) {
          const dx = (x - 8.5) / 7.8, dy = (y - 5) / 5.4; if (dx * dx + dy * dy <= 1 && !(x >= 8 && y >= 6)) P(x, y, (x + y) % 3 ? hc : hD);
        } R(2, 8, 4, 5, hc); P(4, 2, hL); P(6, 1, hL); break;
      case 4: R(4, 3, 10, 2, hc); R(5, 2, 8, 1, hc); R(2, 4, 4, 14, hc); R(2, 17, 3, 1, hD); R(12, 5, 2, 2, hc); R(5, 2, 4, 1, hL); break;
      case 5: R(4, 3, 10, 2, hc); R(5, 2, 8, 1, hc); R(4, 5, 2, 4, hc); R(1, 6, 3, 8, hc); R(1, 13, 2, 2, hD); P(3, 6, '#d44'); P(3, 7, '#d44'); break;
      case 6: R(5, 0, 9, 5, hc); R(11, 0, 4, 2, hc); R(13, 2, 2, 2, hD); R(4, 4, 2, 5, hc); R(6, 1, 4, 1, hL); break;
      case 7: R(4, 3, 10, 2, hc); R(5, 2, 8, 1, hc); R(4, 5, 2, 5, hc); R(10, 5, 5, 2, hc); R(12, 7, 3, 1, hc); R(5, 2, 4, 1, hL); break;
      case 8: for (let y = 1; y <= 5; y++) for (let x = 4; x <= 14; x++) if (y > 1 || (x > 4 && x < 14)) P(x, y, (x + y) % 2 ? hc : hL);
        R(3, 4, 3, 6, hc); for (let y = 5; y <= 9; y += 2) P(3, y, hL); break;
    }
    // chapéu (por cima do cabelo); boné, gorro e bandana usam a cor do cabelo, como antes
    switch (hat) {
      case 1: R(4, 1, 10, 4, hc); R(5, 0, 8, 1, hc); R(12, 4, 5, 2, hD); R(6, 1, 3, 1, hL); P(8, 2, '#ffffff'); break;   // boné
      case 2: R(4, 1, 10, 5, hc); R(4, 5, 10, 2, hD); R(8, 0, 2, 1, '#ffffff'); R(5, 2, 3, 1, hL); break;                // gorro
      case 3: R(4, 3, 10, 3, hc); R(5, 2, 8, 1, hc); R(1, 5, 3, 2, hc); R(0, 7, 3, 2, hD); P(9, 4, '#ffffff'); P(6, 4, '#ffffff'); break; // bandana
      case 4: { // coroa
        const gold = '#f1c40f', goldD = '#b8900a';
        R(4, 2, 10, 2, gold); R(4, 3, 10, 1, goldD); R(4, 1, 2, 1, gold); R(8, 0, 2, 2, gold); R(12, 1, 2, 1, gold);
        P(9, 2, '#e74c3c'); P(5, 2, '#3498db'); P(12, 2, '#2ecc71'); break;
      }
      case 5: R(3, 1, 12, 5, '#4b5a37'); R(4, 0, 10, 1, '#4b5a37'); R(3, 5, 12, 1, '#323c25'); R(6, 1, 4, 1, '#66784c'); R(4, 6, 1, 4, '#323c25'); break; // capacete
      case 6: R(6, 0, 7, 4, '#1f1f27'); R(6, 3, 7, 1, cl); R(3, 4, 12, 1, '#1f1f27'); P(7, 1, '#3d3d48'); break;           // cartola
      case 7: R(6, 1, 7, 3, '#8a5a2b'); P(9, 1, '#6b4420'); R(6, 3, 7, 1, '#4b2f1d'); R(2, 4, 15, 1, '#8a5a2b'); P(2, 3, '#8a5a2b'); P(16, 3, '#8a5a2b'); break; // caubói
    }
    // faixa do time no ombro e no braço (só nos modos com times)
    if (team) { R(10, 15, 4, 3, team); R(10, 17, 4, 1, sh(team, 0.7)); R(3, 16, 1, 3, team); }
    // acessório
    switch (acc) {
      case 1: R(10, 8, 4, 2, '#141418'); P(11, 8, '#6a6a7a'); R(7, 8, 3, 1, '#141418'); break;
      case 2: R(11, 8, 2, 2, '#141418'); P(10, 7, '#141418'); P(9, 6, '#141418'); P(8, 6, '#141418'); P(13, 7, '#141418'); break;
      case 3: R(10, 7, 4, 1, '#d4b04a'); R(10, 10, 4, 1, '#d4b04a'); P(10, 8, '#d4b04a'); P(10, 9, '#d4b04a'); P(13, 8, '#d4b04a'); P(13, 9, '#d4b04a'); P(11, 8, '#cfe8ff'); R(7, 8, 3, 1, '#d4b04a'); break;
      case 4: P(9, 6, '#b04a4a'); P(10, 7, '#b04a4a'); P(10, 8, '#c45a5a'); P(9, 10, '#b04a4a'); break;
      case 5: R(5, 2, 8, 1, '#2a2a33'); R(5, 7, 3, 4, '#2a2a33'); P(6, 8, cl); P(6, 9, cl); break;
      case 6: R(8, 10, 7, 4, cl); R(8, 13, 7, 1, clD); P(14, 9, cl); P(10, 11, clL); break;
      case 7: P(6, 11, '#f1c40f'); break;
    }

    return assemble(px, IW, IH, flip, flash);
  }
  // Monta o canvas com o contorno escuro de 1 pixel (o mesmo para gente e zumbi).
  function assemble(px, iw, ih, flip, flash) {
    const c = document.createElement('canvas'); c.width = iw + 2; c.height = ih + 2;
    const g = c.getContext('2d'); const img = g.createImageData(iw + 2, ih + 2); const d = img.data;
    const at = (x, y) => (x < 0 || y < 0 || x >= iw || y >= ih) ? null : px[y * iw + (flip ? iw - 1 - x : x)];
    for (let y = -1; y <= ih; y++) for (let x = -1; x <= iw; x++) {
      let col = at(x, y);
      if (!col && (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1))) col = flash ? [255, 255, 255] : [18, 14, 26];
      if (!col) continue;
      if (flash) col = [255, 255, 255];
      const i = ((y + 1) * (iw + 2) + (x + 1)) * 4;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  // Grade de pixels com os mesmos atalhos do personagem.
  function grid(iw, ih) {
    const px = new Array(iw * ih).fill(null);
    const P = (x, y, c) => { if (x >= 0 && y >= 0 && x < iw && y < ih && c) px[y * iw + x] = Array.isArray(c) ? c : RGB(c); };
    const R = (x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) P(x + i, y + j, c); };
    return { px, P, R };
  }

  // ---------- zumbis (mesma grade, contorno e luz dos personagens) ----------
  // kind 0 Zumbi, 1 Corredor, 2 Brutamontes. v (0-3) varia roupa e cabelo. frame: 0/1/2 andando, 3 mordendo.
  const ROT = { blood: '#8e2430', bloodD: '#5e1620', dark: '#2a1a26', bone: '#e8e0c4', eye: '#ffe36a', eyeR: '#ff4d3d' };
  const ZSHIRT = ['#5a7aa0', '#a0524a', '#b8a272', '#5e8455'];
  const ZHAIR = ['#3a3030', '#6b5a3a', '#8a8a80', '#4a2e22'];
  function buildWalker(kind, v, frame, flip, flash) {
    const { px, P, R } = grid(IW, IH);
    const runner = kind === 1;
    const skin = runner ? '#c2b47a' : '#8fb86a', skS = sh(skin, 0.82), skD = sh(skin, 0.64), skL = sh(skin, 1.12);
    const cloth = runner ? ['#d9822b', '#c4562f', '#7a8a3a', '#2f8f8a'][v] : ZSHIRT[v];
    const cD = sh(cloth, 0.68), cDD = sh(cloth, 0.48), cL = sh(cloth, 1.15);
    const pants = runner ? '#30303c' : ['#3d4a63', '#4a3f35', '#3c4436', '#55505e'][v], pD = sh(pants, 0.7);
    const hair = ZHAIR[v], hairD = sh(hair, 0.7);
    const bite = frame === 3, lean = runner || bite ? 1 : 0;      // corredor e mordida inclinam para a frente
    const sway = frame === 1 ? 1 : frame === 2 ? -1 : 0;
    // braço de trás estendido (mais escuro)
    const ay = (bite ? 14 : 16) - (frame === 2 ? 1 : 0);
    R(8 + lean, ay, 6, 2, sh(cloth, 0.45)); R(14 + lean, ay, 3, 2, skD); P(17, ay + (bite ? 0 : 1), skD);
    // pernas arrastadas: uma passada curta e outra que fica para trás
    const lUp = frame === 1 ? 1 : 0, rUp = frame === 2 ? 1 : 0;
    R(5, 24, 3, 4 - lUp, pD); R(10, 24, 3, 4 - rUp, pants);
    if (runner) { R(5, 26 - lUp, 3, 2, skS); R(10, 26 - rUp, 3, 2, skin); }      // bermuda: canela de fora
    else { P(11, 25 - rUp, skS); P(12, 25 - rUp, skD); }                          // rasgo no joelho
    const foot = (x, y, bare) => {
      if (bare) { R(x, y, 4, 2, skS); P(x + 3, y, skin); P(x, y + 1, skD); }
      else { R(x, y, 4, 2, '#3a2c26'); P(x + 3, y, '#5a463a'); P(x + 1, y + 1, '#241a18'); }
    };
    foot(4, 28 - lUp, v === 3 && !runner); foot(10, 28 - rUp, false);
    R(4, 23, 10, 1, '#2a2018');
    // tronco rasgado
    R(4 + lean, 15, 10, 8, cloth); R(4 + lean, 15, 1, 8, cD); R(5 + lean, 15, 8, 1, cL);
    for (let x = 4; x < 14; x += 2) P(x + lean, 22, x % 4 ? cD : null);           // barra esfarrapada
    P(7 + lean, 18, skS); P(8 + lean, 18, skD); P(8 + lean, 19, skS);             // buraco na roupa
    P(11 + lean, 20, ROT.blood); P(12 + lean, 20, ROT.bloodD); P(11 + lean, 21, ROT.bloodD); P(6 + lean, 16, ROT.blood);
    if (runner) {                                                                // capuz caído nas costas
      R(2 + lean, 12, 3, 4, cD); R(3 + lean, 15, 3, 2, cDD); P(9 + lean, 16, '#e8e8e8'); P(9 + lean, 17, '#e8e8e8');
    } else if (v === 1) { R(9 + lean, 15, 2, 8, cDD); P(9 + lean, 18, '#c9b98a'); } // camisa social aberta
    else if (v === 2) { for (let y = 16; y <= 21; y += 2) R(4 + lean, y, 10, 1, cD); } // listrada desbotada
    // pescoço e cabeça (cabeça pendendo para a frente)
    const hx = 4 + lean, hy = 4 + lean;
    R(hx + 4, hy + 10, 3, 1, skD);
    R(hx, hy, 10, 10, skin); P(hx, hy, null); P(hx + 9, hy, null); P(hx, hy + 9, null); P(hx + 9, hy + 9, null);
    R(hx, hy + 1, 1, 8, skS); R(hx + 1, hy + 9, 8, 1, skS);
    P(hx + 4, hy + 2, skL); P(hx + 5, hy + 2, skL);
    P(hx + 2, hy + 4, skD); P(hx + 2, hy + 5, skD); P(hx + 3, hy + 5, skS);          // orelha mordida
    P(hx + 3, hy + 2, skD); P(hx + 2, hy + 7, skD); P(hx + 4, hy + 8, skS);          // manchas
    R(hx + 6, hy + 3, 3, 3, ROT.dark);                                             // olheira funda
    P(hx + 7, hy + 4, v % 2 ? ROT.eyeR : ROT.eye); P(hx + 8, hy + 4, v % 2 ? '#ffb0a0' : '#fff6c0');
    R(hx + 6, hy + 2, 3, 1, skD);                                                  // sobrancelha caída
    P(hx + 10, hy + 5, skS); P(hx + 10, hy + 6, skD);                              // nariz
    // boca aberta com dentes; na mordida abre mais
    const open = bite ? 3 : 2;
    R(hx + 6, hy + 7, 4, open, ROT.dark); P(hx + 7, hy + 7, ROT.bone); P(hx + 9, hy + 7, ROT.bone); P(hx + 8, hy + 6 + open, ROT.bone);
    P(hx + 6, hy + 8 + open - 1, ROT.blood); P(hx + 6, hy + 9 + open - 1, ROT.bloodD);
    // cabelo ralo e desgrenhado
    R(hx, hy - 1, 6, 2, hair); P(hx + 6, hy - 1, hair); P(hx + 2, hy - 2, hair); P(hx + 5, hy - 2, hairD);
    R(hx, hy + 1, 2, 3, hair); P(hx + 1, hy + 4, hairD); P(hx + 8, hy - 1, hairD);
    if (v === 2) { R(hx + 3, hy - 1, 4, 1, skS); P(hx + 4, hy, skL); }             // careca no topo
    // braço da frente estendido com mão de dedos abertos
    const fy = (bite ? 15 : 18) + (sway > 0 ? -1 : 0);
    R(10 + lean, fy, 3, 2, cloth); R(10 + lean, fy + 1, 3, 1, cD);
    R(13 + lean, fy, 3, 2, skin); R(13 + lean, fy + 1, 3, 1, skS);
    P(16 + lean, fy - 1, skin); P(16 + lean, fy + 1, skS); P(17, fy, skin);
    P(14 + lean, fy, ROT.blood);
    return assemble(px, IW, IH, flip, flash);
  }
  // Brutamontes: grade maior (24x38) na mesma densidade de pixels, curvado, sem camisa e com macacão.
  const BW = 24, BH = 38;
  function buildBrute(v, frame, flip, flash) {
    const { px, P, R } = grid(BW, BH);
    const skin = '#a291c8', skS = sh(skin, 0.82), skD = sh(skin, 0.64), skL = sh(skin, 1.14), line = sh(skin, 0.42);
    const over = ['#3f5a7a', '#5a4a3a', '#4a5a3a', '#5a3a4a'][v], oD = sh(over, 0.68), oL = sh(over, 1.2);
    const bite = frame === 3, lUp = frame === 1 ? 1 : 0, rUp = frame === 2 ? 1 : 0;
    const swing = frame === 1 ? 1 : frame === 2 ? -1 : 0;
    // Braço comprido de gorila: ombro, antebraço grosso e punho perto do joelho.
    // Na mordida os dois braços sobem para a frente.
    const arm = (sx, sy, c, cS, cD, front) => {
      if (bite) {
        sx -= 4;
        R(sx, sy, 7, 4, c); R(sx, sy + 3, 7, 1, cS); R(sx + 7, sy - 1, 4, 5, c); R(sx + 7, sy + 3, 4, 1, cD);
        if (front) { P(sx + 10, sy, cS); P(sx + 10, sy + 2, cS); R(sx, sy - 1, 6, 1, line); }
        return;
      }
      R(sx, sy, 4, 6, c); R(sx + 3, sy, 1, 6, cS);                                  // braço
      R(sx + 1 + swing, sy + 6, 4, 6, c); R(sx + 4 + swing, sy + 6, 1, 6, cS);      // antebraço
      R(sx + swing, sy + 12, 6, 4, c); R(sx + swing, sy + 15, 6, 1, cD);            // punho fechado
      if (front) { P(sx + 2 + swing, sy + 13, cS); P(sx + 4 + swing, sy + 13, cS); R(sx - 1, sy, 1, 11, line); }
    };
    // braço de trás (mais escuro, atrás do corpo)
    arm(14, 14, skD, sh(skin, 0.55), sh(skin, 0.48), false);
    // pernas grossas e botas
    R(6, 29, 5, 6 - lUp, oD); R(13, 29, 5, 6 - rUp, over);
    for (const [x, up] of [[5, lUp], [12, rUp]]) { R(x, 35 - up, 7, 3, '#2a2220'); R(x, 35 - up, 7, 1, '#4a3a32'); P(x + 6, 36 - up, '#5a4a40'); }
    P(15, 31 - rUp, skS); P(16, 31 - rUp, skD);                                     // joelho rasgado
    // tronco largo com ombros arredondados e corcunda
    R(4, 15, 15, 14, skin); R(5, 14, 13, 1, skin); R(4, 15, 2, 14, skS); R(6, 14, 11, 1, skL);
    R(3, 16, 1, 9, skS); R(2, 18, 1, 5, skD);                                       // costas curvadas
    R(7, 19, 9, 1, skS); P(10, 18, skD); P(14, 18, skD);                            // peitoral
    for (let x = 7; x < 16; x += 2) P(x, 16, line);                                 // costura
    R(5, 22, 14, 7, over); R(5, 22, 14, 1, oL); R(5, 28, 14, 1, oD);
    R(7, 14, 2, 9, over); R(14, 14, 2, 9, over); P(7, 21, '#d8c060'); P(14, 21, '#d8c060');   // alças e botões
    R(9, 24, 4, 3, oD); P(10, 25, over);                                            // bolso
    P(12, 23, ROT.blood); P(13, 23, ROT.bloodD); P(9, 17, ROT.blood); P(10, 17, ROT.bloodD);
    // cabeça pequena, enfiada nos ombros e para a frente, separada por sombra
    const hx = 12, hy = bite ? 7 : 6;
    R(hx - 1, hy + 8, 8, 2, skD);                                                   // sombra do queixo no pescoço
    R(hx, hy, 9, 9, skin); P(hx, hy, null); P(hx + 8, hy, null); P(hx, hy + 8, null); P(hx + 8, hy + 8, null);
    R(hx, hy + 1, 1, 7, skS); R(hx + 1, hy + 8, 7, 1, skS); R(hx + 2, hy, 5, 1, skL);
    R(hx + 1, hy - 1, 5, 1, '#3a2e3e'); P(hx + 3, hy - 2, '#3a2e3e'); P(hx + 6, hy - 1, '#3a2e3e');   // tufos de cabelo
    for (let y = hy + 1; y < hy + 7; y += 2) P(hx + 3, y, line); R(hx + 2, hy + 2, 3, 1, line);       // cicatriz com pontos
    R(hx + 5, hy + 3, 3, 2, ROT.dark); P(hx + 6, hy + 3, ROT.eyeR); P(hx + 7, hy + 3, '#ffb0a0');
    R(hx + 4, hy + 2, 5, 1, skD);                                                   // testa franzida
    P(hx + 9, hy + 4, skS); P(hx + 9, hy + 5, skD);                                 // nariz
    const open = bite ? 3 : 2;
    R(hx + 4, hy + 6, 5, open, ROT.dark); P(hx + 5, hy + 6, ROT.bone); P(hx + 7, hy + 6, ROT.bone); P(hx + 6, hy + 5 + open, ROT.bone);
    P(hx + 4, hy + 6 + open, ROT.blood);
    // braço da frente
    arm(16, 15, skin, skS, skD, true);
    P(18, 20, ROT.blood);
    return assemble(px, BW, BH, flip, flash);
  }
  function zombieSprite(kind, v, frame, flip, flash) {
    const key = 'z' + kind + v + frame + (flip ? 'f' : '') + (flash ? 'w' : '');
    let c = cache.get(key);
    if (!c) { if (cache.size > 600) cache.clear(); c = kind === 2 ? buildBrute(v, frame, flip, flash) : buildWalker(kind, v, frame, flip, flash); cache.set(key, c); }
    return c;
  }
  // Desenha o zumbi com os pés em (x, y+7), como os personagens.
  function drawZombie(ctx, z, x, y, o) {
    const c = zombieSprite(z.kind, z.v, o.frame, o.flip, false);
    const w = c.width / 2, h = c.height / 2;
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, Math.round(x - w / 2), Math.round(y + 7 - h), w, h);
    if (o.flash > 0) {
      const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, o.flash * 8);
      ctx.drawImage(zombieSprite(z.kind, z.v, o.frame, o.flip, true), Math.round(x - w / 2), Math.round(y + 7 - h), w, h);
      ctx.globalAlpha = ga;
    }
    ctx.imageSmoothingEnabled = prev;
    return h;
  }
  const cache = new Map();
  function sprite(sk, color, frame, flip, flash, team = '') {
    const key = sk.join(',') + color + frame + (flip ? 'f' : '') + (flash ? 'w' : '') + team;
    let c = cache.get(key);
    if (!c) { if (cache.size > 600) cache.clear(); c = build(sk, color, frame, flip, flash, team); cache.set(key, c); }
    return c;
  }

  // Desenha o personagem com os pés em (x, y+7). Retorna true se desenhou.
  function draw(ctx, p, x, y, o) {
    const sk = norm(p.sk, p.id);
    const frame = o.jz > 0.5 ? 3 : o.moving ? 1 + (Math.floor(o.t * 8) % 2) : 0;
    const c = sprite(sk, p.c || '#888', frame, o.flip, false, o.team || '');
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, x - SW / 4, y + 7 - SH / 2, SW / 2, SH / 2);
    if (o.flash > 0) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, o.flash * 8); ctx.drawImage(sprite(sk, p.c || '#888', frame, o.flip, true, o.team || ''), x - SW / 4, y + 7 - SH / 2, SW / 2, SH / 2); ctx.globalAlpha = ga; }
    ctx.imageSmoothingEnabled = prev;
    return true;
  }

  // ---------- editor na tela de entrada ----------
  let mySkin = null, myColor = null;
  try { mySkin = JSON.parse(localStorage.getItem('pp_skin')); } catch {}
  mySkin = norm(mySkin, Math.floor(Math.random() * 9999) + 1);
  myColor = localStorage.getItem('pp_color');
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
      #skin-editor canvas { width: 88px; height: 132px; image-rendering: pixelated; display: block; background:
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
      .sk-rand { width: 94px; height: 24px; margin: 6px 0 0; padding: 0; font-size: 11px; background: #9b59b6; color: #fff; box-shadow: 2px 2px 0 #000; border: 2px solid #000; }
      .sk-title { grid-column: 1 / -1; font-size: 13px; color: #c9c2db; }
    `;
    host.appendChild(style);
    const title = document.createElement('div'); title.className = 'sk-title'; title.textContent = 'Seu personagem';
    host.appendChild(title);
    const left = document.createElement('div');
    const cvs = document.createElement('canvas'); cvs.width = 44; cvs.height = 66; left.appendChild(cvs);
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
    host.appendChild(sw);
    rand.onclick = () => { mySkin = N.map(n => Math.floor(Math.random() * n)); myColor = COLORS[Math.floor(Math.random() * COLORS.length)]; refresh(); };

    function refresh() {
      save();
      valueEls.forEach((el, i) => { el.textContent = OPTIONS[i].names[mySkin[i]]; });
      [...sw.querySelectorAll('i')].forEach((e, i) => e.classList.toggle('on', COLORS[i] === myColor));
    }
    refresh();
    // prévia animada: anda, para, vira de lado
    const g = cvs.getContext('2d');
    (function anim(now) {
      if (document.getElementById('login').style.display === 'none') { requestAnimationFrame(anim); return; }
      const t = now / 1000, phase = Math.floor(t / 2.5) % 4;
      const moving = phase === 1 || phase === 3, flip = phase >= 2, jz = (t % 2.5) > 2.2 && phase === 0 ? 1 : 0;
      g.clearRect(0, 0, cvs.width, cvs.height);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(12, 54, 20, 4);
      const fr = jz ? 3 : moving ? 1 + (Math.floor(t * 8) % 2) : 0;
      g.imageSmoothingEnabled = false;
      g.drawImage(sprite(mySkin, myColor, fr, flip, false), 2, 0 - (jz ? 4 : 0), SW * 2, SH * 2);
      // pistola na mão
      g.fillStyle = '#2a2a30'; g.fillRect(flip ? 6 : 28, 37 - (jz ? 4 : 0), 10, 3); g.fillRect(flip ? 13 : 29, 40 - (jz ? 4 : 0), 3, 3);
      g.fillStyle = '#6a6a78'; g.fillRect(flip ? 6 : 28, 37 - (jz ? 4 : 0), 10, 1);
      requestAnimationFrame(anim);
    })(0);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildEditor); else buildEditor();

  window.SKINS = { draw, zombie: drawZombie, tone: p => SKIN_TONES[norm(p.sk, p.id)[0]],
    current: () => ({ skin: mySkin.slice(), color: myColor }), COLORS, OPTIONS };
})();
