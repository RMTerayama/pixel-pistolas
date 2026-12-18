const test = require('node:test');
const assert = require('node:assert/strict');
const { OPTIONS, N, norm, hashSkin } = require('./public/skins.js');
const axis = key => OPTIONS.findIndex(o => o.key === key);

test('10 eixos de visual, cada um com até 32 opções, eixos antigos na mesma ordem', () => {
  assert.equal(OPTIONS.length, 10);
  assert.deepEqual(OPTIONS.slice(0, 7).map(o => o.key), ['pele', 'cabelo', 'corCabelo', 'barba', 'roupa', 'calca', 'acessorio']);
  assert.deepEqual(OPTIONS.slice(7).map(o => o.key), ['chapeu', 'calcado', 'costas']);
  for (const n of N) assert(n >= 2 && n <= 32);
});

test('visual antigo de 7 valores é preservado e ganha os eixos novos zerados', () => {
  assert.deepEqual(norm([2, 1, 3, 4, 5, 6, 7], 9), [2, 1, 3, 4, 5, 6, 7, 0, 0, 0]);
  assert.deepEqual(norm([0, 4, 0, 0, 0, 0, 0], 9), [0, 4, 0, 0, 0, 0, 0, 0, 0, 0]);
});

test('boné, gorro e bandana antigos viram chapéu; topete, franja e cacheado mudam de número', () => {
  const hair = axis('cabelo'), hat = axis('chapeu');
  for (const [old, wantHat] of [[6, 'Boné'], [7, 'Gorro'], [8, 'Bandana']]) {
    const sk = norm([1, old, 2, 0, 0, 0, 0], 9);
    assert.equal(OPTIONS[hat].names[sk[hat]], wantHat);
    assert.equal(OPTIONS[hair].names[sk[hair]], 'Curto');
  }
  for (const [old, name] of [[9, 'Topete'], [10, 'Franja'], [11, 'Cacheado']])
    assert.equal(OPTIONS[hair].names[norm([0, old, 0, 0, 0, 0, 0], 9)[hair]], name);
});

test('visual novo de 10 valores fica como está e valores fora da faixa dão a volta', () => {
  const sk = [1, 2, 3, 1, 2, 3, 1, 4, 5, 3];
  assert.deepEqual(norm(sk, 9), sk);
  const wrapped = norm([-1, 99, 0, 0, 0, 0, 0, 31, -2, 6], 9);
  wrapped.forEach((v, i) => assert(v >= 0 && v < N[i], `eixo ${i} = ${v}`));
  assert.equal(wrapped[0], N[0] - 1);
});

test('sem visual ou visual curto demais: sorteio estável pelo id', () => {
  for (const bad of [null, undefined, 'x', [], [1, 2, 3]]) assert.deepEqual(norm(bad, 42), hashSkin(42));
  assert.notDeepEqual(hashSkin(1), hashSkin(2));
  hashSkin(7).forEach((v, i) => assert(v >= 0 && v < N[i]));
});
