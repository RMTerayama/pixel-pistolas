// Tela de resultado: as miniaturas dos mapas da votação saem uma por quadro (todas juntas travavam o jogo ~0,2 s).
const test = require('node:test');
const assert = require('node:assert/strict');
const { abrir } = require('./navegador-falso');
const createMatch = require('./partida');

test('resultado: no máximo uma miniatura de mapa pintada por quadro, e todas ficam prontas', () => {
  const b = abrir(), sock = { id: 0 };
  let last = null;
  const match = createMatch((s, str) => { if (s === sock) { last = str; b.receive(str); } }, { mode: 'ffa' });
  b.frame(); b.open();
  const me = match.join(JSON.parse(b.socket.sent[0]), sock);
  b.receive({ t: 'welcome', id: me.id, name: me.name, build: 'teste', map: match.info().mapIndex, room: { id: 1, name: 'Sala', game: { mode: 'ffa' } } });
  match.tick(1 / 60, Date.now()); b.frame(16);
  b.eval('globalThis.__pintadas = []; { const p = Ambiente.preview; Ambiente.preview = (c, i) => { __pintadas.push(i); return p(c, i); }; }');
  const base = JSON.parse(last), choices = [0, 1, 2, 3, 4, 5, 6, 7];
  b.receive({ ...base, q: 0, ts: Date.now() + 50, e: [], match: [2, 0, 20, 15], res: { rows: [], awards: [], choices, votes: choices.map(() => 0), mine: {} } });
  const conta = () => b.eval('__pintadas.length');
  let antes = conta(), maior = 0;
  for (let i = 0; i < 120; i++) { b.frame(16); maior = Math.max(maior, conta() - antes); antes = conta(); }
  assert.equal(maior, 1, 'uma por quadro');
  assert.deepEqual([...b.eval('__pintadas')].sort(), choices, 'cada mapa pintado uma vez só');
  assert.deepEqual(b.errors, []);
});
