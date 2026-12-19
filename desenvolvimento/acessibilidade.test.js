// Acessibilidade de cores: jogadores, times e barra de vida continuam distinguíveis com daltonismo
// (simulação de Machado 2009, severidade total) e as cores dos jogadores são legíveis como texto no feed.
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./public/shared.js');
const Hud = require('./public/hud.js');

const M = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const gam = c => c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
const sim = (h, t) => { if (t === 'normal') return hex(h); const l = hex(h).map(lin); return M[t].map(r => gam(Math.min(1, Math.max(0, r[0] * l[0] + r[1] * l[1] + r[2] * l[2])))); };
function lab(rgb) { const [r, g, b] = rgb.map(lin);
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = v => v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116; [x, y, z] = [f(x), f(y), f(z)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; }
function de2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2, G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G), C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (b, a) => { const v = Math.atan2(b, a) / rad; return v < 0 ? v + 360 : v; }, h1 = h(b1, a1p), h2 = h(b2, a2p);
  const dL = L2 - L1, dC = C2p - C1p; let dh = h2 - h1; if (C1p * C2p === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh * rad / 2), Lm = (L1 + L2) / 2, Cmp = (C1p + C2p) / 2;
  let hm = h1 + h2; if (C1p * C2p !== 0) { if (Math.abs(h1 - h2) > 180) hm += h1 + h2 < 360 ? 360 : -360; hm /= 2; }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const SL = 1 + 0.015 * (Lm - 50) ** 2 / Math.sqrt(20 + (Lm - 50) ** 2), SC = 1 + 0.045 * Cmp, SH = 1 + 0.015 * Cmp * T;
  const RT = -2 * Math.sqrt(Cmp ** 7 / (Cmp ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH)); }
const lum = h => { const [r, g, b] = hex(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const de = (a, b, t) => de2000(lab(sim(a, t)), lab(sim(b, t)));
const minPair = (cols, t) => { let m = Infinity; for (let i = 0; i < cols.length; i++) for (let j = i + 1; j < cols.length; j++) m = Math.min(m, de(cols[i], cols[j], t)); return m; };

test('cores dos jogadores: distinguíveis com visão normal, protanopia e deuteranopia; legíveis no feed', () => {
  assert.equal(new Set(G.COLORS).size, G.COLORS.length);
  for (const t of ['normal', 'protan', 'deutan']) assert.ok(minPair(G.COLORS, t) >= 14, `${t}: ${minPair(G.COLORS, t).toFixed(1)}`);
  assert.ok(minPair(G.COLORS, 'tritan') >= 9, 'tritanopia');
  for (const c of G.COLORS) assert.ok(contrast(c, '#151124') >= 4.45, `${c} sobre o painel`);
  assert.equal(G.OLD_COLORS.length, G.COLORS.length, 'cada cor antiga tem uma nova de mesmo nome');
});

test('times e barra de vida: distinguíveis em todos os tipos; pouca vida pulsa (aviso que não depende de cor)', () => {
  const teams = G.TEAMS.map(t => t.color);
  for (const t of ['normal', 'protan', 'deutan', 'tritan']) {
    assert.ok(minPair(teams, t) >= 25, `times ${t}`);
    assert.ok(minPair(Hud.HP_COLORS, t) >= 20, `vida ${t}: ${minPair(Hud.HP_COLORS, t).toFixed(1)}`);
  }
  for (const c of Hud.HP_COLORS) assert.ok(contrast(c, '#151124') >= 4.5, `${c} como texto no HUD`);
  assert.equal(Hud.hpColor(1), Hud.HP_COLORS[0]);
  assert.equal(Hud.hpColor(0.4), Hud.HP_COLORS[1]);
  const low = new Set([0, 0.1, 0.2, 0.3].map(t => Hud.hpColor(0.2, t)));
  assert.ok(low.size > 1, 'com pouca vida a cor muda com o tempo');
});
