// Cliente (public/*.js) rodando num navegador falso, ligado a partidas reais do servidor.
// Pega erros de JavaScript do lado do navegador: campo novo no estado, evento novo, tecla nova...
const test = require('node:test');
const assert = require('node:assert/strict');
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
  // passo: servidor a 60 Hz, um quadro de desenho, comandos do cliente de volta ao servidor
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

const semErros = b => assert.deepEqual(b.errors, [], 'erros do navegador:\n' + b.errors.join('\n'));

// teclas e mouse que um jogador usa: anda, mira, atira, faca, granada, pulo, dash, pega, troca, emote, mudo
function apertar(b, i) {
  const seq = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyR', 'KeyG', 'KeyF', 'ShiftLeft', 'KeyE', 'KeyQ', 'Tab', 'KeyN'];
  const k = seq[i % seq.length];
  b.key(k, 'keydown');
  if (i % 3 === 0) b.key(k, 'keyup');
  if (i % 5 === 0) { b.mouse('pointermove', { clientX: 300 + i % 600, clientY: 200 + i % 300 }); b.mouse('mousedown'); }
  if (i % 7 === 0) b.mouse('mouseup');
  if (i % 11 === 0) { b.key('KeyT', 'keydown'); b.mouse('pointermove', { clientX: 700, clientY: 300 }); b.key('KeyT', 'keyup'); }
}

for (const [nome, game, extras] of [
  ['treino com a Faísca', { mode: 'ffa' }, 0],
  ['todos contra todos', { mode: 'ffa', mods: ['umtiro'] }, 3],
  ['times', { mode: 'times', map: 3 }, 3],
  ['domínio', { mode: 'dominio', map: 5 }, 2],
  ['corrida', { mode: 'corrida' }, 2],
  ['eliminação', { mode: 'eliminacao', map: 2 }, 3],
  ['bandeira', { mode: 'bandeira', map: 4 }, 3],
  ['horda zumbi', { mode: 'zombie', map: 1 }, 1],
  ['arma inicial: lança-chamas', { mode: 'ffa', gun: 11 }, 2],
  ['chapéu e caos juntos', { mode: 'ffa', mods: ['chapeu', 'caos'] }, 2],
  ['chapéu nos times', { mode: 'times', mods: ['chapeu'] }, 3],
  ['arma inicial: bexiga', { mode: 'ffa', gun: G.GUNS.findIndex(g => g.splash) }, 2],
]) {
  test(`cliente sem erros: ${nome}`, () => {
    const { b, step } = ligar(game, extras);
    for (let i = 0; i < 40; i++) { apertar(b, i); step(15); }
    semErros(b);
  });
}

test('cliente sem erros: fim de partida, resultados e voto de mapa', () => {
  const { b, match, me, step } = ligar({ mode: 'ffa', mods: ['umtiro'] }, 2);
  step(30);
  Object.assign(me, { idle: false, shots: 0, stabs: 0, throws: 0 });   // PACIFISTA: aviso por cima do resultado
  match.tick(G.MODES[0].time + 1, Date.now());   // acaba o relógio
  assert.ok(me.conq.has('pacifista'));
  step(60, false);
  b.mouse('mousedown', { clientX: 640, clientY: 500 });
  b.mouse('mouseup', { clientX: 640, clientY: 500 });
  for (let k = 1; k <= 3; k++) b.key('Digit' + k);
  step(60, false);
  semErros(b);
});

