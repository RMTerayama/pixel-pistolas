const test = require('node:test');
const assert = require('node:assert/strict');
const createMatch = require('./partida');
const G = require('./public/shared');

// Sala com n humanos e relógio controlado (os emotes usam Date.now()).
function room(n = 3) {
  const events = [];
  const match = createMatch((sock, str) => { if (sock.id === 0) events.push(...JSON.parse(str).e); }, { mode: 'ffa' });
  const ps = [];
  for (let i = 0; i < n; i++) ps.push(match.join({ name: 'J' + i }, { id: i }));
  let now = 1e12;
  const realNow = Date.now;
  Date.now = () => now;
  const at = ms => { now += ms; };
  const emote = (p, i) => match.receive(p, { t: 'emote', i });
  const flush = () => { match.tick(1 / 60, now); const out = events.splice(0); return out; };
  return { ps, at, emote, flush, done: () => { Date.now = realNow; } };
}

test('emotes: nove na lista, índices fora dela são ignorados e há intervalo por jogador', t => {
  const r = room(1); t.after(r.done);
  assert.equal(G.EMOTES.length, 9);
  assert.deepEqual(G.EMOTES.slice(0, 4), ['GG!', 'KKKKK', 'VEM!', '♪ ♫'], 'os 4 antigos mantêm o índice');
  const [a] = r.ps;
  r.emote(a, 8);
  assert.deepEqual(r.flush().filter(e => e.t === 'emote').map(e => e.i), [8]);
  r.at(2000); r.emote(a, 9); r.emote(a, -1);
  assert.equal(r.flush().filter(e => e.t === 'emote').length, 0, 'fora da lista');
  r.emote(a, 4); r.at(500); r.emote(a, 5);
  assert.deepEqual(r.flush().filter(e => e.t === 'emote').map(e => e.i), [4], 'segundo emote antes de 1,2 s é ignorado');
  r.at(G.EMOTE_CD * 1000 + 1); r.emote(a, 5);
  assert.deepEqual(r.flush().filter(e => e.t === 'emote').map(e => e.i), [5]);
});

test('coro: mesmo emote de duas pessoas em até 1 s, uma vez por rajada', t => {
  const r = room(3); t.after(r.done);
  const [a, b, c] = r.ps;
  r.emote(a, 0); r.at(600); r.emote(b, 0);
  let ch = r.flush().filter(e => e.t === 'chorus');
  assert.equal(ch.length, 1);
  assert.equal(ch[0].i, 0);
  assert.deepEqual(ch[0].ids.sort(), [a.id, b.id].sort());
  r.at(300); r.emote(c, 0);
  assert.equal(r.flush().filter(e => e.t === 'chorus').length, 0, 'a terceira voz não repete o coro na mesma rajada');
  r.at(3000); r.emote(a, 0); r.at(200); r.emote(c, 0);
  ch = r.flush().filter(e => e.t === 'chorus');
  assert.equal(ch.length, 1, 'depois de 2,5 s pode ter coro de novo');
});

test('coro: não conta emotes diferentes, a mesma pessoa ou atraso maior que 1 s', t => {
  const r = room(2); t.after(r.done);
  const [a, b] = r.ps;
  r.emote(a, 1); r.at(300); r.emote(b, 2);
  r.at(1300); r.emote(a, 1);                       // mesma pessoa: não é coro
  r.at(G.CHORUS * 1000 + 50); r.emote(b, 1);       // tarde demais
  assert.equal(r.flush().filter(e => e.t === 'chorus').length, 0);
});
