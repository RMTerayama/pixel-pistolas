// Base visual HD-2D (public/hd2d.js) e sprites dos personagens e zumbis (public/skins.js), sem navegador.
const test = require('node:test');
const assert = require('node:assert/strict');
const HD = require('./public/hd2d.js');
const S = require('./public/skins.js');

const rgbaAt = (out, x, y) => { const i = (y * out.w + x) * 4; return [...out.data.slice(i, i + 4)]; };
const luma = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;

test('acabamento: contorno colorido (nunca preto puro), escuro e com cantos meio transparentes', () => {
  const g = HD.grid(6, 6); g.R(1, 1, 4, 4, '#3498db');
  const out = HD.finish(g);
  assert.equal(out.w, 8); assert.equal(out.h, 8);
  let outline = 0, aa = 0;
  for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) {
    const [r, gg, b, a] = rgbaAt(out, x, y);
    if (!a) continue;
    assert.ok(r + gg + b > 0, `pixel (${x},${y}) preto puro`);
    if (a < 255) aa++;
  }
  // contorno à direita do quadrado: escuro e puxado para a cor dele (azul > vermelho)
  const line = rgbaAt(out, 6, 3);
  assert.equal(line[3], 255);
  assert.ok(luma(line) < 60, 'contorno escuro');
  assert.ok(line[2] > line[0], 'contorno herda o tom da cor vizinha');
  outline = rgbaAt(out, 1, 1);                          // canto do contorno (só diagonal)
  assert.ok(outline[3] > 0 && outline[3] < 255, 'canto com anti-aliasing manual');
  assert.ok(aa >= 4);
});

test('acabamento: luz de cima/esquerda, sombra embaixo/direita, também com o sprite espelhado', () => {
  const g = HD.grid(9, 9); g.R(1, 1, 7, 7, '#808080');
  for (const flip of [false, true]) {
    const out = HD.finish(g, { flip });
    const top = rgbaAt(out, 5, 2), mid = rgbaAt(out, 5, 5), bottom = rgbaAt(out, 5, 8);
    const left = rgbaAt(out, 2, 5), right = rgbaAt(out, 8, 5);
    assert.ok(luma(top) > luma(mid), `topo mais claro (flip=${flip})`);
    assert.ok(luma(bottom) < luma(mid), `base mais escura (flip=${flip})`);
    assert.ok(luma(left) > luma(right), `luz sempre da esquerda do mundo (flip=${flip})`);
    assert.ok(top[0] >= top[2], 'luz quente');
    assert.ok(bottom[2] >= bottom[0], 'sombra fria');
  }
  // detalhe (D) mantém a cor exata
  const d = HD.grid(5, 5); d.R(0, 0, 5, 5, '#808080'); d.D(2, 0, '#ff0000');
  assert.deepEqual(rgbaAt(HD.finish(d), 3, 1).slice(0, 3), [255, 0, 0]);
  // dano: silhueta toda branca
  const w = HD.finish(g, { flash: true });
  assert.deepEqual(rgbaAt(w, 4, 4), [255, 255, 255, 255]);
});

test('sombra projetada: oval translúcida que encolhe e clareia com a altura', () => {
  const medir = alt => {
    const rects = [], ctx = { fillStyle: '', fillRect: (x, y, w, h) => rects.push({ x, y, w, h, a: +/,([\d.]+)\)$/.exec(ctx.fillStyle)[1] }) };
    HD.shadow(ctx, 100, 50, 6, alt);
    const xs = rects.map(r => r.x), xe = rects.map(r => r.x + r.w), ys = rects.map(r => r.y), ye = rects.map(r => r.y + r.h);
    return { w: Math.max(...xe) - Math.min(...xs), h: Math.max(...ye) - Math.min(...ys), a: Math.max(...rects.map(r => r.a)), rects };
  };
  const chao = medir(0), alto = medir(10);
  assert.ok(chao.w > chao.h * 2, 'oval achatada');
  assert.ok(Math.abs(chao.w - 12) < 1.5, 'largura ~ 2 raios');
  assert.ok(alto.w < chao.w && alto.a < chao.a, 'no ar fica menor e mais clara');
  assert.ok(chao.a < 0.5, 'translúcida');
  for (const r of chao.rects) assert.ok(Math.abs(r.x * 3 - Math.round(r.x * 3)) < 1e-6, 'alinhada em subpixels (1/3)');
});