// Todos os tipos de evento (inclusive combinações raras) num estado real.
test('cliente sem erros: todos os eventos do protocolo', () => {
  const { b, me, others, step, last } = ligar({ mode: 'ffa' }, 1);
  step(5);
  const base = last();
  const id = me.id, o = others[0].id, x = 200, y = 200;
  const ev = [];
  for (let gun = 0; gun < G.GUNS.length; gun++) ev.push({ t: 'shot', id, x, y, gun }, { t: 'shot', id: o, x, y, gun });
  ev.push({ t: 'spark', x, y }, { t: 'spark', x, y, slap: 1 });
  ev.push({ t: 'splash', x, y, owner: o, ids: [id, o] }, { t: 'splash', x, y, owner: id });
  for (const w of [undefined, 0, 10, 11, 12]) for (const extra of [{}, { knife: 1 }, { blast: 1 }, { sh: 20 }, { bl: 1 }, { bl: 2 }, { bl: 3 }])
    ev.push({ t: 'hit', id, owner: o, amount: 20, x, y, angle: 1, w, ...extra }, { t: 'hit', id: o, owner: id, amount: 20, x, y, angle: 1, w, ...extra });
  const quem = [{ n: me.name, id }, { n: others[0].name, id: o }, { n: '?', id: 0 }, { n: 'O CÉU', id: 0 }];
  for (const k of quem) for (const v of quem) for (const extra of [{}, { knife: 1 }, { blast: 1 }, { w: 10 }, { w: 11 }, { w: 12 }, { bl: 1 }, { bl: 2 }, { bl: 3 },
    { revenge: 1 }, { revenge: 2 }, { king: true }, { lost: 5 }, { slept: true }])
    ev.push({ t: 'kill', killer: k.n, kid: k.id, kc: '#f00', victim: v.n, vid: v.id, vc: '#0f0', x, y, ...extra });
  for (const w of [undefined, 1, 2, 3]) ev.push({ t: 'slash', id, x, y, a: 0.5, hit: 1, w }, { t: 'slash', id: o, x, y, a: 2, hit: 0, w });
  for (const bl of [1, 2, 3]) ev.push({ t: 'broke', id, x, y, bl });
  ev.push({ t: 'blast', x, y }, { t: 'throw', id, x, y }, { t: 'jump', id }, { t: 'dash', id, x, y, endX: x + 50, endY: y });
  for (let gun = -3; gun < G.GUNS.length; gun++) ev.push({ t: 'incoming', gun }, { t: 'land', x, y, gun }, { t: 'equip', id, x, y, gun });
  for (const boost of [0, 1, 2, 3]) ev.push({ t: 'pickup', id, x, y, boost, amount: 30 });
  ev.push({ t: 'shield', id, x, y });
  for (let i = 0; i < G.EMOTES.length; i++) ev.push({ t: 'emote', id, i }, { t: 'emote', id: o, i }, { t: 'chorus', i, ids: [id, o] });
  ev.push({ t: 'say', id: o, text: 'OI!' }, { t: 'msg', text: 'mensagem' });
  ev.push({ t: 'matchstart', map: 'Mapa', mode: 'Times' }, { t: 'matchstart', map: 'Mapa' });
  for (let su = 0; su <= G.SURPRESAS.length; su++) ev.push({ t: 'matchstart', map: 'Mapa', su });
  for (const act of ['drop', 'capture', 'return', 'take']) ev.push({ t: 'flag', act, team: 1, by: 0, name: me.name, x, y });
  for (const act of ['go', 'end', 'prep']) ev.push({ t: 'round', act, n: 2, team: 1, timeUp: act === 'end' });
  ev.push({ t: 'matchend', winner: me.name, wc: '#fff', reason: 'limit' });
  for (let i = 0; i < G.CAOS.length; i++) for (const act of ['warn', 'go', 'end']) ev.push({ t: 'caos', act, i });
  ev.push({ t: 'caos', act: 'go', i: 99 });
  for (const act of ['spawn', 'take', 'steal', 'drop', 'point']) ev.push({ t: 'hat', act, id, from: o, x, y }, { t: 'hat', act, id: o, from: id, x, y }, { t: 'hat', act, id: 999 });
  for (const c of G.CONQUISTAS) ev.push({ t: 'conquista', id, k: c.id }, { t: 'conquista', id: o, k: c.id });
  ev.push({ t: 'conquista', id, k: 'nao-existe' });
  ev.push({ t: 'evento-que-ainda-nao-existe', id });
  // em lotes, como chegariam de verdade
  for (let i = 0; i < ev.length; i += 25) {
    b.receive({ ...base, t: 'state', q: 0, ts: Date.now(), e: ev.slice(i, i + 25) });
    b.frame(16);
  }
  for (let i = 0; i < 200; i++) b.frame(16);     // deixa as animações terminarem
  semErros(b);
});

test('cliente sem erros: cada evento do caos (aviso, valendo, fim) com o clima aplicado', () => {
  const { b, match, step } = ligar({ mode: 'ffa', mods: ['caos'] }, 2);
  step(10);
  G.CAOS.forEach((ev, i) => {
    match._caos.start(i);
    step(Math.round(60 * (G.CAOS_WARN + 1.5)));
    // o cliente aplicou o mesmo clima que o servidor (predição igual)
    assert.deepEqual({ ...b.eval('GAME.clima') }, { ...G.CLIMA, ...(ev.clima || {}) }, ev.id);
    for (let k = 0; k < 20; k++) { apertar(b, k); step(3); }
    step(Math.round(60 * G.CAOS_TIME));
  });
  assert.deepEqual({ ...b.eval('GAME.clima') }, G.CLIMA);
  semErros(b);
});

