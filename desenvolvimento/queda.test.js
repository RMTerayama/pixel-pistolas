// Morte, tranco e careta (queda.js), pedaços dos zumbis, clarão do tiro e recarga (arsenal.js): só visual.
const test = require('node:test');
const assert = require('node:assert/strict');
const SK = require('./public/skins');
const Z = require('./public/zumbis');
const Q = require('./public/queda');
const G = require('./public/shared');
const { abrir } = require('./navegador-falso');
const createMatch = require('./partida');

test('morte: o corpo sai do lugar, passa pelo ar e termina deitado e parado', () => {
  for (const explodiu of [false, true]) {
    const ini = Q.corpo(0, explodiu), fim = Q.corpo(5, explodiu);
    assert.ok(ini.d === 0 && ini.z === 0 && ini.giro === 0);
    assert.deepEqual([fim.d, fim.z, fim.giro, fim.k, fim.f], [1, 0, 90, 'caido', 1]);
    let alto = 0, antes = 0;
    for (let t = 0; t < 1.5; t += 0.01) {
      const q = Q.corpo(t, explodiu);
      assert.ok(q.d >= antes - 1e-9 && q.d <= 1 && q.z >= 0, 'anda sempre para a frente e nunca afunda');
      assert.ok(SK.QUADROS.some(([k, f]) => k === q.k && f === q.f));
      antes = q.d; alto = Math.max(alto, q.z);
    }
    assert.ok(alto > (explodiu ? 18 : 6), 'explosão joga mais alto');
  }
  const h = Q.chapeu(9);
  assert.ok(h.d === 1 && h.z === 0 && h.giro === 0, 'o chapéu para em pé');
});

test('morte: poses próprias em poseOf e careta abaixo do dash', () => {
  assert.deepEqual(SK.poseOf({ morto: 'caido', f: 1, moving: true }), { k: 'caido', f: 1, look: 0 });
  assert.equal(SK.poseOf({ dor: true, moving: true }).k, 'dor');
  assert.equal(SK.poseOf({ dor: true, dash: true }).k, 'dash');
  const sk = [0, 1, 0, 0, 0, 0, 0, 3, 0, 0], n = g => g.px.filter(Boolean).length;
  const idle = { k: 'idle', f: 0, look: 0 }, todo = n(SK.buildPlayer(sk, '#e74c3c', idle, '')), chapeu = n(SK.buildPlayer(sk, '#e74c3c', idle, '', ['chapeu']));
  assert.ok(chapeu > 20 && chapeu < todo / 2, 'o chapéu sai sozinho');
});

test('zumbi desmontado: os três pedaços juntos cobrem o zumbi inteiro', () => {
  for (let kind = 0; kind < 3; kind++) for (let v = 0; v < 4; v++) {
    const inteiro = Z.desenha(kind, v, 0), ps = ['cabeca', 'tronco', 'pernas'].map(p => Z.desenha(kind, v, 0, p));
    ps.forEach(p => assert.ok(p.px.filter(Boolean).length > 60));
    inteiro.px.forEach((c, i) => assert.equal(!!c, ps.some(p => p.px[i]), `tipo ${kind} variação ${v} pixel ${i}`));
    assert.ok(ps[0].eyes && !ps[1].eyes && !ps[2].eyes);
  }
  assert.equal(Q.desmonte(0).alfa, 1); assert.equal(Q.desmonte(Q.FIM).alfa, 0);
});

test('clarão e recarga: toda arma tem coice; as sem fogo não têm clarão; a recarga começa e termina no lugar', () => {
  const b = abrir(), A = b.eval('Arsenal');
  assert.equal(A.RECUO.length, G.GUNS.length); assert.equal(A.CLARAO.length, G.GUNS.length);
  for (let g = 0; g < G.GUNS.length; g++) for (let q = 0; q < 3; q++) {
    const f = A.fogo(g, q);
    if ([7, 10, 11, 13].includes(g)) { assert.equal(f, null); continue; }
    const cheio = f.px.filter(Boolean).length;
    assert.ok(cheio > 15 && cheio < f.px.length * 0.75, `arma ${g} quadro ${q}: ${cheio} de ${f.px.length}`);
    assert.ok(!f.px[0] && !f.px[f.px.length - 1], 'os cantos ficam vazios');
  }
  for (const u of [0, 1]) { const r = A.recarga(u); assert.ok(Math.abs(r.giro) + Math.abs(r.dx) + Math.abs(r.dy) < 1e-9 && !r.pente); }
});

test('morte no jogo: o corpo fica até renascer e nada sobra depois nem na partida nova', () => {
  const b = abrir(), sock = { id: 0 }, estado = () => b.eval('Queda').estado();
  let last = null;
  const match = createMatch((s, str) => { if (s === sock) { last = str; b.receive(str); } }, { mode: 'ffa' });
  b.frame(); b.open();
  const me = match.join(JSON.parse(b.socket.sent[0]), sock);
  b.receive({ t: 'welcome', id: me.id, name: me.name, build: 'teste', map: match.info().mapIndex, room: { id: 1, name: 'Sala', game: { mode: 'ffa' } } });
  const o = match.join({ name: 'Outro' }, { id: 100 });
  match.tick(1 / 60, Date.now()); b.frame(16);
  const base = JSON.parse(last); let ts = Date.now();
  const manda = (al, e = []) => { ts += 50; b.receive({ ...base, q: 0, ts, e, p: base.p.map(p => p.id === o.id ? { ...p, al, hp: al ? p.hp : 0 } : p) }); for (let i = 0; i < 6; i++) b.frame(16); };
  manda(1);
  manda(0, [{ t: 'hit', id: o.id, owner: me.id, amount: 99, x: 100, y: 100, angle: 0 }, { t: 'kill', killer: 'A', kid: me.id, victim: 'B', vid: o.id, kc: '#f00', vc: '#0f0', x: 100, y: 100 }]);
  for (let i = 0; i < 40; i++) manda(0);
  assert.equal(estado().mortos, 1, 'continua caído enquanto não renasce');
  for (let i = 0; i < 10; i++) manda(1);
  assert.equal(estado().mortos, 0, 'renasceu: o corpo some');
  for (let i = 0; i < 60; i++) b.receive({ ...base, q: 0, ts: ++ts, e: [{ t: 'kill', killer: 'A', kid: me.id, victim: 'Zumbi', vid: -1 - i, kc: '#f00', vc: '#0f0', x: 100, y: 100 }] });
  assert.ok(estado().zumbis > 0 && estado().zumbis <= 24, 'há um teto de zumbis desmontados');
  manda(1, [{ t: 'matchstart', map: 'Mapa' }]);
  assert.deepEqual({ ...estado() }, { golpes: 0, mortos: 0, zumbis: 0 });
  assert.deepEqual(b.errors, []);
});
