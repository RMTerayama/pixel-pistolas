// Pixel Pistolas - servidor LAN (sem dependências)
// Normalmente iniciado pelo salas.js. Direto: node server.js sobe a sala de teste (127.0.0.1:37300);
// PP_TEST=0 sobe a sala principal (0.0.0.0:37310). PP_BUILD identifica a versão para o cliente.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const TEST = process.env.PP_TEST !== '0';
const PORT = TEST ? 37300 : 37310;
const TICK_MS = 1000 / 60;            // simulação a 60 Hz, instantâneos a cada dois passos
const BUILD = process.env.PP_BUILD || String(Date.now());
const IDLE_TIMEOUT = 8000;            // sem notícias do cliente por 8s = conexão morta

// Nunca deixar um erro inesperado derrubar a partida de todo mundo
process.on('uncaughtException', err => console.error('[erro ignorado]', err && err.stack || err));
const Lobby = require('./lobby');
// estatísticas por nome em .dados/ na raiz (fora das versões); a sala de teste usa outro arquivo
const { createStats, pastaDados } = require('./estatisticas');
const stats = createStats(path.join(pastaDados(), TEST ? 'estatisticas-teste.json' : 'estatisticas.json'));
const lobby = new Lobby(wsSend, { stats });
let last = Date.now(), send = false;
setInterval(() => {
  const now = Date.now();
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now; send = !send;
  for (const room of lobby.rooms.values()) {
    try { lobby.tick(room, dt, now, send); }
    catch (err) { console.error('Sala', room.name, err); }
  }
}, TICK_MS);

setInterval(() => {
  const now = Date.now();
  for (const room of lobby.rooms.values())
    for (const p of room.match.realPlayers())
      if (now - p.seen > IDLE_TIMEOUT) p.sock.destroy();
}, 2000);

// ---------- HTTP ----------
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (url.includes('\0')) { res.writeHead(400); return res.end(); }   // fs.readFile lançaria e a requisição ficaria pendurada
  if (url === '/salas') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(lobby.list()));
  }
  if (url === '/estatisticas') {         // perfil de um nome + Hall da Vergonha (tela inicial)
    const nome = new URLSearchParams(req.url.split('?')[1] || '').get('nome') || '';
    let body;
    try { body = { eu: stats.anonimo(nome) ? null : stats.get(nome), vergonha: stats.hall() }; }
    catch { body = { eu: null, vergonha: [] }; }
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(body));
  }
  if (url === '/') url = '/index.html';
  const file = path.join(PUBLIC, path.normalize(url));
  if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

// ---------- WebSocket mínimo (RFC 6455) ----------
server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) return sock.destroy();
  // só páginas do próprio jogo: um site qualquer aberto no navegador não conecta no servidor da LAN
  const origin = req.headers.origin;
  if (origin) { let host = ''; try { host = new URL(origin).host; } catch {} if (host !== req.headers.host) return sock.destroy(); }
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sock.setNoDelay(true);          // sem algoritmo de Nagle: pacotes saem na hora
  sock.setKeepAlive(true, 5000);

  let buf = Buffer.alloc(0);
  let session = null;
  // conexão que não entra numa sala em 10 s cai (as que entraram têm o IDLE_TIMEOUT)
  const joinTimer = setTimeout(() => { if (!session) sock.destroy(); }, 10000);

  sock.on('data', chunk => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const op = buf[0] & 0x0f;
      const masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      if (len > 1 << 16) return sock.destroy();
      const maskLen = masked ? 4 : 0;
      if (buf.length < off + maskLen + len) return;
      const mask = masked ? buf.subarray(off, off + 4) : null;
      const data = Buffer.from(buf.subarray(off + maskLen, off + maskLen + len));
      if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      buf = buf.subarray(off + maskLen + len);

      if (op & 0x8 && len > 125) return sock.destroy();             // controle grande: fora do padrão
      if (op === 0x8) { if (sock.writable) sock.end(frame(Buffer.alloc(0), 0x8)); return; }   // devolve o close
      if (op === 0x9) { if (sock.writable && sock.writableLength < 64 * 1024) sock.write(frame(data, 0xA)); continue; }
      if (op !== 0x1) continue;
      let msg;
      try { msg = JSON.parse(data.toString('utf8')); } catch { continue; }
      // uma mensagem estranha não pode impedir as seguintes nem derrubar a sala
      try { handle(msg); } catch (err) { console.error('[mensagem ignorada]', msg && msg.t, err && err.message); }
    }
  });

  function handle(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (session) session.player.seen = Date.now();
    if (msg.t === 'ping') {
      wsSend(sock, JSON.stringify({ t: 'pong', ts: msg.ts }));
    } else if (msg.t === 'join' && !session) {
      const result = lobby.join(msg, sock);
      if (result.error) {
        wsSend(sock, JSON.stringify({ t: 'roomError', text: result.error }));
        return sock.end();
      }
      session = result;
      clearTimeout(joinTimer);
      const { player, room } = session;
      wsSend(sock, JSON.stringify({ t: 'welcome', id: player.id, name: player.name, build: BUILD,
        map: room.match.info().mapIndex, room: { id: room.id, name: room.name, game: room.match.game } }));
      lobby.sync(room);
      console.log('+', player.name, room.name);
    } else if (session) lobby.receive(session, msg);
  }

  function cleanup() {
    clearTimeout(joinTimer);
    if (session) lobby.leave(session,true);
    session = null;
  }
  sock.on('close', cleanup);
  sock.on('error', cleanup);
});

function frame(payload, op = 0x1) {
  const len = payload.length;
  let header;
  if (len < 126) { header = Buffer.from([0x80 | op, len]); }
  else if (len < 65536) { header = Buffer.alloc(4); header[0] = 0x80 | op; header[1] = 126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10); header[0] = 0x80 | op; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([header, payload]);
}
function wsSend(sock, str) {
  if (sock.destroyed || !sock.writable) return;
  // cliente travado/lento: não acumula fila infinita de estados velhos
  if (sock.writableLength > 256 * 1024) return;
  sock.write(frame(Buffer.from(str, 'utf8')));
}

server.on('error', err => { console.error(err.message); process.exit(1); });
if (process.send) process.on('disconnect', () => process.exit(0));
server.listen(PORT, TEST ? '127.0.0.1' : '0.0.0.0', () => {
  process.send?.('ready');
  if (TEST) return console.log('Teste local em http://127.0.0.1:37300');
  console.log('\n  === PIXEL PISTOLAS ===\n');
  console.log(`  Você:     http://localhost:${PORT}`);
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/vethernet|wsl|virtualbox|vmware|hyper-v|loopback/i.test(name)) continue;
    for (const a of list || [])
      if (a.family === 'IPv4' && !a.internal) console.log(`  Amigos:   http://${a.address}:${PORT}   (${name})`);
  }
  console.log('\n  Ctrl+C para encerrar.\n');
});
