const test = require('node:test');
const assert = require('node:assert/strict');
const Lobby = require('./lobby');

test('salas independentes, treino sem contar o bot e saída do último humano', () => {
  const lobby = new Lobby((sock, msg) => { sock.state = JSON.parse(msg); });
  const create = name => lobby.join({ name: 'Lia', room: { mode: 'create', name } }, {});
  assert.deepEqual(lobby.list(), []);
  const a = create('Azul'), b = create('Verde');
  assert.ok(create(' azul ').error);
  assert.ok(create('   ').error);
  const join = () => lobby.join({ name: 'Leo', room: { mode: 'join', id: a.room.id } }, {});
  const second = join();
  lobby.receive(a,{t:'start'});
  lobby.receive(b,{t:'start'});
  for (const room of lobby.rooms.values()) lobby.tick(room,1/60,Date.now(),true);
  assert.equal(a.player.sock.state.practice, false);
  assert.equal(b.player.sock.state.practice, true);
  assert.deepEqual(lobby.list().map(r => r.count), [2, 1]);
  assert.deepEqual(a.player.sock.state.p.map(p => p.n), ['Lia', 'Leo']);
  assert(!b.player.sock.state.p.some(p => p.n === 'Leo'));
  lobby.leave(a);
  assert.equal(lobby.list()[0].count, 1);
  lobby.leave(second);
  assert.ok(join().error);
  lobby.leave(b);
  assert.deepEqual(lobby.list(), []);
  assert.equal(lobby.rooms.size, 0);
});

test('reconexão da versão anterior e retomada sem duplicar a sala', () => {
  const lobby = new Lobby(() => {});
  const a = lobby.join({ name: 'Ana' }, {});
  const b = lobby.join({ name: 'Bia', room: { mode: 'resume', name: 'Principal' } }, {});
  assert.equal(a.room, b.room);
  assert.equal(lobby.list()[0].count, 2);
});

test('limite de 4 salas criadas por IP; fechar uma libera; outro IP não é afetado', () => {
  const lobby = new Lobby(() => {});
  const criar = (name, ip = '10.0.0.5') => lobby.join({ name: 'Ana', room: { mode: 'create', name } }, {}, ip);
  const salas = ['A', 'B', 'C', 'D'].map(n => criar(n));
  assert.ok(salas.every(s => s.room), 'as 4 primeiras criam');
  const quinta = criar('E');
  assert.ok(quinta.error, 'a 5ª sala do mesmo IP é recusada');
  assert.match(quinta.error, /4 salas/);
  assert.match(quinta.error, /Feche uma sala/);
  // entrar na sala existente de outro IP continua valendo
  const entrar = lobby.join({ name: 'Bia', room: { mode: 'join', id: salas[0].room.id } }, {}, '10.0.0.5');
  assert.ok(entrar.room, 'entrar em sala existente não conta como criar');
  // outro computador cria normalmente
  assert.ok(criar('F', '10.0.0.9').room);
  // fechar a sala (sai o último membro) libera a vaga
  for (const s of [...lobby.rooms.values()]) if (s.createdBy === '10.0.0.5') for (const m of [...s.members]) lobby.leave(m);
  const sexta = criar('G');
  assert.ok(sexta.room, 'depois de fechar uma sala do IP dá para criar outra');
  // requisição sem IP (chamadas antigas/testes) não é limitada
  for (let i = 0; i < 6; i++) assert.ok(lobby.join({ name: 'Z', room: { mode: 'create', name: 'SemIP' + i } }, {}).room);
});