test('cliente sem erros: chapéu no chão, na minha cabeça e na de outro', () => {
  const { b, match, me, others, step } = ligar({ mode: 'ffa', mods: ['chapeu'] }, 1);
  step(60 * (G.HAT.first + 1));
  const h = match._chapeu.hat;
  assert.ok(h, 'chapéu apareceu');
  for (const p of [me, others[0]]) {
    Object.assign(p, { x: h.x, y: h.y, idle: false, spawnProt: 0 });
    step(1, false);
    step(120);
    match._chapeu.onKill(p, null);              // derruba para o próximo pegar
    step(30, false);
  }
  b.eval('Painel.prefs.radar = true');
  step(60);
  semErros(b);
});

test('câmera de abate: abre com replay quando você morre e fecha ao renascer', () => {
  const { b, me, others: [o], step, match } = ligar({ mode: 'ffa', mods: ['umtiro'] }, 1);
  step(60, false);
  // o outro encosta e dá uma facada
  for (const p of [me, o]) Object.assign(p, { spawnProt: 0, idle: false, jump: 0 });
  Object.assign(me, { x: 100, y: 40 }); Object.assign(o, { x: 88, y: 40, knife: 0, budget: 1 });
  match.receive(o, { t: 'in', c: [[o.ack + 1, G.B.KNIFE, 0]] });
  step(1, false);
  assert.equal(me.alive, false);
  assert.equal(b.eval('Killcam.active'), true, 'abriu');
  step(150, false);                          // replay inteiro + cartão
  semErros(b);
  step(60 * G.RESPAWN_TIME, false);
  assert.ok(me.alive);
  step(2, false);
  assert.equal(b.eval('Killcam.active'), false, 'fechou ao renascer');
  // desligada nas preferências: não abre
  b.eval('Painel.prefs.killcam = false');
  for (const p of [me, o]) Object.assign(p, { spawnProt: 0, idle: false, jump: 0 });
  Object.assign(me, { x: 100, y: 40 }); Object.assign(o, { x: 88, y: 40, knife: 0, budget: 1 });
  match.receive(o, { t: 'in', c: [[o.ack + 1, G.B.KNIFE, 0]] });
  step(2, false);
  assert.equal(me.alive, false);
  assert.equal(b.eval('Killcam.active'), false);
  semErros(b);
});

test('tutorial da Faísca: passo a passo com as teclas, acalma o bot e não volta depois de feito', () => {
  const { b, me, match, step, last } = ligar({ mode: 'ffa' }, 0);
  step(5, false);
  const T = () => JSON.parse(b.eval('JSON.stringify({ active: Tutorial.active, step: Tutorial.step })'));   // objeto de outro contexto vm
  const sent = () => b.socket.sent.map(s => JSON.parse(s)).filter(m => m.t === 'tutorial');
  assert.deepEqual(T(), { active: true, step: 0 });
  assert.deepEqual(sent().at(-1), { t: 'tutorial', on: true });
  const bot = last().p.find(p => p.n.startsWith('[BOT]'));
  assert.ok(bot);
  // 1. andar
  for (const k of ['KeyD', 'KeyS', 'KeyA', 'KeyW']) { b.key(k); step(40, false); b.key(k, 'keyup'); }   // alguma direção tem parede perto
  assert.equal(T().step, 1, 'andou');
  // 2. atirar (botão direito), 3. faca, 4. granada, 5. pulo
  b.mouse('mousedown', { button: 2 }); step(3, false); b.mouse('mouseup', { button: 2 }); step(30, false);
  assert.equal(T().step, 2, 'atirou');
  b.key('KeyF'); step(3, false); b.key('KeyF', 'keyup'); step(10, false);
  assert.equal(T().step, 3, 'faca');
  b.key('KeyG'); step(3, false); b.key('KeyG', 'keyup'); step(10, false);
  assert.equal(T().step, 4, 'granada');
  b.key('Space'); step(3, false); b.key('Space', 'keyup'); step(10, false);
  assert.equal(T().step, 5, 'pulo');
  // 6. arrancada: Shift andando (espera a recarga do pulo não importar)
  for (const k of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) {               // a arrancada precisa de espaço livre
    if (T().step !== 5) break;
    b.key(k); step(5, false); b.key('ShiftLeft'); step(5, false); b.key('ShiftLeft', 'keyup'); b.key(k, 'keyup'); step(70, false);
  }
  assert.equal(T().step, 6, 'dash');
  // 7. caixa: o evento chega do servidor
  b.receive({ ...last(), q: 0, e: [{ t: 'equip', id: me.id, x: me.x, y: me.y, gun: 3 }] });
  assert.equal(T().step, 7, 'pegou a caixa');
  // 8. emote pela tecla 1
  b.key('Digit1'); step(10, false);
  assert.equal(T().active, false, 'terminou');
  assert.equal(b.window.localStorage.getItem('pp_tutorial'), 'feito');
  assert.deepEqual(sent().at(-1), { t: 'tutorial', on: false });
  for (let i = 0; i < 300; i++) b.frame(16);   // mensagem final some
  semErros(b);
  // mesmo navegador, sala nova de treino: não abre de novo
  b.receive({ ...last(), q: 0, e: [] });
  assert.equal(T().active, false);
  assert.ok(match);
});

