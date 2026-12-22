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
  function hex2rgb(h) { if (Array.isArray(h)) return h; const n = parseInt(String(h).slice(1, 7), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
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

  // Animação de cada emote (índice de C.EMOTES): k = pose, seq = ordem dos quadros, fps, pulo = altura do corpo em
  // pixels do mundo em cada passo da sequência (só visual: não é o pulo do jogo).
  const EMOTE_ANIM = {
    0: { k: 'up', seq: [0, 1, 2, 2, 1, 3], pulo: [0, 2, 5, 5.7, 2, 0], fps: 10 },                    // GG!: pula de braço erguido
    1: { k: 'laugh', seq: [0, 1, 0, 1, 0, 1, 2, 3, 2, 3], fps: 9 },                                  // KKKKK: ri para trás e se dobra de rir
    2: { k: 'chama', seq: [0, 1, 2, 1], fps: 8 },                                                    // VEM!: chama com a mão
    3: { k: 'dance', seq: [0, 1, 2, 3, 4, 5], pulo: [0, 2.3, 0, 0, 2.3, 0], fps: 8 },                // dancinha: seis passos
    4: { k: 'respeito', seq: [0, 0, 1, 1], fps: 3 },                                                 // F: mão no peito, cabeça baixa
    5: { k: 'laugh', seq: [2, 3, 2, 3, 0, 1], fps: 8 },                                              // VACILOU
    6: { k: 'sad', seq: [0, 0, 1, 1], fps: 5 },                                                      // FOI MAL: mão no rosto, balança a cabeça
    7: { k: 'up', seq: [3, 1], pulo: [0, 1.3], fps: 7 },                                             // BORA!: soco no ar
    8: { k: 'calma', seq: [0, 1, 2, 1], fps: 5 },                                                    // CALMA: abaixa a mão devagar
    9: { k: 'treme', seq: [0, 1], fps: 14 },                                                         // CAVEIRA: treme de medo
    10: { k: 'marra', seq: [0, 1, 2, 2, 1], fps: 7 },                                                // FOGO: mostra o muque
    11: { k: 'sad', seq: [2, 3, 2, 3, 2, 3, 1, 1], fps: 8 },                                         // CORAÇÃO PARTIDO: soluça
  };
  const EMOTE_POSE = Object.fromEntries(Object.entries(EMOTE_ANIM).map(([i, a]) => [i, a.k]));
  // idade = segundos desde que o emote começou -> { k, f, pulo } ou null
  function quadroEmote(i, idade = 0) {
    const a = EMOTE_ANIM[i]; if (!a) return null;
    const n = Math.floor(Math.max(0, idade) * a.fps + 1e-6) % a.seq.length;
    return { k: a.k, f: a.seq[n], pulo: a.pulo ? a.pulo[n] : 0 };
  }
  const RESPIRA = 2.4, CORRE = 2.5;      // segundos por respiração; voltas da corrida por segundo (2 passos cada)
  // cada jogador anima num ritmo deslocado, para não andarem nem piscarem todos juntos
  const fase = id => { let h = 0; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 997; return h / 997 * 7; };
  // número do passo da corrida: muda no instante em que um pé toca o chão (quadros walk0 e walk4)
  const passoDe = (id, t) => Math.floor((t + fase(id)) * CORRE * 2 + 1e-6);
  // pose a partir do que o jogo sabe: {moving, back, t, jz, rising, land, dash, dor, look, emote, emoteT}
  // back = anda para trás em relação à mira (a corrida toca ao contrário); land = acabou de cair do pulo
  function poseOf(o = {}) {
    const t = o.t || 0, look = o.look > 0 ? 1 : o.look < 0 ? -1 : 0;
    const em = quadroEmote(o.emote, o.emoteT ?? t);
    if (o.morto) return { k: o.morto, f: o.f | 0, look: 0 };             // morte: queda.js escolhe o quadro
    if (o.dash) return { k: 'dash', f: 0, look };
    if (o.dor) return { k: 'dor', f: 0, look: 0 };
    if (o.jz > 0.5) return { k: o.rising === false ? 'fall' : 'jump', f: 0, look: 0 };
    if (o.land) return { k: 'land', f: 0, look: 0 };
    if (em) return { k: em.k, f: em.f, look: 0 };
    if (o.moving) { const f = Math.floor(t * CORRE * 8 + 1e-6) % 8; return { k: 'walk', f: o.back ? (8 - f) % 8 : f, look }; }
    const volta = Math.floor(t / RESPIRA), resto = t - volta * RESPIRA;
    if (volta % 2 && resto < 0.13) return { k: 'piscar', f: 0, look };      // pisca uma vez a cada duas respirações
    return { k: 'idle', f: Math.floor(resto / RESPIRA * 6) % 6, look };
  }

  // ---------- personagens montados a partir das folhas PNG (public/arte/personagens) ----------
  // Cada opção (cabelo "Longo", roupa "Terno"...) é um PNG com os 55 quadros de QUADROS lado a lado e uma linha
  // por camada da categoria (FOLHAS). As camadas de todas as folhas são empilhadas na ORDEM abaixo. Cores
  // "marcador" (personagens.json) viram a pele, o cabelo ou a roupa do jogador: cor * a + k em cada canal.
  // Alfa 255 = material (ganha luz no acabamento do hd2d.js); alfa 254 = detalhe pintado sobre o material da
  // camada (conta como a mesma parte); alfa 128-253 = detalhe solto. Detalhe tem a cor exata (sem luz).
  // A luz por parte considera "parte" = mesma camada e mesma cor no PNG. Guia: docs/ARTE-PERSONAGENS.md.
  const QUADROS = [...[0, 1, 2, 3, 4, 5].map(f => ['idle', f]), ['piscar', 0], ...[0, 1, 2, 3, 4, 5, 6, 7].map(f => ['walk', f]),
    ['jump', 0], ['fall', 0], ['land', 0], ['dash', 0],
    ...Object.entries({ up: 4, laugh: 4, dance: 6, sad: 4, chama: 3, calma: 3, respeito: 2, marra: 3, treme: 2 }).flatMap(([k, n]) => Array.from({ length: n }, (_, f) => [k, f])),   // emotes
    ['dor', 0], ['voo', 0], ['voo', 1], ['caido', 0], ['caido', 1]];     // levou tiro; morte (queda.js deita o corpo)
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
  const BRACO_NA_FRENTE = ['laugh', 'sad', 'respeito', 'treme'];      // risada, mão no peito e "mão no rosto": o braço de trás vem por cima de tudo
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
    ARTE = { ombro: manifesto.ombro || [], opcoes: manifesto.opcoes || {}, risco: new Set(manifesto.risco || []), folhas, marcas };
    limparCache();
  }
  const RISCO = [47, 17, 60];
  const VIZ = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [-2, 0], [2, 0], [0, 2]];
  const troca = (m, cor) => [0, 1, 2].map(i => Math.max(0, Math.min(255, Math.round(cor[i] * m.a[i] + m.k[i]))));

  // so = nomes das camadas a montar (o chapéu que voa sozinho); sem ela, todas
  function buildPlayer(sk, color, pose, team, so) {
    if (!ARTE) return null;
    const g = HD.grid(GW, GH), { R, D, layer } = g;
    const q = QIDX.get(pose.k + (pose.f | 0)) ?? 0, look = pose.look | 0;
    const cores = { roupa: RGB(color), pele: RGB(SKIN_TONES[sk[0]]), cabelo: RGB(HAIR_COLORS[sk[2]]), fixo: [0, 0, 0] };
    const op = cat => FOLHAS[cat].eixo === undefined ? null : sk[FOLHAS[cat].eixo];
    const meta = cat => ARTE.opcoes[arquivoDe(cat, op(cat))] || {};
    const semOrelha = meta('cabelo').escondeOrelha || meta('chapeu').escondeOrelha;
    const ordem = BRACO_NA_FRENTE.includes(pose.k) ? ORDEM.filter(c => c !== 'manga' && c !== 'mao').concat(['manga', 'mao']) : ORDEM;
    // chapéu fechado: em cada coluna, a primeira linha do chapéu; o cabelo da frente não passa dela
    const topo = new Array(GW).fill(-1);
    if (meta('chapeu').prendeCabelo) {
      const img = ARTE.folhas.get(arquivoDe('chapeu', op('chapeu')));
      if (img) for (let x = 0; x < GW; x++) for (let y = 0; y < GH && topo[x] < 0; y++) if (img.data[(y * img.width + q * GW + x) * 4 + 3] >= 128) topo[x] = y;
      for (let x = GW - 2; x >= 0; x--) if (topo[x] < 0) topo[x] = topo[x + 1];
      for (let x = 1; x < GW; x++) if (topo[x] < 0) topo[x] = topo[x - 1];
    }
    const regioes = new Map();
    let proxima = 100;                    // as regiões do grid (layer) ficam abaixo de 100
    for (const nome of ordem) {
      if (so && !so.includes(nome)) continue;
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
      // risco de contato: arte já sombreada escurece a borda do que está embaixo, para a parte da frente se destacar
      if (!luz && ARTE.risco.has(nome)) {
        const tem = (x, y) => x >= 0 && y >= 0 && x < GW && y < GH && d[((y0 + y) * W + x0 + x) * 4 + 3] >= 128;
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
          const i = y * GW + x;
          if (!g.px[i] || tem(x, y) || !(tem(x + 1, y) || tem(x - 1, y) || tem(x, y + 1) || tem(x, y - 1))) continue;
          g.px[i] = HD.mix(HD.mul(g.px[i], 0.38), RISCO, 0.3).map(Math.round); g.det[i] = 1;
        }
      }
      for (let y = 0; y < GH; y++) {
        const ty = y + dy;
        if (ty < 0 || ty >= GH) continue;
        for (let x = 0; x < GW; x++) {
          const o = ((y0 + y) * W + x0 + x) * 4, a = d[o + 3];
          if (a < 128 || (nome === 'cabelo' && y < topo[x])) continue;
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

  // ---------- zumbis: desenhados em zumbis.js (volume em 5 tons). frame: 0 parado, 1-8 andando, 9 e 10 mordendo;
  // v (0-3) varia roupa e cabelo. Os olhos brilham (posições em grade.eyes).
  const Z = (typeof module !== 'undefined' && module.exports) ? require('./zumbis') : window.Zumbis, { BW, BH } = Z;
  const buildZombie = Z.desenha;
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
    module.exports = { OPTIONS, N, norm, migrate, hashSkin, COLORS, COLOR_NAMES, GW, GH, BW, BH, SUB, poseOf, passoDe, EMOTE_POSE, EMOTE_ANIM, quadroEmote, buildPlayer, buildZombie,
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
  const cache = new Map(), MAX_CACHE = 3600;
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

  // Fio claro de 1 subpixel em volta do boneco, para o contorno escuro não se perder em chão escuro (Temas.fio diz
  // a força em cada mapa). É a silhueta do próprio desenho, guardada junto dele
  function fioClaro(ctx, c, dx, dy, forca) {
    if (!c.fio) {
      const f = document.createElement('canvas'); f.width = c.width + 2; f.height = c.height + 2;
      const g = f.getContext('2d'); g.imageSmoothingEnabled = false;
      for (const [a, b] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(c, a, b);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff2d8'; g.fillRect(0, 0, f.width, f.height);
      g.globalCompositeOperation = 'destination-out'; g.drawImage(c, 1, 1);
      c.fio = f;
    }
    const ga = ctx.globalAlpha; ctx.globalAlpha = ga * forca;
    ctx.drawImage(c.fio, dx - 1 / SUB, dy - 1 / SUB, c.fio.width / SUB, c.fio.height / SUB); ctx.globalAlpha = ga;
  }

  // Desenha o personagem com os pés em (x, y+7). Retorna true se desenhou.
  // o: {moving, t, jz, flip, flash, team, rising, dash, look, emote, emoteT, fio}
  function draw(ctx, p, x, y, o) {
    const sk = norm(p.sk, p.id), pose = poseOf(o.t ? { ...o, t: o.t + fase(p.id) } : o);
    const shirt = o.team || p.c || '#888';   // nos modos de time a roupa é da cor do time
    const c = sprite(sk, shirt, pose, o.flip, false, o.team || '');
    if (!c) return false;
    const [dx, dy] = place(c, x, y), w = c.width / SUB, h = c.height / SUB;
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    if (o.fio) fioClaro(ctx, c, dx, dy, o.fio);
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
  // desenho com o ponto (cx, cy) da grade em (x, y), girado: pedaços soltos (queda.js)
  function solto(ctx, c, cx, cy, x, y, giro, flip) {
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.save(); ctx.translate(Math.round(x * SUB) / SUB, Math.round(y * SUB) / SUB); if (flip) ctx.scale(-1, 1); ctx.rotate(giro);
    ctx.drawImage(c, -(cx + 1) / SUB, -(cy + 1) / SUB, c.width / SUB, c.height / SUB);
    ctx.restore(); ctx.imageSmoothingEnabled = prev;
  }
  // só o chapéu, com o meio dele na origem do contexto
  function drawHat(ctx, p, team) {
    const sk = norm(p.sk, p.id), cor = team || p.c || '#888';
    if (!ARTE || !sk[7]) return;
    const c = cached('h' + sk[7] + cor, () => {
      const g = buildPlayer(sk, cor, { k: 'idle', f: 0, look: 0 }, '', ['chapeu']); let x0 = GW, x1 = 0, y0 = GH, y1 = 0;
      g.px.forEach((v, i) => { if (v) { const x = i % GW, y = (i / GW) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
      const img = toCanvas(g, false, false); img.meio = [(x0 + x1) / 2, (y0 + y1) / 2]; return img;
    });
    solto(ctx, c, c.meio[0], c.meio[1], 0, 0, 0, false);
  }
  // pedaço do zumbi ('cabeca', 'tronco' ou 'pernas'), com o centro dele em (x, y)
  function drawPiece(ctx, kind, v, frame, parte, centro, x, y, giro, flip) {
    const c = cached('p' + parte + kind + v + frame, () => toCanvas(buildZombie(kind, v, frame, parte), false, false));
    solto(ctx, c, centro[0], centro[1], x, y, giro, flip);
  }
  const EYE_GLOW = ['246,255,216', '255,74,58', '255,162,42'];
  // Desenha o zumbi com os pés em (x, y+7), como os personagens. Devolve a altura visível (para a barra de vida).
  function drawZombie(ctx, z, x, y, o) {
    const c = zombieSprite(z.kind, z.v, o.frame, o.flip, false);
    const [dx, dy] = place(c, x, y), w = c.width / SUB, h = c.height / SUB;
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    if (o.fio) fioClaro(ctx, c, dx, dy, o.fio);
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
  // Mesmo estilo das folhas: volume em 5 tons, contorno escuro. A luz vem sempre de cima e da esquerda da tela:
  // o desenho é refeito para 16 direções de mira (e fica em cache). p = jogador (a roupa decide a manga).
  const BW2 = 25, BH2 = 13, BX = 6, BY = 6, bracos = new Map();   // tela do braço e posição do ombro nela, em subpixels
  function desenhaBraco(cor, pele, manga, lx, ly) {
    const g = new Array(BW2 * BH2).fill(null), id = new Uint8Array(BW2 * BH2);
    const parte = (n, tons, x0, r0, x1, r1, dobra, faixa) => {     // dobra = x do vinco no tecido; faixa = tons da fita no braço
      const novos = [];
      for (let j = 0; j < BH2; j++) for (let i = 0; i < BW2; i++) {
        const x = i - BX, y = j - BY, t = Math.max(0, Math.min(1, (x - x0) / (x1 - x0 || 1))), r = r0 + (r1 - r0) * t;
        const ex = (x - x0 - (x1 - x0) * t) / r, ey = y / r, m = Math.hypot(ex, ey);
        if (m > 1) continue;
        const v = ex * lx + ey * ly + Math.sqrt(1 - m * m) * 0.55 - (x === dobra && y > -2 ? 0.4 : x === dobra + 1 && y > -3 ? -0.2 : 0);
        novos.push([j * BW2 + i, (faixa && x > 1 && x < 5 ? faixa : tons)[v > 0.9 ? 4 : v > 0.66 ? 3 : v > 0.26 ? 2 : v > -0.12 ? 1 : 0]]);
      }
      const meu = new Set(novos.map(a => a[0]));
      for (const [k] of novos) for (const v of [k - 1, k + 1, k - BW2, k + BW2]) if (g[v] && !meu.has(v) && id[v] !== n) { g[v] = HD.mix(HD.mul(g[v], 0.38), RISCO, 0.3); id[v] = n; }
      for (const [k, c] of novos) { g[k] = c; id[k] = n; }
    };
    const r = HD.tons(cor), s = HD.tons(pele);
    if (manga === 'longa') parte(2, r, 0, 4.9, 11, 3.2, 6);
    else if (manga === 'regata') parte(2, s, 0, 4.4, 12, 2.7, undefined, r);
    else { parte(1, s, 6, 3, 12, 2.7); parte(2, r, 0, 4.9, 4.4, 4.3, 3); }
    parte(4, s, 14.4, 3.6, 14.6, 3.6);
    const c = document.createElement('canvas'); c.width = BW2; c.height = BH2;
    const x = c.getContext('2d');
    g.forEach((v, k) => {
      const i = k % BW2, j = (k / BW2) | 0;
      if (v) x.fillStyle = `rgb(${v.map(Math.round).join(',')})`;
      else if ((i && g[k - 1]) || (i < BW2 - 1 && g[k + 1]) || g[k - BW2] || g[k + BW2]) x.fillStyle = LINE;
      else return;
      x.fillRect(i, j, 1, 1);
    });
    return c;
  }
  function drawArm(ctx, color, skinTone, flipped, p) {
    const roupa = p ? norm(p.sk, p.id)[4] : 0;
    // de regata o braço fica de fora, com uma faixa da cor; com cor de time, a manga continua inteira para a cor aparecer
    const manga = [2, 4, 5].includes(roupa) ? 'longa' : roupa === 1 && color === p.c ? 'regata' : 'curta';
    // luz da tela no referencial do braço
    let ang = flipped ? 2.1 : -2.1;
    if (ctx.getTransform) { const m = ctx.getTransform(), u = -0.42 * m.a - 0.72 * m.b, v = -0.42 * m.c - 0.72 * m.d; ang = Math.atan2(v, u); }
    const dir = ((Math.round(ang / (Math.PI / 8)) % 16) + 16) % 16, key = `${color}|${skinTone}|${manga}|${dir}`;
    let img = bracos.get(key);
    if (!img) {
      if (bracos.size > 800) bracos.clear();
      bracos.set(key, img = desenhaBraco(color, skinTone, manga, Math.cos(dir * Math.PI / 8) * 0.834, Math.sin(dir * Math.PI / 8) * 0.834));
    }
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, -(BX + 0.5) / SUB, -(BY + 0.5) / SUB, BW2 / SUB, BH2 / SUB);
    ctx.imageSmoothingEnabled = prev;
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
      const o = { moving, t, jz, rising, flip, flash: 0, emote: phase === 4 && local > 0.3 ? 0 : undefined, emoteT: local - 0.3 };
      const pulo = o.emote === 0 ? quadroEmote(0, o.emoteT).pulo * 0.6 : 0;   // a prévia tem pouco espaço em cima
      draw(g, { sk: mySkin, c: myColor }, x, y - jz - pulo, o);
      if (!(o.emote === 0)) {                             // braço da frente solto, sem arma, para ver a roupa e os pés
        g.save(); g.translate(x, y - jz); if (flip) g.scale(-1, 1);
        g.rotate(jz ? 0.3 : moving ? 0.75 + Math.sin(t * 12.5) * 0.4 : 0.8);
        drawArm(g, myColor, SKIN_TONES[mySkin[0]], false, { sk: mySkin, c: myColor });
        g.restore();
      }
      requestAnimationFrame(anim);
    })(0);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildEditor); else buildEditor();

  window.SKINS = { draw, quadroEmote, pronto: () => !!ARTE, recarregar: carregarArte, passoDe, zombie: drawZombie, pedaco: drawPiece, chapeu: drawHat, visual: p => norm(p.sk, p.id), arm: drawArm, tone: p => SKIN_TONES[norm(p.sk, p.id)[0]],
    current: () => ({ skin: mySkin.slice(), color: myColor }), COLORS, OPTIONS };
})();
