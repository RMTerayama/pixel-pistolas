// Objetos do cenário com volume em 5 tons (objetos.js): grades puras e o preparo aos poucos na tela inicial.
const test = require('node:test');
const assert = require('node:assert/strict');
const O = require('./public/objetos');
const Temas = require('./public/temas');
const G = require('./public/shared');
const { abrir } = require('./navegador-falso');

const usados = new Map();
for (const def of G.MAPS) for (const [idx, [, , w, h, kind]] of (def.props || []).entries()) if (O.tem(kind)) usados.set([kind, w, h, idx % 12].join(), [kind, w * 16, h * 16, idx % 12]);

test('objetos: todo tipo daqui existe num mapa e continua tendo o desenho simples de reserva', () => {
  for (const kind of O.TIPOS) {
    const def = G.MAPS.find(d => (d.props || []).some(p => p[4] === kind));
    assert.ok(def, kind + ' não está em nenhum mapa');
    assert.ok(Temas.kinds(def.theme).includes(kind), kind + ' sem reserva em temas.js');
  }
});

test('objetos: cobrem o tamanho de colisão, não batem na borda da grade e são sempre iguais', () => {
  for (const [kind, W, H, idx] of usados.values()) {
    const g = O.desenha(kind, W, H, idx), { w, h, px } = g, nome = `${kind} ${W}x${H} #${idx}`;
    assert.equal(w, W * O.SUB + 2 * O.M); assert.equal(h, H * O.SUB + 2 * O.M);
    let dentro = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!px[y * w + x]) continue;
      assert.ok(x && y && x < w - 1 && y < h - 1, nome + ' cortado na borda da margem');
      if (x >= O.M && y >= O.M && x < w - O.M && y < h - O.M) dentro++;
    }
    const parte = dentro / (W * H * 9);
    assert.ok(parte > (['coqueiro', 'arvore'].includes(kind) ? 0.35 : 0.5), `${nome}: só ${(parte * 100).toFixed(0)}% do bloqueio aparece`);
    assert.deepEqual(O.desenha(kind, W, H, idx).px, px, nome + ' mudou de um desenho para o outro');
  }
});

test('objetos: adianta faz um por vez até o mapa ficar pronto; o mapa pinta sem erro', () => {
  const b = abrir();
  const n = b.eval('(() => { const d = GAME.MAPS.find(m => m.theme === "west"); let n = 0; while (Objetos.adianta(d)) n++; return [n, Objetos.adianta(d)]; })()');
  assert.ok(n[0] < 80 && n[1] === false);
  for (let i = 0; i < G.MAPS.length; i++) b.eval(`Ambiente.preview(document.createElement('canvas'), ${i})`);
  assert.deepEqual(b.errors, []);
});

test('objetos: pressa prepara o mapa da sala aos poucos e só o último pedido avisa', async () => {
  const b = abrir();
  b.eval('globalThis.avisos = []; Objetos.pressa(GAME.MAPS[5], () => avisos.push(5)); Objetos.pressa(GAME.MAPS[4], () => avisos.push(4)); globalThis.cedo = avisos.length');
  assert.equal(b.eval('cedo'), 0, 'não faz tudo de uma vez');
  for (let i = 0; i < 100 && !b.eval('avisos.length'); i++) { if (b.tick) b.tick(20); await new Promise(r => setTimeout(r, 10)); }
  assert.equal(b.eval('avisos.join()'), '4'); assert.equal(b.eval('Objetos.adianta(GAME.MAPS[4])'), false);
});
