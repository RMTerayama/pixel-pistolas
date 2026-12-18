// Teste do servidor com dois navegadores em memória, sem abrir porta.
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const http = require('node:http');

test('entrada, lobby, início e retorno pela conexão WebSocket', t => {
  const server = new EventEmitter();
  const timers = [];
  server.listen = () => {};
  t.mock.method(http, 'createServer', () => server);
  t.mock.method(global, 'setInterval', fn => timers.push(fn));
  const previous = process.listeners('uncaughtException');
  require('./server');
  for (const fn of process.listeners('uncaughtException'))
    if (!previous.includes(fn)) process.removeListener('uncaughtException',fn);

  function browser(name,room) {
    const sock = new EventEmitter();
    const received=[];
    sock.writable=true;
    sock.setNoDelay=sock.setKeepAlive=()=>{};
    sock.write=packet=>{
      if(typeof packet==='string') return;
      received.push(JSON.parse(packet.subarray(packet[1]===126?4:2).toString()));
    };
    server.emit('upgrade',{headers:{'sec-websocket-key':'test'}},sock);
    function send(msg) {
      const payload=Buffer.from(JSON.stringify(msg));
      const mask=Buffer.from([31,42,53,64]);
      const header=payload.length<126 ? Buffer.from([129,128+payload.length])
        : Buffer.from([129,254,payload.length>>8,payload.length&255]);
      for(let i=0;i<payload.length;i++) payload[i]^=mask[i%4];
      sock.emit('data',header);
      sock.emit('data',Buffer.concat([mask,payload]));
    }
    send({t:'join',name,token:name,room});
    assert.equal(received[0].t,'welcome');
    return {send,received,last:()=>received.at(-1)};
  }
  const a=browser('Ana',{mode:'create',name:'Cooperativo',game:{mode:'zombie',map:7}});
  const b=browser('Bia',{mode:'join',id:a.received[0].room.id});
  assert.equal(a.last().members.length,2);
  assert.equal(b.last().waiting,true);
  a.send({t:'configure',game:{mode:'zombie',map:6,gun:7}});
  assert.equal(b.last().game.map,6);
  a.send({t:'start'});
  timers[0]();
  for(const client of [a,b]) {
    assert.equal(client.last().t,'state');
    assert.equal(client.last().p.length,2);
    assert.equal(client.last().p[0].gun,7);
    assert.equal(client.last().horde.wave,0);
  }
  a.send({t:'returnLobby'});
  assert.equal(b.last().waiting,true);
});
