// Pixel Pistolas — base visual HD-2D (luz, contorno, sombra), usada pelos sprites de skins.js
// e pelas próximas etapas (mapas, armas, HUD).
//
// Os sprites são montados numa grade de pixels "autoral" (sprite virado para a direita) onde cada pixel
// guarda a cor e a REGIÃO (parte do corpo: cabeça, tronco, perna...). O acabamento é automático:
//   1. espelha (se o boneco olha para a esquerda) ANTES da luz, para a luz vir sempre do mesmo lado do mundo;
//   2. luz por região: borda de cima e da esquerda clareiam (tom quente), borda de baixo e da direita
//      escurecem (tom frio) — três tons por parte, dando volume;
//   3. luz de contorno (rim light) nas bordas de cima/esquerda da silhueta;
//   4. contorno colorido: cada pixel de contorno é a cor vizinha bem escurecida (nunca preto puro);
//   5. anti-aliasing manual: os cantos da silhueta recebem um pixel de contorno meio transparente.
// Tudo é puro (sem canvas) até `finish` devolver RGBA; o navegador só copia para um ImageData.
(function () {
  const LIGHT = [255, 236, 200];       // luz do sol/ambiente (quente), vinda de cima e da esquerda
  const SHADE = [46, 34, 78];          // sombra fria (roxo-azulada), em vez de só escurecer
  const LINE = [34, 22, 30];           // tom do contorno (marrom-arroxeado muito escuro)
  const RIM = [255, 244, 214];

  function hex2rgb(h) {
    if (Array.isArray(h)) return h;
    const s = String(h).replace('#', '');
    const n = parseInt(s.length === 3 ? s.split('').map(c => c + c).join('') : s.slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const clamp = v => v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  const mix = (a, b, f) => [clamp(a[0] + (b[0] - a[0]) * f), clamp(a[1] + (b[1] - a[1]) * f), clamp(a[2] + (b[2] - a[2]) * f)];
  const mul = (a, f) => [clamp(a[0] * f), clamp(a[1] * f), clamp(a[2] * f)];
  // rampa de 4 tons de um material: [sombra, base, luz, brilho]
  function ramp(h) {
    const c = hex2rgb(h);
    return [mix(mul(c, 0.72), SHADE, 0.22), c, mix(mul(c, 1.08), LIGHT, 0.2), mix(mul(c, 1.2), LIGHT, 0.45)];
  }

  // Grade autoral. P/R/E/RR pintam na região atual; D pinta detalhe (cor exata, sem luz, mesma região).
  function grid(w, h) {
    const px = new Array(w * h).fill(null);
    const reg = new Int16Array(w * h), det = new Uint8Array(w * h);
    let cur = 1;
    const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
    const P = (x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      if (!inside(x, y) || !c) return;
      const i = y * w + x; px[i] = hex2rgb(c); reg[i] = cur; det[i] = 0;
    };
    const D = (x, y, c) => {
      x = Math.round(x); y = Math.round(y);
      if (!inside(x, y) || !c) return;
      const i = y * w + x; px[i] = hex2rgb(c); det[i] = 1; if (!reg[i]) reg[i] = cur;
    };
    const X = (x, y) => { x = Math.round(x); y = Math.round(y); if (inside(x, y)) { const i = y * w + x; px[i] = null; reg[i] = 0; det[i] = 0; } };
    const R = (x, y, ww, hh, c, f = P) => { for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) f(x + i, y + j, c); };
    // elipse cheia (centro e raios em pixels da grade); keep(x, y) opcional recorta
    const E = (cx, cy, rx, ry, c, keep, f = P) => {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / (rx + 0.35), dy = (y - cy) / (ry + 0.35);
          if (dx * dx + dy * dy <= 1 && (!keep || keep(x, y))) f(x, y, c);
        }
    };
    // retângulo de cantos arredondados
    const RR = (x, y, ww, hh, r, c, f = P) => {
      for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) {
        const cx = i < r ? r - i - 0.5 : i >= ww - r ? i - (ww - r) + 0.5 : 0;
        const cy = j < r ? r - j - 0.5 : j >= hh - r ? j - (hh - r) + 0.5 : 0;
        if (cx * cx + cy * cy <= r * r + 0.3) f(x + i, y + j, c);
      }
    };
    // traço grosso entre dois pontos (braços, pernas, alças)
    const L = (x0, y0, x1, y1, c, thick = 1, f = P) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
      const r = (thick - 1) / 2;
      for (let k = 0; k <= n; k++) {
        const x = x0 + (x1 - x0) * k / n, y = y0 + (y1 - y0) * k / n;
        if (r <= 0) f(x, y, c); else E(x, y, r, r, c, null, f);
      }
    };
    const layer = () => ++cur;             // começa uma parte nova (volume próprio)
    const get = (x, y) => inside(x, y) ? px[y * w + x] : null;
    return { w, h, px, reg, det, P, D, X, R, E, RR, L, layer, get };
  }

  // Acabamento: espelha, ilumina, contorno colorido + AA. Devolve {w, h, data: Uint8ClampedArray RGBA}
  // com 1 pixel de borda em volta (w+2 x h+2). flash = silhueta branca (dano).
  function finish(gd, { flip = false, flash = false } = {}) {
    const { w, h } = gd;
    const src = (x, y) => flip ? y * w + (w - 1 - x) : y * w + x;
    const col = new Array(w * h), reg = new Int16Array(w * h), det = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const s = src(x, y), i = y * w + x;
      col[i] = gd.px[s]; reg[i] = gd.reg[s]; det[i] = gd.det[s];
    }
    const filled = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !!col[y * w + x];
    const same = (x, y, r) => filled(x, y) && reg[y * w + x] === r;
    const lit = new Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = col[i];
      if (!c) continue;
      if (det[i]) { lit[i] = c; continue; }
      const r = reg[i];
      let out = c;
      if (!same(x, y - 1, r)) out = mix(mul(c, 1.1), LIGHT, 0.24);                 // topo da parte
      else if (!same(x - 1, y, r)) out = mix(c, LIGHT, 0.12);                       // lado da luz
      if (!same(x, y + 1, r)) out = mix(mul(c, 0.74), SHADE, 0.24);                 // base da parte
      else if (!same(x + 1, y, r)) out = mix(mul(c, 0.86), SHADE, 0.12);            // lado da sombra
      else if (!same(x, y + 2, r) && same(x, y - 1, r)) out = mix(out, SHADE, 0.08); // degradê suave
      // silhueta virada para a luz: rim light
      if (!filled(x, y - 1) || !filled(x - 1, y)) out = mix(out, RIM, 0.3);
      lit[i] = out;
    }
    const W2 = w + 2, H2 = h + 2, data = new Uint8ClampedArray(W2 * H2 * 4);
    const put = (x, y, c, a = 255) => {
      const i = ((y + 1) * W2 + (x + 1)) * 4;
      data[i] = flash ? 255 : c[0]; data[i + 1] = flash ? 255 : c[1]; data[i + 2] = flash ? 255 : c[2]; data[i + 3] = a;
    };
    const line = c => mix(mul(c, 0.3), LINE, 0.55);
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (filled(x, y)) { put(x, y, lit[y * w + x]); continue; }
      // contorno: cor do vizinho (direita, esquerda, baixo, cima) bem escurecida
      let n = null;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (filled(x + dx, y + dy)) { n = col[(y + dy) * w + x + dx]; break; }
      if (n) { put(x, y, line(n)); continue; }
      // canto só na diagonal: anti-aliasing manual (meio transparente)
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) if (filled(x + dx, y + dy)) { n = col[(y + dy) * w + x + dx]; break; }
      if (n) put(x, y, line(n), 110);
    }
    return { w: W2, h: H2, data };
  }

  // Rampa de 5 tons dos personagens v3: sombra puxada para o roxo, luz para o amarelo claro. Cada tom é cor*a + k,
  // para as folhas PNG poderem guardar o marcador no lugar da cor. l, h = força da luz e do brilho.
  const lin = (c, a, k, f = 1) => hex2rgb(c).map((v, i) => Math.max(0, Math.min(255, Math.round(v * a + k[i] * f))));
  const tons = (c, { l = 0.25, h = 0.55 } = {}) => [
    lin(c, 0.25, [58, 16, 84], 0.3), lin(c, 0.54, [104, 24, 92], 0.18), hex2rgb(c),
    lin(c, 1 - l, [255, 240, 196], l), lin(c, 1 - h, [255, 252, 232], h)];

  // Sombreado das armas: cada região vira um volume em 5 tons (claro em cima, escuro embaixo), com brilho nas peças
  // grossas e um risco escuro onde uma peça passa por cima da outra. Devolve outra grade, já sombreada.
  function volume(g) {
    const { w, h } = g, out = { w, h, px: g.px.slice(), reg: g.reg, det: new Uint8Array(w * h).fill(1) };
    const dentro = (x, y, r) => x >= 0 && y >= 0 && x < w && y < h && !!g.px[y * w + x] && g.reg[y * w + x] === r;
    const rampas = new Map(), rampa = c => { const k = c.join(); if (!rampas.has(k)) rampas.set(k, tons(c, { l: 0.3, h: 0.62 })); return rampas.get(k); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = g.px[i], r = g.reg[i];
      if (!c) continue;
      if (!g.det[i]) {
        let a = y, b = y, e = x, d = x;
        while (dentro(x, a - 1, r)) a--; while (dentro(x, b + 1, r)) b++;
        while (dentro(e - 1, y, r)) e--; while (dentro(d + 1, y, r)) d++;
        const alt = b - a + 1, t = (y - a + 0.5) / alt, u = (x - e + 0.5) / (d - e + 1);
        let k = alt === 1 ? 2 : alt === 2 ? (y === a ? 3 : 1) : t < 0.3 ? 3 : t < 0.62 ? 2 : t < 0.86 || alt < 5 ? 1 : 0;
        if (alt > 3 && y === a && u > 0.18 && u < 0.5) k = 4;                 // brilho
        if (x === d && d - e > 2 && k) k--;                                   // lado da sombra
        out.px[i] = rampa(c)[k];
      }
      for (const [ox, oy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
        const nx = x + ox, ny = y + oy, j = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && g.px[j] && g.reg[j] > r) { out.px[i] = mix(mul(out.px[i], 0.5), [47, 17, 60], 0.3); break; }
      }
    }
    return out;
  }

  // Sombra projetada: oval translúcida em subpixels (1/3 do pixel do mundo), que encolhe e clareia
  // com a altura (pulo, granada no ar, caixa caindo). (x, y) = centro no chão; rx = raio horizontal.
  // A forma é assada uma vez por raio (a cada 0,1 px) e carimbada: a altura só muda o raio e a transparência.
  const SOMBRA = 0.34;
  function shadow(ctx, x, y, rx, alt = 0) {
    const k = Math.max(0.5, 1 - Math.min(0.45, alt / 26)), a = SOMBRA / (1 + alt / 14);
    const RX = Math.max(0.5, Math.round(rx * k * 10) / 10);
    if (typeof document === 'undefined') return ovais(ctx, Math.round(x * 3) / 3, Math.round(y * 3) / 3, RX, a, 1 / 3);   // Node
    const img = sombra(RX), ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * a / SOMBRA;
    ctx.drawImage(img, Math.round(x * 3 - img.width / 2) / 3, Math.round(y * 3 - img.height / 2) / 3, img.width / 3, img.height / 3);
    ctx.globalAlpha = ga;
  }
  // duas ovais, uma dentro da outra; u = tamanho do subpixel no contexto
  function ovais(g, cx, cy, RX, a, u) {
    const R = RX * 3, RY = Math.max(1, RX * 0.36) * 3, h = Math.ceil(RY) * 2 + 1, prev = g.fillStyle;
    for (const [f, alpha] of [[1, a * 0.45], [0.72, a * 0.75]]) {
      g.fillStyle = `rgba(20,12,30,${alpha.toFixed(3)})`;
      for (let i = 0; i < h; i++) {
        const dy = i - (h - 1) / 2, hw = Math.round(R * f * Math.sqrt(Math.max(0, 1 - (dy / (RY * f)) ** 2)));
        if (hw > 0) g.fillRect(cx - hw * u, cy + (dy - 0.5) * u, hw * 2 * u, u);
      }
    }
    g.fillStyle = prev;
  }
  const sombras = new Map();             // raio -> canvas em subpixels
  function sombra(RX) {
    let cv = sombras.get(RX);
    if (cv) return cv;
    cv = document.createElement('canvas');
    cv.width = Math.ceil(RX * 3) * 2 + 2; cv.height = Math.ceil(Math.max(1, RX * 0.36) * 3) * 2 + 1;
    ovais(cv.getContext('2d'), cv.width / 2, cv.height / 2, RX, SOMBRA, 1);
    if (sombras.size > 200) sombras.clear();
    sombras.set(RX, cv);
    return cv;
  }

  // números "ao acaso" sempre iguais para o mesmo ponto (0 a 1), para o cenário não mudar a cada quadro.
  // São duas contas diferentes: trocar uma pela outra muda o desenho dos mapas.
  const ruido = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };       // chão, água, luzes
  const sorteio = (x, y = 0) => { const v = Math.sin(77 * x + 19 * y + 3.7) * 7351; return v - Math.floor(v); };       // objetos e paredes

  const api = { ruido, sorteio, lin, tons, volume, LIGHT, SHADE, LINE, hex2rgb, mix, mul, ramp, grid, finish, shadow };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.HD2D = api;
})();
