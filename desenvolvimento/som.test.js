// Motor de som (public/som.js) sem navegador: cada som monta o grafo de áudio sem erro, todo som que o jogo
// pede existe, e a granada continua com o som antigo.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

// AudioContext falso: registra os nós criados; qualquer propriedade/método vira outro objeto falso
function fakeAudio({ clock = true } = {}) {
  const made = [];
  let now = 0;   // com clock, cada leitura avança 1 s: os sons não se acumulam e o limitador de vozes não corta
  const any = () => {
    const f = function () {};
    return new Proxy(f, {
      get: (t, k) => k === 'then' || typeof k === 'symbol' ? undefined : k === 'value' ? 0 : (k in t ? t[k] : any()),
      set: (t, k, v) => { t[k] = v; return true; },
      apply: () => any(),
    });
  };
  const ac = new Proxy({ sampleRate: 8000, get currentTime() { return clock ? now++ : 0; }, destination: any() }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createBuffer') return (ch, len) => ({ getChannelData: () => new Float32Array(Math.min(len, 4000)) });
      if (typeof k === 'string' && k.startsWith('create')) return () => { made.push(k); return any(); };
      return any();
    },
  });
  return { ac, made };
}
global.Painel = { output: ac => ac.destination };
const Som = require('./public/som.js');
const G = require('./public/shared.js');

test('todos os sons montam sem erro (cada arma, cada chão, cada aviso)', () => {
  const { ac, made } = fakeAudio();
  for (let gun = 0; gun < G.GUNS.length; gun++) assert.equal(Som.play('tiro', { gun }, ac), true, `tiro ${gun}`);
  assert.equal(Som.SHOT.length, G.GUNS.length, 'um som de tiro para cada arma');
  for (const surface of ['terra', 'areia', 'pedra', 'grama']) assert.equal(Som.play('foot', { surface }, ac), true, surface);
  for (const name of Object.keys(Som.CUES)) assert.equal(Som.play(name, { n: 4, pan: 0.5, far: 0.6, vol: 0.5 }, ac), true, name);
  for (const type of ['square', 'triangle', 'sawtooth', 'sine']) Som.tone(440, 660, 0.1, 0.05, type, 0, ac);
  // há eco (convolver) e compressor no fim da cadeia, e envelopes (gain) em cada voz
  assert.ok(made.includes('createConvolver') && made.includes('createDynamicsCompressor'));
  assert.ok(made.filter(k => k === 'createGain').length > 100);
  assert.equal(Som.play('nao-existe', {}, ac), false);
});

test('cada chão de mapa tem passo próprio', () => {
  for (const m of G.MAPS) assert.ok(Som.SURFACE[m.theme], `mapa ${m.theme} sem tipo de chão`);
});

test('todo som pedido pelo jogo existe; a granada (armada e explosão) continua com o som antigo', () => {
  const dir = path.join(__dirname, 'public');
  const src = ['game.js', 'visuals.js', 'caos-visual.js', 'emotes.js', 'resultado.js', 'audio.js', 'action.js', 'tutorial.js', 'sons.html'].map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const pedidos = new Set();
  for (const m of src.matchAll(/Som\.play\('([^']+)'/g)) pedidos.add(m[1]);
  for (const m of src.matchAll(/actionSound\([^,]+,\s*'([^']+)'/g)) pedidos.add(m[1]);
  for (const m of src.matchAll(/jeer\('([^']+)'/g)) pedidos.add(m[1]);
  for (const m of src.matchAll(/play\('([^']+)'/g)) pedidos.add(m[1]);
  for (const m of src.matchAll(/'(bandeira-[a-z]+)'/g)) pedidos.add(m[1]);
  ['slash', 'whip', 'saw', 'sword'].forEach(c => pedidos.add(c));          // BLADE_CUES no game.js
  pedidos.delete('armed');
  for (const p of pedidos) assert.ok(Som.CUES[p], `som "${p}" pedido no código mas ausente em som.js`);
  // granada: action.js manda 'armed' para o som antigo e a explosão do game.js não passa pelo som.js
  assert.ok(!Som.CUES.armed);
  assert.match(fs.readFileSync(path.join(dir, 'action.js'), 'utf8'), /cue !== 'armed'/);
  assert.match(fs.readFileSync(path.join(dir, 'game.js'), 'utf8'), /noise\(0\.5, 0\.65, 1300\); tone\(130, 32, 0\.36, 0\.24, 'triangle'\);/);
});

test('limitador de vozes: tiros de longe da mesma arma se espaçam, os de perto sempre tocam, e há teto', () => {
  const { ac, made } = fakeAudio({ clock: false });
  const built = () => made.filter(k => k === 'createStereoPanner').length;
  for (let i = 0; i < 10; i++) assert.equal(Som.play('tiro', { gun: 2, far: 0.55 }, ac), true, 'cortado também conta como tratado');
  assert.equal(built(), 1, 'dez tiros de SMG de longe no mesmo instante viram um');
  Som.play('tiro', { gun: 11, far: 0.55 }, ac);
  assert.equal(built(), 2, 'outra arma de longe toca');
  Som.play('tiro', { gun: 2, far: 0.55, delay: 0.1 }, ac);
  assert.equal(built(), 3, 'a mesma arma volta a tocar depois do intervalo');
  for (let i = 0; i < 5; i++) Som.play('tiro', { gun: 2 }, ac);
  assert.equal(built(), 8, 'o meu tiro (perto) sempre toca');
  for (let i = 0; i < 100; i++) Som.play('dano', {}, ac);
  assert.ok(built() < 60, `teto de vozes ao mesmo tempo (${built()})`);
});
