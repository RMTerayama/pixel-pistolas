// Etapa 3 HD-2D sem navegador: armas (arsenal.js), ícones e emblemas (hud.js) e impactos (impacto.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const HD = require('./public/hd2d.js');
const G = require('./public/shared.js');
const Arsenal = require('./public/arsenal.js');
const Hud = require('./public/hud.js');
const Impacto = require('./public/impacto.js');

const filled = g => g.px.filter(Boolean).length;
const same = (a, b) => a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const BLADES = ['faca', 'espada', 'serra0', 'serra1', 'chicote', 'granada'];

test('armas: as 14 armas e as lâminas têm desenho próprio, com a cor da arma bem visível', () => {
  const seen = new Set();
  G.GUNS.forEach((gun, id) => {
    const g = Arsenal.grid(id);
    assert.ok(filled(g) > 60, `${gun.name} quase vazia`);
    const c = HD.hex2rgb(gun.color);
    const n = g.px.filter(p => same(p, c)).length;
    assert.ok(n >= 6, `${gun.name}: a cor da arma (${gun.color}) precisa aparecer (${n} px)`);
    const key = g.px.map(p => (p ? p.join(',') : '')).join('|');
    assert.ok(!seen.has(key), `${gun.name} igual a outra arma`); seen.add(key);
    assert.equal(g.w, (Arsenal.LEN[id] + 7) * 3, 'o cano termina onde terminava no desenho antigo');
  });
  for (const id of BLADES) assert.ok(filled(Arsenal.grid(id)) > 40, id);
  // a motosserra tem dois quadros (corrente correndo)
  assert.notDeepEqual(Arsenal.grid('serra0').px, Arsenal.grid('serra1').px);
});

test('armas: a versão para a esquerda é espelhada de cima para baixo antes da luz (luz continua vindo de cima)', () => {
  for (const id of [0, 3, 7, 'espada']) {
    const a = Arsenal.grid(id), b = Arsenal.grid(id, true);
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++)
      assert.deepEqual(b.px[y * a.w + x], a.px[(a.h - 1 - y) * a.w + x]);
  }
});

test('armas: acabamento sem preto puro e com contorno', () => {
  for (const id of [...G.GUNS.keys(), ...BLADES]) {
    const out = HD.finish(Arsenal.grid(id));
    let solid = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      if (!out.data[i + 3]) continue;
      assert.ok(out.data[i] + out.data[i + 1] + out.data[i + 2] > 0, `${id}: preto puro`);
      solid++;
    }
    assert.ok(solid > 60);
  }
});

test('emblemas: cada conquista, prêmio do vexame e categoria do Hall tem desenho próprio', () => {
  for (const c of G.CONQUISTAS) assert.ok(Hud.MOTIF[c.id], `conquista ${c.id} sem emblema`);
  // títulos vindos do servidor (partida.js → AWARDS e estatisticas.js → hall)
  const awards = [...fs.readFileSync(path.join(__dirname, 'partida.js'), 'utf8').matchAll(/\{ t: '([^']+)', v:/g)].map(m => m[1]);
  const hall = [...fs.readFileSync(path.join(__dirname, 'estatisticas.js'), 'utf8').matchAll(/cat\('([^']+)'/g)].map(m => m[1]);
  assert.ok(awards.length >= 6 && hall.length >= 6, `${awards} / ${hall}`);
  for (const t of [...awards, ...hall]) assert.ok(Hud.BY_TITLE[t] && Hud.MOTIF[Hud.BY_TITLE[t]], `"${t}" sem emblema`);
  // todos montam nos três tipos; bloqueado fica sem cor
  for (const key of [...G.CONQUISTAS.map(c => c.id), ...awards]) for (const kind of ['ouro', 'vexame', 'apagado']) {
    const g = Hud.badgeGrid(key, kind);
    assert.ok(filled(g) > 300, `${key}/${kind}`);
    if (kind === 'apagado') for (const p of g.px) if (p) assert.ok(Math.max(...p) - Math.min(...p) < 40, `${key}: bloqueado colorido ${p}`);
  }
  // desenhos diferentes entre si
  const sigs = new Set(G.CONQUISTAS.map(c => Hud.badgeGrid(c.id).px.map(p => (p ? p.join() : '')).join('|')));
  assert.equal(sigs.size, G.CONQUISTAS.length);
});

test('ícones do HUD montam todos', () => {
  for (const k of ['vida', 'escudo', 'bala', 'granada', 'dash', 'pulo', 'sinal', 'faca', 'caveira', 'emote', 'som', 'trofeu'])
    assert.ok(filled(Hud.iconGrid(k)) > 40, k);
});

function fakeCtx() {
  const calls = [];
  return new Proxy({ calls, globalAlpha: 1, globalCompositeOperation: 'source-over' }, {
    get(t, k) { if (k in t) return t[k]; return (...a) => { calls.push(k); }; },
    set(t, k, v) { t[k] = v; return true; },
  });
}
test('impactos: faíscas, fumaça, lascas e onomatopeia somem sozinhas; modo leve usa menos partículas; tem limite', () => {
  Impacto.clear();
  Impacto.spark(10, 10, { n: 8 }); Impacto.smoke(10, 10, { n: 4 }); Impacto.chips(10, 10, { n: 6 }); Impacto.word(10, 10, 'TONG!');
  assert.equal(Impacto.count, 19);
  const ctx = fakeCtx();
  Impacto.draw(ctx, 0.016);
  assert.ok(ctx.calls.includes('fillText') || ctx.calls.includes('strokeText'), 'desenha o TONG!');
  assert.equal(ctx.globalCompositeOperation, 'source-over', 'devolve o modo de mistura');
  for (let i = 0; i < 200; i++) Impacto.draw(ctx, 0.016);
  assert.equal(Impacto.count, 0, 'tudo sumiu em ~3 s');
  Impacto.draw(ctx, 0, true);                 // "Reduzir tremor e efeitos"
  Impacto.spark(0, 0, { n: 8 });
  assert.equal(Impacto.count, 4);
  Impacto.draw(ctx, 0, false); Impacto.clear();
  for (let i = 0; i < 100; i++) Impacto.spark(0, 0, { n: 10 });
  assert.ok(Impacto.count <= 220, 'limite de faíscas');
  Impacto.clear();
});
