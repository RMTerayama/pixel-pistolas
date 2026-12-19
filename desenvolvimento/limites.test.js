// Limites por IP no servidor: 12 conexões WebSocket simultâneas e 4 salas criadas.
// O servidor é carregado com HTTP simulado (sem abrir porta), como em rede.test.js.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const http = require('node:http');

const server = new EventEmitter();
const timers = [];
const abertos = new Set();
let criarServidorOriginal, intervaloOriginal;

before(() => {
  criarServidorOriginal = http.createServer;
  intervaloOriginal = global.setInterval;
  http.createServer = () => server;
  global.setInterval = fn => { timers.push(fn); return { unref() {} }; };
  server.listen = () => {};
  const anteriores = process.listeners('uncaughtException');
  require('./server');
  for (const fn of process.listeners('uncaughtException'))
    if (!anteriores.includes(fn)) process.removeListener('uncaughtException', fn);
});

after(() => {
  for (const sock of abertos) { try { sock.destroy(); } catch {} }
  http.createServer = criarServidorOriginal;
  global.setInterval = intervaloOriginal;
});

function pacote(packet) {
  const len = packet[1] < 126 ? packet[1] : packet[1] === 126 ? packet.readUInt16BE(2) : Number(packet.readBigUInt64BE(2));
  const off = packet[1] < 126 ? 2 : packet[1] === 126 ? 4 : 10;
  return { op: packet[0] & 0x0f, data: packet.subarray(off, off + len) };
}
function lerQuadro(packet) {
  return JSON.parse(pacote(packet).data.toString());
}

function conectar(ip) {
  const sock = new EventEmitter();
  const recebidas = [];
  sock.writable = true; sock.destroyed = false; sock.writableLength = 0;
  sock.setNoDelay = sock.setKeepAlive = () => {};
  sock.write = packet => {
    if (typeof packet !== 'string') recebidas.push(packet);
    return true;
  };
  sock.end = packet => {
    if (packet) sock.write(packet);
    sock.ended = true; sock.writable = false;
    return sock;
  };
  sock.destroy = () => {
    if (sock.destroyed) return;
    sock.destroyed = true; sock.writable = false;
    sock.emit('close');
  };
  abertos.add(sock);
  server.emit('upgrade', { headers: { 'sec-websocket-key': 'teste', host: 'localhost' }, socket: { remoteAddress: ip } }, sock);
  return { sock, recebidas, mensagens: () => recebidas.map(lerQuadro), pacotes: () => recebidas.map(pacote) };
}

function enviarQuadro(sock, payload, op = 0x1, fin = true) {
  payload = Buffer.from(payload);
  const mask = Buffer.from([31, 42, 53, 64]);
  const b0 = (fin ? 0x80 : 0) | op;
  let header;
  if (payload.length < 126) header = Buffer.from([b0, 0x80 | payload.length]);
  else { header = Buffer.alloc(4); header[0] = b0; header[1] = 0x80 | 126; header.writeUInt16BE(payload.length, 2); }
  for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
  sock.emit('data', Buffer.concat([header, mask, payload]));
}
function enviar(sock, msg) {
  enviarQuadro(sock, JSON.stringify(msg));
}

test('limite de 12 conexões WebSocket simultâneas por IP; fechar uma libera', () => {
  const ip = '::ffff:10.1.1.1';
  const doze = Array.from({ length: 12 }, () => conectar(ip));
  for (const c of doze) {
    assert.ok(!c.sock.ended, 'as 12 primeiras são aceitas');
    assert.equal(c.recebidas.length, 0, 'sem erro antes de entrar na sala');
  }
  const treze = conectar(ip);
  assert.equal(treze.sock.ended, true, 'a 13ª conexão é encerrada');
  const erro = treze.mensagens().find(m => m.t === 'roomError');
  assert.ok(erro, 'recebe roomError antes de fechar');
  assert.match(erro.text, /12/);
  assert.match(erro.text, /Muitas conexões/);

  // outro IP continua livre e fechar uma das 12 libera vaga para o primeiro
  const outro = conectar('10.1.1.2');
  assert.ok(!outro.sock.ended, 'outro IP conecta normalmente');
  doze[0].sock.destroy();
  const nova = conectar(ip);
  assert.ok(!nova.sock.ended, 'depois de fechar uma, o mesmo IP conecta de novo');
  for (const c of [...doze.slice(1), outro, nova, treze]) c.sock.destroy();
});

