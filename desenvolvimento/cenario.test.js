// Cenário HD-2D (public/cenario.js): luz por lugar e sprites dos objetos/bichos, sem navegador.
const test = require('node:test');
const assert = require('node:assert/strict');

// canvas mínimo: guarda os pixels que o acabamento HD entrega
global.document = {
  createElement() {
    const c = { width: 0, height: 0, pixels: null };
    c.getContext = () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: img => { c.pixels = img.data; },
      fillRect() {},                                   // sombra (hd2d.js): desenhada com retângulos, sem pixels
    });
    return c;
  },
};
const Cenario = require('./public/cenario.js');
const G = require('./public/shared.js');

function fakeCtx() {
  const calls = [];
  const ctx = new Proxy({ calls }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => ({ addColorStop() {} });
      return (...a) => { calls.push([k, ...a]); };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  return ctx;
}
const sprites = ctx => ctx.calls.filter(c => c[0] === 'drawImage' && c[1].pixels);   // sem a sombra do chão
const images = ctx => sprites(ctx).map(c => c[1]);

test('cada mapa tem luz própria (direção para baixo/direita, cor e força) e a Cidade tem a sombra mais longa', () => {
  const themes = G.MAPS.map(m => m.theme);
  for (const th of themes) {
    const s = Cenario.SUN[th];
    assert.ok(s, `sem luz para ${th}`);
    assert.ok(s.dx > 0 && s.dy > 0 && s.a > 0 && s.a < 0.5);
    assert.match(s.col, /^\d+,\d+,\d+$/);
  }
  const len = s => Math.hypot(s.dx, s.dy);
  assert.ok(themes.every(th => len(Cenario.SUN[th]) <= len(Cenario.SUN.city)));
  assert.equal(Cenario.themeOf({ MAPS: G.MAPS, mapIndex: 2 }), 'beach');
  assert.equal(Cenario.sunOf({ MAPS: G.MAPS, mapIndex: 99 }), Cenario.SUN.west);
});

test('bichos: todas as espécies e quadros viram sprites com contorno, e o espelhado é outro sprite', () => {
  for (const kind of ['galinha', 'galinha2', 'gaivota', 'pombo', 'corvo', 'pardal']) {
    const seen = new Set();
    for (let f = 0; f <= 4; f++) for (const flip of [false, true]) {
      const ctx = fakeCtx();
      Cenario.drawBird(ctx, kind, f, 100, 100, flip, f === 4 ? 5 : 0);
      const [img] = images(ctx);
      assert.ok(img && img.pixels, `${kind} ${f}`);
      let solid = 0;
      for (let i = 3; i < img.pixels.length; i += 4) if (img.pixels[i] === 255) solid++;
      assert.ok(solid > 40, `${kind} ${f} quase vazio`);
      seen.add(img);
    }
    assert.equal(seen.size, 10, `${kind}: cada quadro/lado deveria ser um sprite próprio`);
  }
});

test('kit de cura e raio: sprite aceso e apagado (recarregando) diferentes, desenhados no lugar do item', () => {
  for (const isBolt of [false, true]) {
    const on = fakeCtx(), off = fakeCtx();
    Cenario.item(on, [200, 120, isBolt, 0], 1);
    Cenario.item(off, [200, 120, isBolt, 5], 1);
    const a = images(on)[0], b = images(off)[0];
    assert.ok(a && b && a !== b);
    const [, , x, y, w, h] = sprites(on)[0];
    assert.ok(Math.abs(x + w / 2 - 200) < 1 && y < 120 && y + h <= 126, 'centrado no item, com a base na sombra');
  }
});

test('caixa de suprimento: com paraquedas enquanto cai, só a caixa no chão', () => {
  const air = fakeCtx(), ground = fakeCtx();
  Cenario.supply(air, 300, 200, '#e74c3c', 0.6, 2, 1);
  Cenario.supply(ground, 300, 200, '#e74c3c', 0, 2, 1);
  assert.ok(images(air).length > images(ground).length);
  assert.ok(images(ground).length >= 1);
});
