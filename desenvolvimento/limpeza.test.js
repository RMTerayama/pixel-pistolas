// Limpeza e fonte única (fase A): feed de abates, um único AudioContext por aba
// e a lista de cores compartilhada entre servidor e cliente (inclusive acima de 10 jogadores).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { abrir } = require('./navegador-falso');
const createMatch = require('./partida');
const G = require('./public/shared');

// Liga um navegador a uma partida: o que o cliente envia vai para o servidor e vice-versa.
function ligar(game, extras = 0) {
  const b = abrir();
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
      if (mexer) for (const o of others) {
        const bits = Math.floor(Math.random() * 8192) & ~G.B.SWAP;
        match.receive(o, { t: 'in', c: [[o.ack + 1, bits, Math.random() * 6.28]] });
      }
      match.tick(1 / 60, Date.now());
      b.frame(16);
      relay();
    }
  }
  return { b, match, me, others, step, last: () => JSON.parse(last) };
}

test('feed de abates envelhece na tela de resultado e é limpo ao começar partida nova', () => {
  const { b, match, step, last } = ligar({ mode: 'ffa', mods: ['umtiro'] }, 1);
  step(5, false);
  const cv = b.document.byId.get('game');
  const quadro = () => { cv.texts = []; b.frame(16); return cv.texts; };

  // um abate entra no feed e é desenhado no HUD
  b.receive({ ...last(), t: 'state', q: 0, ts: Date.now(), e: [
    { t: 'kill', killer: 'Ciclope', kid: 99, victim: 'Zumbi', vid: 98, kc: '#e74c3c', vc: '#3498db', x: 100, y: 100 },
  ] });
  let textos = quadro();
  assert.ok(textos.includes('Zumbi'), 'o abate apareceu no feed: ' + textos.join('|'));

  // acaba a partida: tela de resultado (HUD não desenha), mas o feed envelhece a cada quadro
  match.tick(G.MODES[0].time + 1, Date.now());
  step(2, false);
  assert.ok(last().res, 'estado de resultado chegou');
  step(Math.ceil(6.5 * 60), false);
  // força o HUD a desenhar um estado sem res para conferir o feed: já esvaziou durante o resultado
  const semRes = last(); delete semRes.res;
  b.receive({ ...semRes, t: 'state', q: 0, ts: Date.now(), e: [] });
  textos = quadro();
  assert.ok(!textos.includes('Zumbi'), 'o abate antigo não sobrou no feed durante o resultado');

  // um aviso exibido no resultado entra no feed...
  const st = last(); delete st.res;
  b.receive({ ...st, t: 'state', q: 0, ts: Date.now(), e: [{ t: 'msg', text: 'AVISO-TESTE' }] });
  textos = quadro();
  assert.ok(textos.includes('AVISO-TESTE'), 'aviso entrou no feed');
  // ...e o matchstart da partida nova limpa o feed inteiro
  match._startMatch(0);
  step(2, false);
  textos = quadro();
  assert.ok(!textos.includes('AVISO-TESTE'), 'matchstart limpou o feed');
  assert.deepEqual(b.errors, []);
});

test('um único AudioContext por aba: visuals e action usam o AudioJogo do audio.js', () => {
  const b = abrir();
  assert.equal(b.audioContexts, 0, 'carregar os scripts não cria AudioContext');
  // sem interação do usuário, os sons da camada visual não criam um contexto próprio
  b.eval('FX.onEvent({ t: "matchstart", map: "Mapa", mode: "Todos contra todos" }, 1, { p: [], match: [0, 300, 15, 0] })');
  assert.equal(b.audioContexts, 0, 'sem toque, tone() não cria AudioContext');

  b.fire('pointerdown');
  assert.equal(b.audioContexts, 1, 'o primeiro toque cria o AudioContext');
  // eventos que tocam som (fanfarra, jingle, ação posicional) reutilizam o mesmo contexto
  const info = { p: [{ id: 1, n: 'Eu', x: 20, y: 20 }], match: [0, 300, 15, 0] };
  b.eval('FX.onEvent({ t: "matchstart", map: "Mapa", mode: "Todos contra todos" }, 1, ' + JSON.stringify(info) + ')');
  b.eval('FX.onEvent({ t: "matchend", winner: "A", wc: "#fff", reason: "limit" }, 1, ' + JSON.stringify(info) + ')');
  b.eval('FX.onEvent({ t: "kill", killer: "Eu", victim: "Outro", king: true, x: 10, y: 10 }, 1, ' + JSON.stringify(info) + ')');
  b.eval('FX.onEvent({ t: "dash", id: 1, x: 10, y: 10, endX: 55, endY: 10 }, 1, ' + JSON.stringify(info) + ')');
  b.fire('pointerdown'); b.fire('keydown', { code: 'KeyA', key: 'a' });
  b.eval('AudioJogo.audioInit()');
  assert.equal(b.audioContexts, 1, 'eventos e toques repetidos usam o mesmo AudioContext');
  assert.deepEqual(b.errors, []);

  // fonte única: só audio.js cria AudioContext no cliente
  const dir = path.join(__dirname, 'public');
  const criadores = fs.readdirSync(dir).filter(f => f.endsWith('.js'))
    .filter(f => /new\s+AudioContext/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  assert.deepEqual(criadores, ['audio.js']);
});

test('cores: lista única em shared.js e 12 jogadores recebem 12 cores diferentes', () => {
  const shared = require('./public/shared');
  const skins = require('./public/skins');
  assert.equal(skins.COLORS, shared.COLORS, 'skins.js usa a mesma lista de shared.js');
  assert.equal(skins.COLOR_NAMES, shared.COLOR_NAMES, 'nomes das cores também vêm de shared.js');
  assert.equal(shared.COLORS.length, 10);
  assert.equal(shared.COLOR_NAMES.length, 10);

  const match = createMatch(() => {}, { mode: 'ffa' });
  const cores = [];
  for (let i = 1; i <= 12; i++) cores.push(match.join({ name: 'Jogador' + i }, { id: i }).color);
  assert.equal(new Set(cores).size, 12, 'cores repetidas: ' + cores.join(', '));
  assert.deepEqual(cores.slice(0, 10), [...shared.COLORS], 'os 10 primeiros usam a lista fixa');
  for (const c of cores) assert.match(c, /^#[0-9a-f]{6}$/i);
});