test('limite de 4 salas criadas por IP: a 5ª recebe roomError em português; fechar uma libera', () => {
  const ip = '10.2.2.2';
  const clientes = [];
  for (let i = 0; i < 4; i++) {
    const c = conectar(ip);
    clientes.push(c);
    enviar(c.sock, { t: 'join', name: 'Ana', room: { mode: 'create', name: 'Sala' + i, game: { mode: 'ffa' } } });
    assert.equal(c.mensagens()[0].t, 'welcome', 'sala ' + i + ' criada');
  }
  const quinta = conectar(ip);
  enviar(quinta.sock, { t: 'join', name: 'Ana', room: { mode: 'create', name: 'Sala5', game: { mode: 'ffa' } } });
  const erro = quinta.mensagens().find(m => m.t === 'roomError');
  assert.ok(erro, 'a 5ª sala do mesmo IP recebe roomError');
  assert.match(erro.text, /4 salas/);
  assert.match(erro.text, /Feche uma sala/);
  assert.equal(quinta.sock.ended, true);
  assert.ok(clientes.every(c => !c.mensagens().some(m => m.t === 'roomError')), 'as 4 primeiras ficam abertas');

  // fechar a primeira sala (sai o último jogador) libera o IP para criar outra
  clientes[0].sock.destroy();
  const sexta = conectar(ip);
  enviar(sexta.sock, { t: 'join', name: 'Ana', room: { mode: 'create', name: 'Sala6', game: { mode: 'ffa' } } });
  assert.equal(sexta.mensagens()[0].t, 'welcome', 'depois de fechar uma sala, cria outra');
  for (const c of [...clientes.slice(1), sexta, quinta]) c.sock.destroy();
});

test('servidor integrado ao parser: pong condicional, close ecoado e frame inválido derruba', () => {
  const ip = '10.3.3.3';
  const c = conectar(ip);
  enviarQuadro(c.sock, 'ping1', 0x9);
  let pong = c.pacotes().filter(p => p.op === 0xA);
  assert.equal(pong.length, 1);
  assert.equal(pong[0].data.toString(), 'ping1');
  // writableLength alto: segura o pong para não acumular fila no cliente lento
  c.sock.writableLength = 64 * 1024;
  enviarQuadro(c.sock, 'ping2', 0x9);
  assert.equal(c.pacotes().filter(p => p.op === 0xA).length, 1, 'sem pong com writableLength >= 64 KB');
  c.sock.writableLength = 0;
  enviarQuadro(c.sock, 'ping3', 0x9);
  pong = c.pacotes().filter(p => p.op === 0xA);
  assert.equal(pong.length, 2);
  assert.equal(pong[1].data.toString(), 'ping3');
  // close é ecoado com um close vazio e encerra o socket
  enviarQuadro(c.sock, '', 0x8);
  const ultimo = c.pacotes().at(-1);
  assert.equal(ultimo.op, 0x8);
  assert.equal(ultimo.data.length, 0);
  assert.equal(c.sock.ended, true);
  c.sock.destroy();
  // frame sem máscara: parser rejeita e o servidor destrói a conexão
  const semMascara = conectar(ip);
  semMascara.sock.emit('data', Buffer.from([0x81, 0x02, 0x7b, 0x7d]));
  assert.equal(semMascara.sock.destroyed, true);
  // controle grande demais também derruba
  const grande = conectar(ip);
  enviarQuadro(grande.sock, Buffer.alloc(126, 0x61), 0x9);
  assert.equal(grande.sock.destroyed, true);
});
