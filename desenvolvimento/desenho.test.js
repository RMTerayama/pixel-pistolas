// Orçamento de desenho: o cliente não pode voltar a gastar milhares de retângulos por quadro.
const test = require('node:test');
const assert = require('node:assert/strict');
const { medir } = require('./ferramentas/medir-desenho');

for (const [nome, opts, teto] of [
  ['Velho Oeste', { map: 0 }, 800],
  ['Praia (água e espuma)', { map: 2 }, 2000],
  ['horda no Cemitério', { map: 3, mode: 'zombie' }, 900],
]) test(`desenho por quadro dentro do teto: ${nome}`, () => {
  const { total, erros } = medir({ ...opts, quadros: 90 });
  assert.deepEqual(erros, []);
  assert.ok(total.fillRect > 50, 'a medição precisa enxergar o desenho');
  assert.ok(total.fillRect < teto, `fillRect por quadro: ${total.fillRect} (teto ${teto})`);
});
