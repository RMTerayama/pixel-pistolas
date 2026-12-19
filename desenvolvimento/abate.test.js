// Abates identificados por id (fase B): o evento kill leva kid/vid além dos nomes.
// Um jogador chamado "Zumbi" na horda não se confunde com os monstros "Zumbi".
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./navegador-falso');
const createMatch = require('./partida');
const G = require('./public/shared');

// Liga um navegador a uma partida: o que o cliente envia vai para o servidor e vice-versa.
function ligar(game, extras = 0, nome = 'Teste') {
  const b = abrir({ autojoin: nome });
  const sock = { id: 0 };
  let last = null;
  const match = createMatch((s, str) => { if (s === sock) { last = str; b.receive(str); } }, game);
  b.frame();                                   // dispara o setTimeout do auto-join
  b.open();
  const join = JSON.parse(b.socket.sent[0]);
  const me = match.join(join, sock);
  b.receive({ t: 'welcome', id: me.id, name: me.name, build: 'teste', map: match.info().mapIndex, room: { id: 1, name: 'Sala', game } });
  const others = [];
  for (let i = 0; i < extras; i++) others.push(match.join({ name: 'Outro' + i }, { id: 100 + i }));
  let read = 1;
  function relay() {
    for (; read < b.socket.sent.length; read++) match.receive(me, JSON.parse(b.socket.sent[read]));
  }
  function step(n = 1, mexer = true) {
    for (let i = 0; i < n; i++) {
      if (mexer) for (const o of others) match.receive(o, { t: 'in', c: [[o.ack + 1, 0, 0]] });
      match.tick(1 / 60, Date.now());
      b.frame(16);
      relay();
    }
  }
  return { b, match, me, others, step, last: () => JSON.parse(last) };
}

test('evento kill leva kid/vid: jogador contra jogador e monstro contra jogador', () => {
  // jogador contra jogador (ids positivos)
  const seen = [], kills = [];
  const m = createMatch((_, msg) => { const st = JSON.parse(msg); seen.push(st); kills.push(...st.e.filter(e => e.t === 'kill')); }, { mode: 'ffa', mods: ['umtiro'] });
  const zumbi = m.join({ name: 'Zumbi' }, { id: 1 });
  const ana = m.join({ name: 'Ana' }, { id: 2 });
  Object.assign(ana, { x: 100, y: 40, jump: 0, spawnProt: 0, idle: false });
  Object.assign(zumbi, { x: 88, y: 40, jump: 0, spawnProt: 0, idle: false, knife: 0, budget: 1 });
  m.receive(zumbi, { t: 'in', c: [[zumbi.ack + 1, G.B.KNIFE, 0]] });
  m.tick(1 / 60, Date.now());
  const k = kills.at(-1);
  assert.equal(k.t, 'kill');
  assert.equal(k.killer, 'Zumbi');
  assert.equal(k.kid, zumbi.id);
  assert.equal(k.victim, 'Ana');
  assert.equal(k.vid, ana.id);

  // monstro chamado "Zumbi" abate o jogador chamado "Zumbi": ids separam os dois
  const hkills = [];
  const h = createMatch((_, msg) => { hkills.push(...JSON.parse(msg).e.filter(e => e.t === 'kill')); }, { mode: 'zombie', map: 6 });
  const p = h.join({ name: 'Zumbi' }, {});
  Object.assign(p, { x: 40, y: 24 });
  for (let i = 0; i < 6000 && !hkills.length; i++) h.tick(1 / 60, i, i % 10 === 0);
  assert(hkills.length, 'a horda abateu o jogador');
  const byMonster = hkills.find(e => e.vid === p.id);
  assert.ok(byMonster, 'abate de monstro com vid do jogador');
  assert.equal(byMonster.killer, 'Zumbi', 'nome do monstro é preservado');
  assert.equal(byMonster.victim, 'Zumbi', 'nome do jogador é preservado');
  assert.ok(byMonster.kid < 0, 'monstro tem id negativo');
  assert.ok(byMonster.vid > 0, 'jogador tem id positivo');
  assert.notEqual(byMonster.kid, byMonster.vid, 'matador e vítima não são a mesma pessoa');
});

