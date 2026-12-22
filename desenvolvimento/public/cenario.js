// Pixel Pistolas — cenário HD-2D (Etapa 2): acabamento do mapa pré-desenhado e o que é animado por cima dele.
//
// finish(g)  — chamado no fim de paintMap (inclusive no redesenho parcial, que já vem com clip):
//   sombras projetadas de paredes e objetos (a luz vem de cima/esquerda; o comprimento e a cor da sombra
//   dependem do lugar: meio-dia na praia, fim de tarde na cidade, lua no cemitério), luz no topo das
//   paredes, sombra de contato na base, oclusão nas laterais e grão fino no chão (meio pixel).
// Por quadro: água animada com espuma e brilhos e reflexo de quem pisa na água rasa (Praia), entulho das
//   paredes quebradas e rachaduras nas vizinhas, kit de cura e raio, caixa de suprimento com paraquedas,
//   sombra das granadas e os bichos (galinha, gaivota, pombo, corvo, pardal).
// Os sprites usam a mesma grade/acabamento dos personagens (hd2d.js) e ficam em cache.
const Cenario = (() => {
  const HD = typeof window !== 'undefined' ? window.HD2D : require('./hd2d');
  const SUB = 3;
  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };

  // ---------- luz do lugar ----------
  // dx, dy: deslocamento da sombra projetada (px do mundo); a: força; col: cor da sombra (rgb); tall: objetos altos
  // (prédios) projetam sombra mais comprida. dust: cor da poeira/entulho.
  const SUN = {
    west: { dx: 4, dy: 5, a: 0.24, col: '58,24,10' },          // tarde quente e poeirenta
    station: { dx: 3, dy: 5, a: 0.22, col: '16,18,40' },
    beach: { dx: 2, dy: 3, a: 0.2, col: '20,60,90' },           // sol a pino: sombra curta e azulada
    cemetery: { dx: 3, dy: 4, a: 0.26, col: '4,8,30' },         // lua
    port: { dx: 3, dy: 5, a: 0.22, col: '14,26,50' },
    park: { dx: 4, dy: 6, a: 0.22, col: '38,14,60' },
    farm: { dx: 3, dy: 4, a: 0.22, col: '40,30,8' },
    city: { dx: 7, dy: 9, a: 0.26, col: '30,12,46' },           // fim de tarde: sombra longa
  };
  const TALL = new Set(['casa', 'saloon', 'xerife', 'bilheteria', 'capela', 'cripta', 'guindaste', 'torre', 'conteiner', 'locomotiva', 'quiosque', 'celeiro', 'predio']);
  const RUBBLE = {
    west: ['#4a2f1b', '#7f5230', '#b07a45'], station: ['#4b4741', '#7d7870', '#aaa59a'], beach: ['#4b5459', '#6f7a80', '#b3bec3'],
    cemetery: ['#2a2930', '#56555f', '#8d8b96'], port: ['#5c5950', '#8c887e', '#b9b5aa'], park: ['#3a4a2e', '#6b7a52', '#a2b07a'],
    farm: ['#603d2d', '#ae7342', '#eab464'], city: ['#31394e', '#77849a', '#a0b3ba'],
  };
  const themeOf = G => (G.MAPS[G.mapIndex] || {}).theme || 'west';
  const sunOf = G => SUN[themeOf(G)] || SUN.west;

  // ---------- acabamento do mapa ----------
  let scratch = null;
  function layer(w, h) {
    if (!scratch || scratch.width !== w || scratch.height !== h) {
      scratch = document.createElement('canvas'); scratch.width = w; scratch.height = h;
    }
    const s = scratch.getContext('2d');
    s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.globalAlpha = 1;
    s.clearRect(0, 0, w, h);
    return s;
  }
  function finish(g, G) {
    const { MAP, TILE } = G, W = G.MAP_W * TILE, H = G.MAP_H * TILE;
    const def = G.MAPS[G.mapIndex], sun = sunOf(G);
    const wall = (i, j) => !MAP[j] || MAP[j][i] === undefined || MAP[j][i] === '#';
    const R = g.canvas && g.canvas.width ? g.canvas.width / W : 2;
    // objetos inteiros (os que uma granada abriu não projetam mais nada)
    const props = (def.props || []).filter(([i, j, w, h]) => {
      for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) if (!wall(a, b)) return false;
      return true;
    });
    // objetos que o tema desenha por inteiro (lápide, abóbora...) trazem a própria luz e sombra: sem moldura de bloco
    const kinds = typeof Temas !== 'undefined' && Temas.kinds(def.theme) || [];
    const soft = new Set();
    for (const [i, j, w, h, kind] of props) if (kinds.includes(kind) && !TALL.has(kind))
      for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) soft.add(a + ',' + b);
    const semQuina = new Set();                      // objetos com volume próprio (objetos.js): sem o filete de luz de bloco
    if (typeof window !== 'undefined' && window.Objetos) for (const [i, j, w, h, kind] of props) if (Objetos.tem(kind))
      for (let b = j; b < j + h; b++) for (let a = i; a < i + w; a++) semQuina.add(a + ',' + b);
    if (typeof window !== 'undefined' && window.Paredes && Paredes.tem(def.theme)) for (const [i, j] of Paredes.lista(def, MAP)) (Paredes.solta(def, i, j) ? soft : semQuina).add(i + ',' + j);
    const solid = (i, j) => wall(i, j) && !soft.has(i + ',' + j);
    // 1) sombra projetada em duas camadas (penumbra): silhueta deslocada menos a própria silhueta
    if (g.canvas && g.canvas.width) {
      const s = layer(g.canvas.width, g.canvas.height);
      const silhouette = (k, longK) => {
        s.fillStyle = '#000';
        for (let j = 0; j < MAP.length; j++) for (let i = 0; i < MAP[j].length; i++)
          if (MAP[j][i] === '#' && !soft.has(i + ',' + j)) s.fillRect(i * TILE + sun.dx * k, j * TILE + sun.dy * k, TILE, TILE);
        for (const [i, j, w, h, kind] of props) if (TALL.has(kind))
          s.fillRect(i * TILE + sun.dx * longK, j * TILE + sun.dy * longK, w * TILE, h * TILE);
      };
      for (const [k, longK, alpha] of [[1, 1.9, 0.55], [0.5, 1.1, 0.45]]) {
        s.setTransform(R, 0, 0, R, 0, 0);
        s.globalCompositeOperation = 'source-over';
        silhouette(k, longK);
        s.globalCompositeOperation = 'destination-out';
        for (let j = 0; j < MAP.length; j++) for (let i = 0; i < MAP[j].length; i++) if (MAP[j][i] === '#') s.fillRect(i * TILE, j * TILE, TILE, TILE);
        s.globalCompositeOperation = 'source-in';
        s.fillStyle = `rgb(${sun.col})`; s.fillRect(0, 0, W, H);
        g.save(); g.globalAlpha = sun.a * alpha * 2;
        g.drawImage(scratch, 0, 0, W, H);
        g.restore();
        s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, scratch.width, scratch.height);
      }
    }
    // 2) luz no topo das paredes, sombra de contato e oclusão; 3) grão fino do chão (meio pixel)
    const h = 0.5;
    for (let j = 0; j < MAP.length; j++) for (let i = 0; i < MAP[j].length; i++) {
      const x = i * TILE, y = j * TILE;
      if (soft.has(i + ',' + j)) continue;
      if (MAP[j][i] === '#') {
        if (semQuina.has(i + ',' + j)) continue;
        if (!wall(i, j - 1)) { g.fillStyle = 'rgba(255,238,200,.34)'; g.fillRect(x, y, TILE, h); }
        if (!wall(i - 1, j)) { g.fillStyle = 'rgba(255,238,200,.18)'; g.fillRect(x, y, h, TILE); }
        if (!wall(i, j + 1)) { g.fillStyle = 'rgba(16,8,26,.5)'; g.fillRect(x, y + TILE - h, TILE, h); }
        if (!wall(i + 1, j)) { g.fillStyle = 'rgba(16,8,26,.28)'; g.fillRect(x + TILE - h, y, h, TILE); }
        continue;
      }
      // oclusão: o chão escurece junto das paredes (embaixo de uma parede, mais forte)
      if (solid(i, j - 1)) { g.fillStyle = 'rgba(10,6,24,.16)'; g.fillRect(x, y, TILE, 2); g.fillRect(x, y, TILE, 1); }
      if (solid(i - 1, j)) { g.fillStyle = 'rgba(10,6,24,.12)'; g.fillRect(x, y, 1.5, TILE); }
      if (solid(i + 1, j)) { g.fillStyle = 'rgba(10,6,24,.08)'; g.fillRect(x + TILE - 1, y, 1, TILE); }
      for (let k = 0; k < 7; k++) {
        const u = Math.floor(hash(i + k * 1.7, j) * 31) / 2, v = Math.floor(hash(j + k * 2.3, i * 1.3) * 31) / 2;
        g.fillStyle = k % 2 ? 'rgba(255,250,235,.07)' : 'rgba(20,10,30,.09)';
        g.fillRect(x + u, y + v, h, h);
      }
    }
  }

  // ---------- sprites pequenos (grade em subpixels + acabamento HD) ----------
  const cache = new Map();
  function bake(key, w, h, draw) {
    let c = cache.get(key);
    if (c) return c;
    const gd = HD.grid(w, h);
    draw(gd);
    const out = HD.finish(gd, { flip: key.endsWith('|f') });
    c = document.createElement('canvas'); c.width = out.w; c.height = out.h;
    const cx = c.getContext('2d'), img = cx.createImageData(out.w, out.h);
    img.data.set(out.data); cx.putImageData(img, 0, 0);
    if (cache.size > 400) cache.clear();
    cache.set(key, c);
    return c;
  }
  // desenha o sprite com o centro da base em (x, y) (em pixels do mundo)
  function put(ctx, c, x, y) {
    const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, Math.round((x - c.width / (2 * SUB)) * SUB) / SUB, Math.round((y - (c.height - 1) / SUB) * SUB) / SUB, c.width / SUB, c.height / SUB);
    ctx.imageSmoothingEnabled = prev;
  }
  const dim = h => { const [r, g, b] = HD.hex2rgb(h), m = (r + g + b) / 3; return HD.mix([r, g, b], [m * 0.7, m * 0.72, m * 0.8], 0.75); };

  // kit de cura (mockup v2): maleta verde de metal vista de cima e de frente, tampa mais clara, alça,
  // travas, cantoneiras com rebite e cruz branca (cinza quando está recarregando)
  function medkit(off) {
    return bake('kit' + off, 39, 33, ({ R, RR, D, X, layer }) => {
      const t = h => off ? dim(h) : h;
      const c = t('#3fbf6a'), lid = t('#62d68a'), deep = t('#2a8a4a'), metal = t('#b8c2cc'), white = off ? '#d8dce0' : '#ffffff';
      layer(); RR(12, 1, 15, 8, 2, metal); R(15, 4, 9, 5, 1, X); R(16, 1, 7, 1, t('#e8eef4'), D);   // alça (vazada)
      layer(); RR(1, 7, 37, 9, 3, lid); R(4, 8, 30, 1, t('#9af0b4'), D);                             // tampa
      layer(); RR(1, 13, 37, 19, 3, c); R(2, 13, 35, 1, deep, D); R(3, 30, 33, 1, deep, D);          // corpo
      for (const x of [8, 29]) { layer(); R(x, 11, 3, 5, metal); D(x + 1, 12, '#ffffff'); D(x + 1, 14, t('#6a7480')); }   // travas
      layer(); for (const [x, y] of [[1, 7], [32, 7], [1, 26], [32, 26]]) { RR(x, y, 6, 6, 1, metal); D(x + 2, y + 2, t('#6a7480')); D(x + 1, y + 1, '#ffffff'); }
      R(17, 16, 7, 14, deep, D); R(12, 20, 17, 7, deep, D);                                         // sombra da cruz
      R(16, 15, 7, 14, white, D); R(11, 19, 17, 7, white, D);                                       // cruz
    });
  }
  // raio: orbe laranja brilhante com o raio branco dentro
  function bolt(off) {
    return bake('raio' + off, 33, 33, ({ E, D, L, layer }) => {
      const t = h => off ? dim(h) : h;
      layer(); E(16, 16, 15, 15, t('#e0700e'));
      E(16, 16, 13, 13, t('#ff9a1e'), null, D); E(15, 14, 10, 10, t('#ffb83a'), null, D); E(14, 13, 6, 6, t('#ffd870'), null, D);
      E(18, 20, 9, 7, t('#f08a16'), (x, y) => Math.hypot(x - 15, y - 14) > 9, D);                   // lado na sombra
      const w = off ? '#d8d0c0' : '#fffbe8', o = t('#ff7a0a');
      for (const [a, b] of [[[20, 5], [12, 17]], [[12, 17], [21, 16]], [[21, 16], [13, 28]]]) L(a[0] + .6, a[1] + .6, b[0] + .6, b[1] + .6, o, 3.4, D);
      L(20, 5, 12, 17, w, 2.4, D); L(12, 17, 21, 16, w, 2.4, D); L(21, 16, 13, 28, w, 2.4, D);
      D(8, 8, '#ffffff'); D(9, 7, '#ffffff'); D(8, 9, '#fff4c8'); D(10, 7, '#fff4c8');
    });
  }
  // Curas e raio no chão: sombra, flutuação, anel do raio e brilhos. it = [x, y, é raio, recarga]
  function item(ctx, it, t) {
    const [x, y, boost, cooldown] = it;
    const bob = cooldown ? 0 : Math.round((Math.sin(t * 4 + x) * 1.2 + 1.5) * SUB) / SUB;
    HD.shadow(ctx, x, y + 6, boost ? 5.5 : 6.5, bob * 2);
    if (!cooldown) {                                       // brilho no chão
      ctx.fillStyle = boost ? 'rgba(255,170,40,.16)' : 'rgba(80,255,160,.14)';
      ctx.beginPath(); ctx.ellipse(x, y + 6, 9, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    }
    put(ctx, boost ? bolt(!!cooldown) : medkit(!!cooldown), x, y + 5 - bob);
    if (boost && !cooldown) {                              // anel orbitando
      ctx.strokeStyle = 'rgba(255,220,120,.75)'; ctx.lineWidth = 1 / SUB;
      ctx.beginPath(); ctx.ellipse(x, y - 1 - bob, 8, 2.6, Math.sin(t * 1.3) * 0.35, 0, Math.PI * 2); ctx.stroke();
      const a = t * 3.2;
      ctx.fillStyle = '#fff6c8'; ctx.fillRect(Math.round((x + Math.cos(a) * 8) * 3) / 3, Math.round((y - 1 - bob + Math.sin(a) * 2.6) * 3) / 3, 2 / 3, 2 / 3);
    }
    if (!cooldown) for (let k = 0; k < 3; k++) {           // brilhos que sobem
      const f = (t * 0.7 + k / 3 + hash(x, k)) % 1;
      ctx.fillStyle = `rgba(${boost ? '255,236,160' : '190,255,210'},${(1 - f) * 0.9})`;
      const sx = x - 6 + hash(k, x) * 12, sy = y - 2 - f * 12;
      ctx.fillRect(Math.round(sx * 3) / 3, Math.round(sy * 3) / 3, 1 / 3, 1); ctx.fillRect(Math.round(sx * 3) / 3 - 1 / 3, Math.round(sy * 3) / 3 + 1 / 3, 1, 1 / 3);
    }
  }

  // caixa de suprimento (mockup v2): tábuas com veio, moldura, travessa diagonal, cantoneiras de metal com
  // rebites e faixa na cor do item com uma estrela pintada
  function crate(color) {
    return bake('cx' + color, 45, 39, ({ R, RR, D, L, layer }) => {
      const wood = '#a06e3e', woodL = '#c08a52', woodD = '#6e4626', metal = '#9aa4ae';
      layer(); RR(1, 2, 43, 36, 2, wood);
      for (let y = 6; y < 36; y += 5) { R(5, y, 35, 1, woodD, D); R(5, y + 1, 35, 1, woodL, D); }      // tábuas
      for (const [x, y] of [[9, 8], [22, 13], [31, 27], [14, 31], [36, 9]]) { D(x, y, woodD); D(x + 1, y, woodD); }   // nós e veio
      layer(); R(1, 2, 43, 4, '#8a5a30'); R(1, 34, 43, 4, '#8a5a30'); R(1, 2, 4, 36, '#8a5a30'); R(40, 2, 4, 36, '#8a5a30');   // moldura
      R(1, 2, 43, 1, woodL, D);
      layer(); L(6, 33, 39, 7, '#8a5a30', 3); L(6, 32, 39, 6, woodL, 1, D);                           // travessa diagonal
      layer(); R(1, 16, 43, 7, color); R(1, 16, 43, 1, '#ffffff', D); R(1, 22, 43, 1, HD.mul(HD.hex2rgb(color), 0.6), D);
      for (const [dx, dy] of [[0, -2], [-1, -1], [0, -1], [1, -1], [-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [3, 0], [-1, 1], [0, 1], [1, 1], [-2, 2], [2, 2]]) D(22 + dx, 19 + dy, '#ffffff');   // estrela
      layer(); for (const [x, y] of [[1, 2], [38, 2], [1, 32], [38, 32]]) { RR(x, y, 6, 6, 1, metal); D(x + 2, y + 2, '#4a525c'); D(x + 1, y + 1, '#e8eef4'); }
      for (const [x, y] of [[4, 10], [40, 10], [4, 28], [40, 28]]) { D(x, y, '#c8d0d8'); D(x, y + 1, '#4a525c'); }   // pregos
    });
  }
  function canopy(color) {
    return bake('pq' + color, 84, 33, ({ E, D, layer }) => {
      for (let s = 0; s < 6; s++) {
        layer();
        E(42, 22, 41, 20, s % 2 ? color : '#f6f1e2', (x, y) => y <= 22 && Math.floor((x - 1) / 14) === s);
      }
      for (let x = 2; x < 82; x += 14) D(x, 21, '#ffffff');
    });
  }
  // d = [x, y, item, munição, queda, vida, usada]; color = cor do item. Devolve false para "usada" (arma solta).
  function supply(ctx, x, y, color, fall, dropTime, t) {
    const alt = fall ? 66 * fall / dropTime : 0;
    HD.shadow(ctx, x, y + 6, 9, alt * 0.5);
    if (fall) {
      const sx = Math.round(Math.sin(t * 4) * fall * 3) / 3, top = y - alt;
      // cordas do paraquedas até a caixa
      ctx.strokeStyle = 'rgba(250,240,215,.85)'; ctx.lineWidth = 1 / SUB;
      ctx.beginPath();
      for (const [ax, bx] of [[-13, -6], [-5, -2], [5, 2], [13, 6]]) { ctx.moveTo(x + sx + ax, top - 18); ctx.lineTo(x + sx + bx, top - 6); }
      ctx.stroke();
      put(ctx, canopy(color), x + sx, top - 17);
      put(ctx, crate(color), x + sx, top + 6);
      return;
    }
    put(ctx, crate(color), x, y + 6);
  }

  // granada: sombra no chão (a do céu cresce enquanto cai)
  function grenadeShadow(ctx, x, y, alt) { HD.shadow(ctx, x, y + 4, 4, alt); }

  // ---------- paredes quebradas: entulho, rachaduras nas vizinhas e reconstrução ----------
  function rubble(ctx, G, openings, t, txt) {
    const { TILE, MAP } = G, pal = RUBBLE[themeOf(G)] || RUBBLE.west;
    const wall = (i, j) => MAP[j] && MAP[j][i] === '#';
    for (const [id, tenths] of openings) {
      const i = id % G.MAP_W, j = Math.floor(id / G.MAP_W), x = i * TILE, y = j * TILE;
      ctx.fillStyle = 'rgba(24,16,30,.28)'; ctx.fillRect(x, y, TILE, TILE);                 // poeira/fuligem
      ctx.fillStyle = 'rgba(24,16,30,.18)'; ctx.fillRect(x - 1, y + 1, TILE + 2, TILE - 1);
      for (let k = 0; k < 7; k++) {                                                          // pedaços com volume
        const w = 2 + Math.floor(hash(id, k) * 3), hh = 1 + Math.floor(hash(k, id) * 2);
        const px = x + 1 + Math.floor(hash(id + k, 3) * (TILE - w - 2)), py = y + 2 + Math.floor(hash(3, id + k) * (TILE - hh - 3));
        ctx.fillStyle = 'rgba(16,8,26,.45)'; ctx.fillRect(px + 0.5, py + 0.5, w, hh + 0.5);   // sombra
        ctx.fillStyle = pal[1]; ctx.fillRect(px, py, w, hh);
        ctx.fillStyle = pal[2]; ctx.fillRect(px, py, w, 0.5);
        ctx.fillStyle = pal[0]; ctx.fillRect(px, py + hh - 0.5, w, 0.5);
      }
      // rachaduras nas paredes vizinhas (danificadas)
      ctx.fillStyle = 'rgba(16,8,20,.7)';
      for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (!wall(i + di, j + dj)) continue;
        const ex = x + (di > 0 ? TILE : di < 0 ? 0 : TILE / 2), ey = y + (dj > 0 ? TILE : dj < 0 ? 0 : TILE / 2);
        let cx = ex, cy = ey;
        for (let s = 0; s < 6; s++) {
          cx += di * 1.5 + (dj ? (hash(id, s) - 0.5) * 2 : 0); cy += dj * 1.5 + (di ? (hash(s, id) - 0.5) * 2 : 0);
          ctx.fillRect(Math.round(cx * 2) / 2, Math.round(cy * 2) / 2, 0.5, 0.5);
          if (s === 2) ctx.fillRect(Math.round((cx + dj) * 2) / 2, Math.round((cy + di) * 2) / 2, 0.5, 0.5);
        }
      }
      if (tenths > 30) continue;
      // reconstrução: blocos fantasma subindo, com contagem
      const height = Math.round((30 - tenths) * 0.45 * 2) / 2;
      ctx.fillStyle = Math.sin(t * 12) > 0 ? 'rgba(255,191,86,.45)' : 'rgba(255,191,86,.2)';
      ctx.fillRect(x + 1, y + 15 - height, 14, height);
      ctx.fillStyle = 'rgba(255,233,154,.8)';
      for (let b = y + 15 - height; b < y + 15; b += 4) ctx.fillRect(x + 1, b, 14, 0.5);
      txt(tenths ? Math.ceil(tenths / 10) : '!', x + 8, y + 11, '#ffe99a', 'center');
    }
  }

  // ---------- água (Praia): ondulação, espuma, brilhos e reflexos ----------
  function water(ctx, G, t, players, drawSprite) {
    const def = G.MAPS[G.mapIndex], sea = def.sea;
    if (!sea) return;
    const { TILE } = G, W = G.MAP_W * TILE, bottom = (sea + 1) * TILE;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, bottom); ctx.clip();
    // reflexo de quem está na água: espelhado nos pés, transparente e azulado
    for (const p of players) if (p.al && p.y < bottom + 4) {
      ctx.save(); ctx.globalAlpha = 0.28;
      ctx.translate(0, 2 * (p.y + 7)); ctx.scale(1, -1);
      drawSprite(p);
      ctx.restore();
    }
    // ondulação: faixas claras que correm devagar e brilhos que piscam (especular do sol)
    for (let j = 0; j <= sea; j++) for (let i = 0; i < G.MAP_W; i++) {
      if (G.MAP[j][i] === '#') continue;
      const x = i * TILE, y = j * TILE;
      for (let k = 0; k < 2; k++) {
        const off = ((t * (6 + k * 3) + hash(i, j + k) * 16) % 16);
        ctx.fillStyle = `rgba(230,252,255,${0.18 + 0.1 * k})`;
        ctx.fillRect(x + off - (k ? 2 : 3), y + 4 + k * 7 + Math.round(Math.sin(t * 2 + i + k) * 1.5 * 3) / 3, k ? 3 : 4, 1 / 3);
      }
      if (Math.sin(t * 3 + hash(i, j) * 40) > 0.93) {
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        const sx = x + 4 + Math.floor(hash(j, i) * 8), sy = y + 3 + Math.floor(hash(i + 3, j) * 9);
        ctx.fillRect(sx, sy, 1 / 3, 1); ctx.fillRect(sx - 1 / 3, sy + 1 / 3, 1, 1 / 3);
      }
    }
    ctx.restore();
    // espuma na beira: linha branca que vai e volta. Colunas vizinhas na mesma altura viram um retângulo só
    const faixas = [], n = TILE * 3;
    for (let i = 0; i < G.MAP_W; i++) {
      const base = bottom + Math.sin(t * 1.6 + i * 0.6) * 1.5;
      for (let s = 0; s < n; s++) {
        const c = i * n + s, yy = Math.round((base + Math.sin(c / 3 * 0.45 + t * 2.4) * 0.8) * 3), u = faixas[faixas.length - 1];
        if (u && u[1] === yy) u[2]++; else faixas.push([c, yy, 1]);
      }
    }
    ctx.fillStyle = 'rgba(250,255,255,.75)';
    for (const [c, yy, l] of faixas) ctx.fillRect(c / 3, yy / 3, l / 3, 1 / 3);
    ctx.fillStyle = 'rgba(200,240,250,.35)';
    for (const [c, yy, l] of faixas) ctx.fillRect(c / 3, (yy + 1) / 3, l / 3, 2 / 3);
    // marolas em volta de quem anda na água
    for (const p of players) if (p.al && p.y < bottom + 4 && p.mv) {
      const f = (t * 1.5 + p.id * 0.37) % 1;
      ctx.strokeStyle = `rgba(235,252,255,${0.6 * (1 - f)})`; ctx.lineWidth = 1 / SUB;
      ctx.beginPath(); ctx.ellipse(p.x, p.y + 6, 4 + f * 8, 1.4 + f * 2.6, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // ---------- bichos ----------
  // kind: galinha, gaivota, pombo, corvo, pardal. frame: 0 parado, 1/2 andando, 3 bicando, 4 voando (asa para cima)
  const BIRD = {
    galinha: { body: '#f6f0e2', wing: '#e6d8bc', head: '#f6f0e2', beak: '#f2b13a', legs: '#f2b13a', big: 1 },
    galinha2: { body: '#c8743a', wing: '#9a5226', head: '#c8743a', beak: '#f2b13a', legs: '#f2b13a', big: 1 },
    gaivota: { body: '#f4f6f4', wing: '#9aa3ad', head: '#f4f6f4', beak: '#f2c23a', legs: '#e8a070' },
    pombo: { body: '#9aabc2', wing: '#7d8ca4', head: '#5e6e88', beak: '#3a3a44', legs: '#d06a6a', neck: '#5fae96' },
    corvo: { body: '#262838', wing: '#1c1e2c', head: '#262838', beak: '#3a3a48', legs: '#3a3a48' },
    pardal: { body: '#b98b65', wing: '#8a5e3e', head: '#8a6a4e', beak: '#e0b050', legs: '#c09060' },
  };
  function bird(kind, frame, flip) {
    const c = BIRD[kind] || BIRD.pombo, big = c.big ? 3 : 0;
    return bake('b' + kind + frame + (flip ? '|f' : ''), 27 + big, 24 + big, ({ E, R, D, L, layer }) => {
      const peck = frame === 3, fly = frame === 4, step = frame === 1 ? 1 : frame === 2 ? -1 : 0;
      const by = 13 + big - (fly ? 2 : 0), hx = peck ? 20 + big : 18 + big, hy = peck ? by + 3 : by - 5;
      layer(); if (!fly) { L(11 + big + step, by + 4, 11 + big + step, by + 9, c.legs, 1); L(15 + big - step, by + 4, 15 + big - step, by + 9, c.legs, 1); }
      layer(); E(5 + big / 2, by - 1, 4, 2.5, c.wing);                                        // cauda
      layer(); E(13 + big / 2, by + 1, 7 + big / 2, 5 + big / 3, c.body);                      // corpo
      layer(); E(hx, hy, 3.6 + big / 3, 3.6 + big / 3, c.head);                                // cabeça
      if (c.neck) { D(hx - 2, hy + 3, c.neck); D(hx - 1, hy + 3, c.neck); }
      layer(); R(hx + 3, hy, 3, 2, c.beak); D(hx + 5, hy + 1, c.beak);                        // bico
      D(hx + 1, hy - 1, '#141420');                                                           // olho
      if (kind.startsWith('galinha')) {                                                       // crista de três pontas, barbela e penas
        layer(); R(hx - 1, hy - 5, 4, 2, '#e8463c'); D(hx - 1, hy - 6, '#e8463c'); D(hx + 1, hy - 6, '#e8463c'); D(hx + 3, hy - 5, '#e8463c');
        R(hx + 3, hy + 2, 1, 2, '#d83434', D);
        if (!fly) { D(10 + big, by + 1, c.body); D(11 + big, by + 2, c.body); D(13 + big, by + 2, c.body); }
        layer(); L(3, by - 6, 6, by - 1, c.wing, 2);                                          // cauda em pé
      }
      layer();
      if (fly) E(11 + big / 2, by - 6, 6, 3, c.wing); else E(12 + big / 2, by, 5, 3, c.wing); // asa
    });
  }
  function drawBird(ctx, kind, frame, x, y, flip, lift = 0) {
    HD.shadow(ctx, x, y + 0.5, kind.startsWith('galinha') ? 4.5 : 3.5, lift * 2);
    put(ctx, bird(kind, frame, flip), x, y + 1 - lift);   // espelhado no acabamento: a luz continua vindo da esquerda
  }

  const dust = G => RUBBLE[themeOf(G)] || RUBBLE.west;   // cores do entulho/lascas do lugar
  return { finish, item, supply, grenadeShadow, rubble, water, drawBird, SUN, sunOf, themeOf, dust };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Cenario;
