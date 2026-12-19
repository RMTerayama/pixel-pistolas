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
const { createParser, frame, textFrame, negotiate } = require('./ws');
// estatísticas por nome em .dados/ na raiz (fora das versões); a sala de teste usa outro arquivo
const { createStats, pastaDados } = require('./estatisticas');
const stats = createStats(path.join(pastaDados(), TEST ? 'estatisticas-teste.json' : 'estatisticas.json'));
const lobby = new Lobby(wsSend, { stats });
const MAX_CONEXOES_POR_IP = 12;
const conexoesPorIp = new Map();
// Agrupa ::ffff:127.0.0.1 com 127.0.0.1 para o limite valer para o mesmo computador.
function ipDe(req) {
  let ip = req && req.socket && req.socket.remoteAddress || '';
  if (ip.startsWith('::ffff:')) ip = ip.slice(7);
  return ip;
}
function liberarConexao(ip) {
  if (!ip) return;
  const n = (conexoesPorIp.get(ip) || 0) - 1;
  if (n > 0) conexoesPorIp.set(ip, n); else conexoesPorIp.delete(ip);
}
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
  const ext = negotiate(req.headers['sec-websocket-extensions']);   // compressão (o navegador oferece sozinho)
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n` + (ext ? `Sec-WebSocket-Extensions: ${ext}\r\n` : '') + '\r\n');
  sock.deflate = !!ext;
  sock.setNoDelay(true);          // sem algoritmo de Nagle: pacotes saem na hora
  sock.setKeepAlive(true, 5000);

  const ip = ipDe(req);
  if (ip && (conexoesPorIp.get(ip) || 0) >= MAX_CONEXOES_POR_IP) {
    wsSend(sock, JSON.stringify({ t: 'roomError', text: `Muitas conexões deste computador (máximo ${MAX_CONEXOES_POR_IP}). Feche alguma aba e tente de novo.` }));
    return sock.end();
  }
  if (ip) conexoesPorIp.set(ip, (conexoesPorIp.get(ip) || 0) + 1);

  const parser = createParser({ deflate: sock.deflate });
  let session = null;
  // conexão que não entra numa sala em 10 s cai (as que entraram têm o IDLE_TIMEOUT)
  const joinTimer = setTimeout(() => { if (!session) sock.destroy(); }, 10000);

  sock.on('data', chunk => {
    for (const ev of parser.feed(chunk)) {
      if (ev.type === 'error') return sock.destroy();
      if (ev.type === 'close') { if (sock.writable) sock.end(frame(Buffer.alloc(0), 0x8)); return; }   // devolve o close
      if (ev.type === 'ping') { if (sock.writable && sock.writableLength < 64 * 1024) sock.write(frame(ev.data, 0xA)); continue; }
      if (ev.type !== 'message' || ev.opcode !== 0x1) continue;
      let msg;
      try { msg = JSON.parse(ev.data.toString('utf8')); } catch { continue; }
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
      const result = lobby.join(msg, sock, ip);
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
  let fechada = false;
  function encerrarConexao() {
    if (!fechada) { fechada = true; liberarConexao(ip); }
    cleanup();
  }
  sock.on('close', encerrarConexao);
  sock.on('error', encerrarConexao);
});

function wsSend(sock, str) {
  if (sock.destroyed || !sock.writable) return;
  // cliente travado/lento: não acumula fila infinita de estados velhos
  if (sock.writableLength > 256 * 1024) return;
  sock.write(textFrame(str, sock.deflate));
}

server.on('error', err => { console.error(err.message); process.exit(1); });
function encerrar() {
  try { stats.flushSync(); } catch {}
  process.exit(0);
}
process.on('SIGINT', encerrar);
process.on('SIGTERM', encerrar);
if (process.send) process.on('disconnect', encerrar);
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