test('cliente: monstro "Zumbi" abatendo o jogador "Zumbi" não vira abate próprio', () => {
  const { b, me, step, last } = ligar({ mode: 'zombie', map: 6 }, 0, 'Zumbi');
  step(3, false);
  const cv = b.document.byId.get('game');
  b.eval('Painel.prefs.killcam = false');
  // estado em que eu morri (o jogador Zumbi) e o monstro Zumbi (id negativo) foi o matador
  const st = last(); st.t = 'state'; st.q = 0; st.ts = Date.now();
  const eu = st.p.find(p => p.id === me.id);
  if (eu) eu.al = false;
  st.e = [{ t: 'kill', killer: 'Zumbi', kid: -1, victim: 'Zumbi', vid: me.id, kc: '#aaca62', vc: '#fff', x: me.x, y: me.y }];
  cv.texts = [];
  b.receive(st);
  b.frame(16);
  assert.ok(cv.texts.includes('abatido por Zumbi'), 'mostra quem abateu: ' + cv.texts.join('|'));
  assert.equal(b.eval('Killcam.active'), false, 'killcam desligada nas preferências');
  assert.deepEqual(b.errors, []);
});

test('cliente: killcam usa kid/vid e não confunde monstro chamado "Zumbi" com o jogador "Zumbi"', () => {
  const { b, me, step, last } = ligar({ mode: 'zombie', map: 6 }, 0, 'Zumbi');
  step(3, false);
  const cv = b.document.byId.get('game');
  const injetar = e => {
    const st = last(); st.t = 'state'; st.q = 0; st.ts = Date.now(); st.e = [e];
    return st;
  };
  // um monstro chamado "Zumbi" morre com o mesmo nome do jogador: não abre a killcam do jogador
  let st = injetar({ t: 'kill', killer: 'Outro', kid: 99, victim: 'Zumbi', vid: -7, kc: '#fff', vc: '#aaca62', x: me.x, y: me.y });
  b.receive(st); b.frame(16);
  assert.equal(b.eval('Killcam.active'), false, 'vítima monstro não é o jogador');

  // o monstro "Zumbi" abate o jogador "Zumbi": a killcam abre e mostra o monstro, não "VOCÊ SE ABATEU"
  st = injetar({ t: 'kill', killer: 'Zumbi', kid: -7, victim: 'Zumbi', vid: me.id, kc: '#aaca62', vc: '#fff', x: me.x, y: me.y });
  const eu = st.p.find(p => p.id === me.id);
  if (eu) eu.al = false;
  cv.texts = [];
  b.receive(st); b.frame(16);
  assert.equal(b.eval('Killcam.active'), true, 'killcam abriu para a vítima certa');
  assert.ok(cv.texts.includes('ABATIDO POR'), 'cartão diz ABATIDO POR: ' + cv.texts.join('|'));
  assert.ok(cv.texts.includes('Zumbi'), 'mostra o nome do monstro');
  assert.ok(!cv.texts.includes('VOCÊ SE ABATEU'), 'não confunde com abate próprio');
  b.eval('Killcam.stop()');

  // granada do céu (kid 0) continua com a arma certa e o nome O CÉU
  st = injetar({ t: 'kill', killer: 'O CÉU', kid: 0, victim: 'Zumbi', vid: me.id, kc: '#fff', vc: '#fff', x: me.x, y: me.y, blast: true });
  const eu2 = st.p.find(p => p.id === me.id);
  if (eu2) eu2.al = false;
  cv.texts = [];
  b.receive(st); b.frame(16);
  assert.equal(b.eval('Killcam.active'), true);
  assert.ok(cv.texts.includes('CHUVA DE GRANADAS'), 'arma da granada do céu: ' + cv.texts.join('|'));
  assert.ok(cv.texts.includes('O CÉU'));
  b.eval('Killcam.stop()');
  assert.deepEqual(b.errors, []);
});

test('cliente: jogador "Zumbi" abatendo monstros "Zumbi" conta sequência pelo id', () => {
  const { b, me, step, last } = ligar({ mode: 'zombie', map: 6 }, 0, 'Zumbi');
  step(3, false);
  const cv = b.document.byId.get('game');
  for (let i = 0; i < 3; i++) {
    const st = last(); st.t = 'state'; st.q = 0; st.ts = Date.now();
    st.e = [{ t: 'kill', killer: 'Zumbi', kid: me.id, victim: 'Zumbi', vid: -(10 + i), kc: '#f00', vc: '#0f0', x: me.x, y: me.y }];
    b.receive(st);
    cv.texts = [];
    b.frame(16);
    if (i < 2) for (let k = 0; k < 240; k++) b.frame(16);   // espaça > 3,5 s para não virar multi-kill
  }
  assert.ok(cv.texts.some(t => t.includes('EM CHAMAS!')), 'sequência de 3 pelo id do jogador: ' + cv.texts.join('|'));
  assert.deepEqual(b.errors, []);
});