test('pose: dash > pulo (subindo/caindo) > amortece > emote > andar (8 quadros) > parado (respira e pisca)', () => {
  assert.equal(S.poseOf({ dash: true, jz: 5, moving: true }).k, 'dash');
  assert.equal(S.poseOf({ jz: 5, rising: true }).k, 'jump');
  assert.equal(S.poseOf({ jz: 5, rising: false }).k, 'fall');
  assert.equal(S.poseOf({ emote: 3 }).k, 'dance');
  assert.equal(S.poseOf({ emote: 0 }).k, 'up');
  assert.equal(S.poseOf({ emote: 6 }).k, 'sad');
  assert.equal(S.poseOf({ emote: 99 }).k, 'idle', 'emote desconhecido não mexe o corpo');
  const walk = new Set([0, 0.1, 0.2, 0.3].map(t => S.poseOf({ moving: true, t }).f));
  assert.equal(walk.size, 4);
  const corrida = back => Array.from({ length: 8 }, (_, i) => S.poseOf({ moving: true, back, t: i / 20 + 0.01 }).f);
  assert.deepEqual(corrida(false), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(corrida(true), [0, 7, 6, 5, 4, 3, 2, 1], 'recuando, a corrida toca ao contrário');
  assert.equal(S.poseOf({ land: true, moving: true, emote: 3 }).k, 'land');
  assert.equal(S.poseOf({ land: true, jz: 5, rising: true }).k, 'jump', 'pulou de novo: não amortece');
  const parado = new Set(Array.from({ length: 480 }, (_, i) => { const q = S.poseOf({ t: i / 100 }); return q.k + q.f; }));
  assert.deepEqual([...parado].sort(), ['idle0', 'idle1', 'idle2', 'idle3', 'idle4', 'idle5', 'piscar0'], 'respira em 6 quadros e pisca');
  assert.equal(S.poseOf({ t: 0 }).k, 'idle', 'retrato parado (t = 0) fica de olho aberto');
  // o passo (poeira) muda junto com os quadros em que um pé toca o chão
  for (let t = 0, ant = null; t < 2; t += 1 / 160) { const n = S.passoDe(7, t); if (ant !== null) assert.ok(n === ant || n === ant + 1); ant = n; }
  assert.equal(S.passoDe(7, 10.4) - S.passoDe(7, 10), 2, 'dois passos por volta de 0,4 s');
  assert.equal(S.poseOf({ moving: true, look: -1 }).look, -1);
  assert.notEqual(S.poseOf({ t: 0 }).f, S.poseOf({ t: 0.7 }).f, 'respiração alterna');
  // emotes: todos têm animação, só com quadros que existem nas folhas, e partem do começo
  const existem = new Set(S.QUADROS.map(q => q.join('')));
  for (let i = 0; i < 12; i++) {
    const a = S.EMOTE_ANIM[i]; assert.ok(a, 'emote ' + i);
    for (const f of a.seq) assert.ok(existem.has(a.k + f), a.k + f);
    if (a.pulo) assert.equal(a.pulo.length, a.seq.length);
    assert.equal(S.poseOf({ emote: i, emoteT: 0, t: 7.77 }).f, a.seq[0]);
    assert.ok(new Set(Array.from({ length: 60 }, (_, q) => S.poseOf({ emote: i, emoteT: q / 25 }).f)).size >= 2, 'mexe');
  }
  for (const i of Object.keys(S.EMOTE_POSE)) assert.ok(+i >= 0 && +i < 12);
});

const POSES = ['idle', 'walk', 'jump', 'fall', 'dash', 'up', 'laugh', 'dance', 'sad'].flatMap(k => [0, 1, 2, 3].map(f => ({ k, f, look: f % 3 - 1 })));
const pixels = g => g.px.reduce((n, c) => n + (c ? 1 : 0), 0);
const rowFilled = (g, y) => { for (let x = 0; x < g.w; x++) if (g.px[y * g.w + x]) return true; return false; };

test('personagem: cada opção de cada uma das 10 camadas monta em todas as poses, chibi e pés no chão', () => {
  assert.equal(S.GW / S.SUB, 11); assert.equal(S.GH / S.SUB, 18);
  for (let axis = 0; axis < S.N.length; axis++) for (let v = 0; v < S.N[axis]; v++) {
    const sk = S.N.map(() => 0); sk[axis] = v;
    for (const pose of POSES) {
      const g = S.buildPlayer(sk, '#e74c3c', pose, axis === 9 ? '#3498db' : '');
      assert.equal(g.w, S.GW); assert.equal(g.h, S.GH);
      assert.ok(pixels(g) > 500, `eixo ${axis} = ${v} pose ${pose.k}`);
      for (const c of g.px) if (c) assert.ok(c.length === 3 && c.every(n => n >= 0 && n <= 255));
    }
  }
  // pés no chão parado; no pulo os pés sobem
  const base = S.N.map(() => 0);
  assert.ok(rowFilled(S.buildPlayer(base, '#e74c3c', { k: 'idle', f: 0, look: 0 }), S.GH - 1));
  assert.ok(!rowFilled(S.buildPlayer(base, '#e74c3c', { k: 'jump', f: 0, look: 0 }), S.GH - 1));
  // cabeça grande: a cabeça (linhas acima do pescoço) ocupa ~40% da altura
  const g = S.buildPlayer(base, '#e74c3c', { k: 'idle', f: 0, look: 0 });
  let first = 0; while (!rowFilled(g, first)) first++;
  assert.ok((27 - first) / (S.GH - first) > 0.38, 'proporção chibi');
});

test('personagem: faixa do time, cor da roupa e quadros diferentes mudam o desenho', () => {
  const sk = [2, 1, 1, 0, 0, 0, 0, 0, 1, 0], idle = { k: 'idle', f: 0, look: 0 };
  const key = g => g.px.map(c => c ? c.join(',') : '').join('|');
  const a = key(S.buildPlayer(sk, '#e74c3c', idle)), b = key(S.buildPlayer(sk, '#3498db', idle));
  assert.notEqual(a, b);
  assert.notEqual(a, key(S.buildPlayer(sk, '#e74c3c', idle, '#3498db')));
  const frames = new Set([0, 1, 2, 3, 4, 5, 6, 7].map(f => key(S.buildPlayer(sk, '#e74c3c', { k: 'walk', f, look: 0 }))));
  assert.equal(frames.size, 8, '8 quadros de corrida distintos');
  assert.notEqual(key(S.buildPlayer(sk, '#e74c3c', idle)), key(S.buildPlayer(sk, '#e74c3c', { k: 'piscar', f: 0, look: 0 })), 'piscada fecha os olhos');
  assert.notEqual(key(S.buildPlayer(sk, '#e74c3c', { k: 'idle', f: 0, look: -1 })), key(S.buildPlayer(sk, '#e74c3c', { k: 'idle', f: 0, look: 1 })), 'olhar acompanha a mira');
});

test('zumbis: 3 tipos x 4 variações x 11 quadros, olhos que brilham e brutamontes maior', () => {
  const key = g => g.px.map(c => c ? c.join(',') : '').join('|');
  for (let kind = 0; kind < 3; kind++) for (let v = 0; v < 4; v++) {
    const seen = new Set();
    for (let f = 0; f < 11; f++) {
      const g = S.buildZombie(kind, v, f);
      assert.equal(g.w, kind === 2 ? S.BW : S.GW);
      assert.equal(g.eyes.length, 2, 'dois olhos');
      for (const [x, y] of g.eyes) assert.ok(g.px[Math.floor(y) * g.w + Math.floor(x)], 'olho dentro do sprite');
      assert.ok(pixels(g) > (kind === 2 ? 1000 : 450));
      seen.add(key(g));
    }
    assert.equal(seen.size, 11, `animação do tipo ${kind}`);
  }
  assert.ok(S.BH > S.GH && S.BW > S.GW);
});

test('armas: o sombreado em 5 tons mantém o contorno da peça e os detalhes, e escurece de cima para baixo', () => {
  const g = HD.grid(8, 8);
  g.layer(); g.R(1, 1, 6, 6, '#c06040'); g.D(3, 3, '#ffffff');
  const v = HD.volume(g), soma = i => v.px[i].reduce((a, b) => a + b, 0);
  for (let i = 0; i < 64; i++) assert.equal(!!v.px[i], !!g.px[i]);
  assert.deepEqual(v.px[3 * 8 + 3], [255, 255, 255]);
  assert.ok(soma(1 * 8 + 4) > soma(4 * 8 + 4) && soma(4 * 8 + 4) > soma(6 * 8 + 4));
  assert.ok(v.det.every(Boolean), 'não recebe luz de novo');
});

test('fio claro: só nos mapas de chão escuro, e o jogo passa a força para o desenho', () => {
  const T = require('./public/temas'), G = require('./public/shared');
  const com = G.MAPS.filter(m => T.fio(m.theme) > 0).map(m => m.theme).sort();
  assert.deepEqual(com, ['cemetery', 'city', 'port']);
  for (const m of G.MAPS) assert.ok(T.fio(m.theme) >= 0 && T.fio(m.theme) <= 1);
  const b = require('./navegador-falso').abrir();
  const forca = b.eval(`(() => { return typeof Temas !== 'undefined' && Temas.fio('cemetery'); })()`);
  assert.ok(forca > 0, 'Temas visível para game.js no navegador');
  for (const arq of ['game.js', 'killcam.js', 'painel.js']) assert.ok(!/window\.Temas/.test(require('node:fs').readFileSync(__dirname + '/public/' + arq, 'utf8')), arq + ': Temas é const, não está em window');
});
