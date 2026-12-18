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