test('tutorial: Enter pula; com ele aberto a Faísca não ataca', () => {
  const { b, me, match, step, last } = ligar({ mode: 'ffa' }, 0);
  step(5, false);
  assert.equal(b.eval('Tutorial.active'), true);
  // colado na Faísca, sem proteção: o spawn é aleatório, então o humano vai até ela a cada quadro
  const colar = () => {
    const bot = last().p.find(q => q.id !== me.id);
    Object.assign(me, { spawnProt: 0, idle: false, x: bot.x + 6, y: bot.y });
  };
  for (let i = 0; i < 360; i++) { colar(); step(1, false); }
  assert.equal(me.hp, 100, 'Faísca calma');
  b.key('Enter');
  step(2, false);
  assert.equal(b.eval('Tutorial.active'), false);
  assert.equal(b.window.localStorage.getItem('pp_tutorial'), 'pulado');
  // sem o tutorial ela volta a atacar
  let hurt = false;
  for (let i = 0; i < 60 * 10 && !hurt; i++) {
    if (me.alive) colar();
    step(1, false);
    hurt = me.hp < 100 || !me.alive;
  }
  assert.ok(hurt, 'Faísca voltou a atacar');
  assert.ok(match);
  semErros(b);
});

test('tecla N liga e desliga o som e grava a preferência', () => {
  const { b, step } = ligar({ mode: 'ffa' }, 0);
  step(2);
  const P = b.eval('Painel');
  assert.equal(P.prefs.mute, false);
  b.key('KeyN'); b.key('KeyN', 'keyup');
  assert.equal(P.prefs.mute, true);
  assert.equal(b.window.localStorage.getItem('pp_mute'), 'true');
  step(2);
  b.key('KeyN');
  assert.equal(P.prefs.mute, false);
  // "Sons de zoeira": a caixa do menu desliga vaia, trombone, coro e falas
  assert.equal(b.eval('FX.zoeiraOn()'), true);
  const box = b.document.getElementById('zoeira');
  box.checked = false; box.oninput();
  assert.equal(b.eval('FX.zoeiraOn()'), false);
  assert.equal(b.window.localStorage.getItem('pp_zoeira'), 'false');
  semErros(b);
});

