// Pixel Pistolas — desenho com volume em 5 tons: personagens (ferramentas/personagem-v3.js) e zumbis (zumbis.js).
// Cada parte é uma forma (elipse, cápsula) que devolve a normal da superfície; a luz vem de cima e da esquerda e
// cai numa rampa de 5 cores (HD2D.tons). Onde uma parte encosta na outra fica um risco escuro.
(() => {
  const HD = typeof window !== 'undefined' ? window.HD2D : require('./hd2d');
  const { lin } = HD, RGB = h => HD.hex2rgb(h);
  const clareia = (r, q) => r.map(c => lin(c, 1 - q, [255, 255, 250], q));   // rampa desbotada (listras, barra do jeans)
  const tras = r => [r[0], r[0], r[1], r[2], r[2]];                         // membro do lado de trás: um tom abaixo
  const contato = c => lin(c, 0.27, [14, 5, 18]);                            // risco escuro onde uma parte encosta na outra
  const LUZ = (v => { const n = Math.hypot(...v); return v.map(x => x / n); })([-0.42, -0.72, 0.55]);

  // ---------- formas: (x, y) -> normal [nx, ny, nz] ou null
  // caixa = [x0, y0, x1, y1] onde a forma pode ter pixels: só esse pedaço da grade é visitado
  const comCaixa = (f, caixa) => { f.caixa = caixa; return f; };
  const elip = (cx, cy, rx, ry, e = 2) => comCaixa((x, y) => {
    const u = (x - cx) / rx, v = (y - cy) / ry;
    if (Math.abs(u) ** e + Math.abs(v) ** e > 1) return null;
    const nx = Math.sign(u) * Math.abs(u) ** (e - 1), ny = Math.sign(v) * Math.abs(v) ** (e - 1), m = Math.min(1, Math.hypot(nx, ny));
    return [nx, ny, Math.sqrt(1 - m * m)];
  }, [cx - rx, cy - ry, cx + rx, cy + ry]);
  const caps = (x0, y0, r0, x1, y1, r1 = r0) => comCaixa((x, y) => {
    const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
    const r = r0 + (r1 - r0) * t, ex = (x - x0 - dx * t) / r, ey = (y - y0 - dy * t) / r, m = Math.hypot(ex, ey);
    return m > 1 ? null : [ex, ey, Math.sqrt(1 - m * m)];
  }, [Math.min(x0 - r0, x1 - r1, x0 - r1, x1 - r0), Math.min(y0, y1) - Math.max(r0, r1), Math.max(x0, x1) + Math.max(r0, r1), Math.max(y0, y1) + Math.max(r0, r1)]);
  const uniao = (...f) => comCaixa((x, y) => { let b = null; for (const g of f) { const n = g(x, y); if (n && (!b || n[2] > b[2])) b = n; } return b; },
    f.every(g => g.caixa) ? [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...f.map(g => g.caixa[i]))) : null);
  const corta = (f, ok) => comCaixa((x, y) => ok(x, y) ? f(x, y) : null, f.caixa);
  // dois ossos (joelho, cotovelo): devolve a dobra e a ponta alcançada
  function osso(x0, y0, x1, y1, a, b, lado) {
    let dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 0.01; const mx = a + b - 0.05;
    if (d > mx) { x1 = x0 + dx * mx / d; y1 = y0 + dy * mx / d; dx = x1 - x0; dy = y1 - y0; d = mx; }
    const c = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(0, a * a - c * c));
    return [x0 + dx * c / d + lado * h * dy / d, y0 + dy * c / d - lado * h * dx / d, x1, y1];
  }

  // ---------- camadas
  // w, h = tamanho da grade; so = nomes das camadas a desenhar (as outras são ignoradas; sem ela, todas);
  // luz = outra direção da luz (desenho que o jogo gira na tela, como o corpo caído)
  function tela(W, H, so, luz = LUZ) {
    const slots = new Map(), marca = new Int32Array(W * H); let s = null, id = 0;   // marca = última parte que pintou o ponto
    const slot = nome => {
      if (so && !so.includes(nome)) { s = null; return; }
      if (!slots.has(nome)) slots.set(nome, { px: new Array(W * H).fill(null), det: new Uint8Array(W * H).fill(2), lay: new Int16Array(W * H) });
      s = slots.get(nome);
    };
    // o: th = limites dos tons, d = mais/menos luz, dobras = [x0, y0, x1, y1, força], textura(x, y), outra = [rampa, (x, y) => bool]
    const part = (forma, r, o = {}) => {
      if (!s) return;
      id++;
      const th = o.th || [-0.12, 0.26, 0.66, 0.9], novos = [];
      const [cx0, cy0, cx1, cy1] = forma.caixa || [0, 0, W, H];
      for (let y = Math.max(0, Math.floor(cy0)); y < H && y <= cy1 + 1; y++) for (let x = Math.max(0, Math.floor(cx0)); x < W && x <= cx1 + 1; x++) {
        const n = forma(x, y); if (!n) continue;
        let d = n[0] * luz[0] + n[1] * luz[1] + n[2] * luz[2] + (o.d || 0);
        for (const [x0, y0, x1, y1, f] of o.dobras || []) {
          const dx = x1 - x0, dy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1)));
          const ey = y - y0 - dy * t, q = Math.hypot(x - x0 - dx * t, ey);
          if (q < 0.75) d -= f; else if (q < 1.7 && ey > 0) d += f * 0.55;
        }
        if (o.textura) d += o.textura(x, y);
        let k = 0; while (k < 4 && d > th[k]) k++;
        novos.push([y * W + x, (o.outra && o.outra[1](x, y) ? o.outra[0] : r)[k]]);
      }
      if (o.linha !== false) {
        for (let n = 0; n < novos.length; n++) marca[novos[n][0]] = id;
        const risca = j => { if (j >= 0 && j < W * H && marca[j] !== id && s.px[j]) { s.px[j] = contato(s.px[j]); marca[j] = id; s.lay[j] = id; } };
        for (let n = 0; n < novos.length; n++) { const i = novos[n][0], c = i % W; if (c < W - 1) risca(i + 1); if (c) risca(i - 1); risca(i + W); risca(i - W); }
      }
      for (const [i, c] of novos) { s.px[i] = c; s.lay[i] = id; }
    };
    const p = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (s && x >= 0 && y >= 0 && x < W && y < H) { s.px[y * W + x] = RGB(c); s.lay[y * W + x] = ++id; } };
    // pinta só onde a camada já tem desenho (estampas não vazam para fora)
    const sobre = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (s && x >= 0 && y >= 0 && x < W && y < H && s.px[y * W + x]) p(x, y, c); };
    const fila = (x0, x1, y, c, f = p) => { for (let x = Math.round(x0); x <= Math.round(x1); x++) f(x, y, c); };
    return { slots, slot, part, p, sobre, fila };
  }

  const api = { clareia, tras, contato, LUZ, elip, caps, uniao, corta, osso, tela };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.Volume = api;
})();
