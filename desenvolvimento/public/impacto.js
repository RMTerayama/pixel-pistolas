// Pixel Pistolas — partículas de impacto HD-2D (Etapa 3), só visuais.
//   spark  — faíscas aditivas com rastro (bala na parede, escudo, lâmina)
//   smoke  — baforadas de fumaça/poeira em subpixels que sobem, crescem e somem (com lado iluminado)
//   chips  — lascas que voam, caem com gravidade, quicam e deixam sombra (parede, caixa, explosão)
//   word   — onomatopeia de quadrinho ("TONG!", "PLAFT!") que estoura, gira um pouco e sobe
// Tudo em coordenadas do mundo; o game.js chama draw(ctx, dt, leve) depois das partículas antigas.
// "Reduzir tremor e efeitos" (leve) corta a quantidade pela metade e tira a fumaça dos tiros.
const Impacto = (() => {
  const sparks = [], smokes = [], bits = [], words = [];
  const CAP = { sparks: 220, smokes: 90, bits: 120, words: 8 };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const q = v => Math.round(v * 3) / 3;           // grade de 1/3 de pixel (igual aos sprites)
  let leve = false;
  const n = k => Math.max(1, Math.round(leve ? k / 2 : k));
  const push = (arr, cap, o) => { if (arr.length >= cap) arr.shift(); arr.push(o); };

  function spark(x, y, { n: k = 6, col = '255,214,130', speed = 90, dir = null, spread = Math.PI, life = 0.22 } = {}) {
    for (let i = 0, m = n(k); i < m; i++) {
      const a = dir === null ? rnd(0, Math.PI * 2) : dir + rnd(-spread, spread) / 2, s = rnd(0.35, 1) * speed;
      push(sparks, CAP.sparks, { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.6, 1) * life, max: life, col });
    }
  }
  function smoke(x, y, { n: k = 3, col = '128,118,138', size = 2.4, rise = 10, life = 0.8, spread = 4, dark = 0 } = {}) {
    for (let i = 0, m = n(k); i < m; i++)
      push(smokes, CAP.smokes, { x: x + rnd(-spread, spread), y: y + rnd(-spread, spread) * 0.6, vx: rnd(-6, 6), vy: -rise * rnd(0.6, 1.2),
        r: size * rnd(0.7, 1.1), grow: size * 1.6, life: life * rnd(0.8, 1.2), max: life * 1.2, col, dark });
  }
  function chips(x, y, { n: k = 5, cols = ['#8a8296', '#5d566b', '#b7aec4'], speed = 55, up = 40 } = {}) {
    for (let i = 0, m = n(k); i < m; i++) {
      const a = rnd(0, Math.PI * 2), s = rnd(0.3, 1) * speed;
      push(bits, CAP.bits, { x, y, z: rnd(1, 4), vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: rnd(0.5, 1) * up,
        c: cols[i % cols.length], life: rnd(0.7, 1.1), bounced: 0, w: Math.random() < 0.4 ? 2 / 3 : 1 });
    }
  }
  function word(x, y, text, col = '#9df6ff', { size = 9, life = 0.75 } = {}) {
    push(words, CAP.words, { x, y, text, col, size, life, max: life, tilt: rnd(-0.18, 0.18) });
  }
  function clear() { sparks.length = smokes.length = bits.length = words.length = 0; }

  // círculo cheio em faixas de 1/3 px (pixel art, sem borrão)
  function disc(ctx, x, y, r) {
    for (let dy = -r; dy <= r + 1e-6; dy += 1 / 3) {
      const hw = r * Math.sqrt(Math.max(0, 1 - (dy / r) ** 2));
      if (hw < 1 / 6) continue;
      ctx.fillRect(q(x - hw), q(y + dy), Math.max(1 / 3, q(x + hw) - q(x - hw)), 1 / 3);
    }
  }
  // o mesmo círculo pré-desenhado (3x, cor cheia) e reaproveitado com globalAlpha: uma baforada grande
  // custava ~125 fillRect por quadro; agora é um drawImage. Sem document (Node) cai no disc() direto.
  const discs = new Map();
  function blob(ctx, x, y, r, col, a) {
    const rq = Math.max(1, Math.round(r * 3));
    if (typeof document === 'undefined' || rq > 90) {
      ctx.fillStyle = `rgba(${col},${a.toFixed(3)})`; disc(ctx, x, y, r); return;
    }
    const key = col + '|' + rq;
    let c = discs.get(key);
    if (!c) {
      if (discs.size > 600) discs.clear();
      const R = rq / 3, sz = rq * 2 + 4;
      c = document.createElement('canvas'); c.width = c.height = sz;
      const g = c.getContext('2d'); g.scale(3, 3); g.fillStyle = `rgb(${col})`;
      disc(g, sz / 6, sz / 6, R);
      discs.set(key, c);
    }
    const prevA = ctx.globalAlpha, prevS = ctx.imageSmoothingEnabled;
    ctx.globalAlpha = prevA * a; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(c, q(x) - c.width / 6, q(y) - c.height / 6, c.width / 3, c.height / 3);
    ctx.globalAlpha = prevA; ctx.imageSmoothingEnabled = prevS;
  }
  // texto de quadrinho: contorno grosso escuro na cor do texto, metade de cima mais clara, estrela atrás
  function comic(ctx, w) {
    const age = w.max - w.life, pop = age < 0.1 ? 1.7 - age / 0.1 * 0.7 : 1, fade = Math.min(1, w.life / 0.25);
    ctx.save();
    ctx.translate(Math.round(w.x), Math.round(w.y - 10 - age * 14)); ctx.rotate(w.tilt); ctx.scale(pop, pop);
    ctx.globalAlpha = fade;
    // estrela de impacto
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, r = (i % 2 ? 6 : 11) + (i % 4 === 0 ? 2 : 0);
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * 1.4, Math.sin(a) * r * 0.8);
    }
    ctx.closePath(); ctx.fill();
    ctx.font = `bold ${w.size}px "Courier New", monospace`; ctx.textAlign = 'center';
    const HDx = typeof window !== 'undefined' ? window.HD2D : require('./hd2d'), [r, g, b] = HDx.hex2rgb(w.col);
    const line = `rgb(${Math.round(r * 0.22 + 12)},${Math.round(g * 0.16 + 8)},${Math.round(b * 0.28 + 18)})`;
    ctx.lineJoin = 'round'; ctx.strokeStyle = line;
    ctx.lineWidth = 3; ctx.strokeText(w.text, 1, 4);                                   // sombra deslocada
    ctx.lineWidth = 2.4; ctx.strokeText(w.text, 0, 3);                                 // contorno grosso
    ctx.fillStyle = w.col; ctx.fillText(w.text, 0, 3);
    ctx.save(); ctx.beginPath(); ctx.rect(-40, -10, 80, 9.5); ctx.clip();         // brilho na metade de cima
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillText(w.text, 0, 3);
    ctx.restore();
    ctx.restore();
  }

  function draw(ctx, dt, light = false) {
    leve = !!light;
    // fumaça (normal) por baixo das faíscas
    for (let i = smokes.length - 1; i >= 0; i--) {
      const s = smokes[i]; s.life -= dt;
      if (s.life <= 0) { smokes.splice(i, 1); continue; }
      const f = 1 - s.life / s.max;
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.96; s.vy *= 0.97;
      const r = s.r + s.grow * f, a = Math.min(1, s.life * 3) * (0.5 - f * 0.3);
      blob(ctx, s.x, s.y, r, s.col, a);
      blob(ctx, s.x - r * 0.3, s.y - r * 0.35, r * 0.55, '255,240,220', a * (s.dark ? 0.15 : 0.35));   // lado da luz
    }
    // lascas: caem com gravidade, quicam uma vez e somem
    for (let i = bits.length - 1; i >= 0; i--) {
      const c = bits[i]; c.life -= dt;
      if (c.life <= 0) { bits.splice(i, 1); continue; }
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.vz -= 220 * dt;
      if (c.z <= 0) { c.z = 0; if (c.bounced++ < 1) c.vz = -c.vz * 0.35; else c.vz = 0; c.vx *= 0.5; c.vy *= 0.5; }
      ctx.globalAlpha = Math.min(1, c.life * 3);
      ctx.fillStyle = 'rgba(20,12,30,.35)'; ctx.fillRect(q(c.x - 1 / 3), q(c.y + 1 / 3), 2 / 3 + c.w / 3, 1 / 3);
      ctx.fillStyle = c.c; ctx.fillRect(q(c.x), q(c.y - c.z), c.w, c.w);
      ctx.fillStyle = 'rgba(255,240,210,.5)'; ctx.fillRect(q(c.x), q(c.y - c.z), 1 / 3, 1 / 3);
    }
    ctx.globalAlpha = 1;
    // faíscas: aditivas, com rastro na direção do movimento
    const op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]; s.life -= dt;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.88; s.vy = s.vy * 0.88 + 60 * dt;
      const a = Math.min(1, s.life / s.max * 1.6), sp = Math.hypot(s.vx, s.vy) || 1;
      for (let k = 0; k < 4; k++) {
        const d = k * Math.min(1.2, sp * 0.012);
        ctx.fillStyle = `rgba(${k ? s.col : '255,250,235'},${(a * (1 - k * 0.22)).toFixed(3)})`;
        ctx.fillRect(q(s.x - s.vx / sp * d), q(s.y - s.vy / sp * d), 1 / 3 + (k ? 0 : 1 / 3), 1 / 3 + (k ? 0 : 1 / 3));
      }
    }
    ctx.globalCompositeOperation = op;
    for (let i = words.length - 1; i >= 0; i--) {
      const w = words[i]; w.life -= dt;
      if (w.life <= 0) { words.splice(i, 1); continue; }
      comic(ctx, w);
    }
  }

  const api = { spark, smoke, chips, word, draw, clear, get count() { return sparks.length + smokes.length + bits.length + words.length; } };
  if (typeof window !== 'undefined') window.Impacto = api;
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Impacto;