test('perfil na tela inicial: estatísticas do nome e Hall da Vergonha', async () => {
  const pedidos = [];
  const resposta = {
    eu: { n: 'Ana', partidas: 4, vitorias: 1, abates: 10, mortes: 8, tiros: 100, acertos: 25, melhorSequencia: 3, lanterna: 1,
      armas: { PISTOLA: 6, FACA: 3, CHINELO: 1, BESTA: 0 }, premios: { 'PENEIRA DE CHUMBO': 2 },
      horda: { partidas: 1, vitorias: 0, zumbis: 40, mortes: 3, melhorOnda: 6 } },
    vergonha: [{ t: 'PENEIRA ETERNA', top: [{ n: '<b>Ana</b>', d: '8 mortes' }] }],
  };
  const b = abrir({ fetch: url => { pedidos.push(url); return Promise.resolve({ ok: true, json: () => Promise.resolve(resposta) }); } });
  const tick = () => new Promise(r => setImmediate(r));
  b.frame(); await tick(); await tick();
  await b.eval("Perfil.load('Ana')"); await tick();
  assert.ok(pedidos.some(u => u === '/estatisticas?nome=Ana'), pedidos.join());
  const html = b.document.getElementById('perfil').innerHTML;
  for (const s of ['SEU PERFIL', 'PARTIDAS</i>4', 'K/D</i>1.25', 'PONTARIA</i>25%', 'PISTOLA <b>6</b>', 'PENEIRA DE CHUMBO <b>×2</b>', 'melhor onda <b>6</b>', 'HALL DA VERGONHA'])
    assert.ok(html.includes(s), `faltou "${s}" em ${html}`);
  b.eval('Perfil.hall()');
  assert.equal(b.document.getElementById('vergonha').open, true);
  const hall = b.document.getElementById('hallList').innerHTML;
  assert.ok(hall.includes('PENEIRA ETERNA') && hall.includes('&lt;b&gt;Ana&lt;/b&gt;'), 'nome escapado: ' + hall);
  // nome sem partidas e servidor fora do ar não quebram
  resposta.eu = null;
  await b.eval("Perfil.load('Zé')"); await tick();
  assert.ok(b.document.getElementById('perfil').innerHTML.includes('Nenhuma partida de <b>Zé</b>'));
  semErros(b);
});

// A tela inicial lista todas as armas e lâminas da caixa, com a cor do jogo, e conta mapas, modos e armas certo.
test('tela inicial de acordo com o jogo: contagem, armas e lâminas da caixa, teclas', () => {
  const html = require('fs').readFileSync(require('path').join(__dirname, 'public', 'index.html'), 'utf8');
  const login = html.slice(html.indexOf('<div id="login">'), html.indexOf('<dialog id="rooms"'));
  const sub = /<div class="sub">([^<]+)<\/div>/.exec(login)[1];
  assert.ok(sub.includes(`${G.MAPS.length} mapas`), sub);
  assert.ok(sub.includes(`${G.MODES.length} modos`), sub);
  assert.ok(sub.includes(`${G.GUNS.length} armas e ${G.BLADES.length - 1} lâminas`), sub);
  const arsenal = login.slice(login.indexOf('class="arsenal"'), login.indexOf('</div>', login.indexOf('class="arsenal"')));
  for (const w of [...G.GUNS.slice(1), ...G.BLADES.slice(1)])
    assert.ok(arsenal.includes(`<strong style="color:${w.color}">${w.name}</strong>`), `falta ${w.name} (${w.color}) nos suprimentos`);
  for (const k of ['W A S D', 'ESPAÇO', 'SHIFT', 'G', 'F', 'R', 'TAB', 'ESC', 'M', 'N', 'T', 'E', 'Q'])
    assert.ok(login.includes(`<b>${k}</b>`), `tecla ${k} fora dos controles`);
});

test('revisão: tutorial avisa a Faísca de novo depois de voltar ao lobby; aba substituída troca de token', () => {
  const { b, me, match, step } = ligar({ mode: 'ffa' }, 0);
  step(5, false);
  const avisos = () => b.socket.sent.filter(s => s.includes('"tutorial"')).length;
  const antes = avisos();
  assert.ok(antes >= 1 && b.eval('Tutorial.active'));
  // volta ao lobby e a partida recomeça (partida nova = Faísca nova)
  b.receive({ t: 'lobby', waiting: true, members: [{ id: me.id, name: me.name, color: me.color }], admin: me.id, me: me.id, game: match.game, name: 'Sala' });
  b.receive({ t: 'lobby', waiting: false, members: [{ id: me.id, name: me.name, color: me.color }], admin: me.id, me: me.id, game: match.game, name: 'Sala' });
  step(3, false);
  assert.equal(avisos(), antes + 1, 'mandou "tutorial on" de novo');
  const token = b.window.sessionStorage.getItem('pp_token');
  b.receive({ t: 'replaced' });
  assert.notEqual(b.window.sessionStorage.getItem('pp_token'), token);
  semErros(b);
});

test('revisão: na tela de resultado o cliente não manda comandos nem anima faca', () => {
  const { b, match, step } = ligar({ mode: 'ffa' }, 1);
  step(10);
  match.tick(G.MODES[0].time + 1, Date.now());
  step(3, false);
  const n = b.socket.sent.filter(s => s.startsWith('{"t":"in"')).length;
  b.key('KeyF'); b.key('Space');
  step(30, false);
  assert.equal(b.socket.sent.filter(s => s.startsWith('{"t":"in"')).length, n);
  semErros(b);
});
