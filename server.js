// Pixel Pistolas - servidor LAN (sem dependências)
// Uso: node server.js   (porta padrão 3000, ou PORT=xxxx)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');
const G = require('./public/shared.js');
const train = require('./treino');
const { Supplies, fire, advance } = require('./arsenal');
let supplies = new Supplies();
const Walls = require('./paredes');
const walls = new Walls();

const PORT = Number(process.env.PORT) || 3000;
const TICK_MS = 1000 / 60;            // simulação e envio a 60 Hz
const BUILD = String(Date.now());     // muda a cada reinício: clientes com página velha recarregam sozinhos
const IDLE_TIMEOUT = 8000;            // sem notícias do cliente por 8s = conexão morta

// Nunca deixar um erro inesperado derrubar a partida de todo mundo
process.on('uncaughtException', err => console.error('[erro ignorado]', err && err.stack || err));
const { TILE, MAP, B } = G;
const SPAWNS = [];
MAP.forEach((row, y) => [...row].forEach((c, x) => { if (c === 'S') SPAWNS.push({ x: x * TILE + 8, y: y * TILE + 8 }); }));
const COLORS = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#e67e22', '#1abc9c', '#ff6fb5', '#ecf0f1', '#95a5a6'];

const players = new Map();   // id -> player
const ghosts = new Map();    // nome -> placar de quem caiu (para reconectar sem perder pontos)
let bullets = [];
let grenades = [];
let bot = null;
const zones = [[12, 6], [27, 16], [8, 18], [32, 5]];
let zoneIndex = 0;
function newZone(delay) {
  const [tx, ty] = zones[zoneIndex++ % zones.length];
  return { x: tx * TILE + 8, y: ty * TILE + 8, delay, time: 20, progress: 0, owner: 0 };
}
let zone = newZone(0);

function updateZone(dt) {
  if (zone.delay > 0) { zone.delay = Math.max(0, zone.delay - dt); return; }
  zone.time -= dt;
  if (zone.time <= 0) { zone = newZone(0); return; }
  const inside = [...players.values()].filter(p => p.alive && !p.idle && Math.hypot(p.x - zone.x, p.y - zone.y) <= G.ZONE_RADIUS);
  const owner = inside.length === 1 ? inside[0] : null;
  if (zone.owner !== owner?.id) zone.progress = 0;
  zone.owner = owner?.id || 0;
  if (!owner || owner.shield === G.SHIELD) return;
  zone.progress += dt;
  if (zone.progress < G.CAPTURE) return;
  owner.shield = G.SHIELD;
  events.push({ t: 'shield', id: owner.id, x: owner.x, y: owner.y });
  zone = newZone(10);
}
const pickups = [[7, 11], [33, 11], [19, 5], [20, 18], [19, 11]].map(([x, y]) => ({
  x: x * TILE + 8, y: y * TILE + 8, boost: x === 19 && y === 11, cd: 0
}));
let events = [];
let nextId = 1, nextBulletId = 1;

function pickSpawn() {
  const alive = [...players.values()].filter(p => p.alive);
  let best = SPAWNS[0], bestD = -1;
  for (const s of SPAWNS) {
    let d = Infinity;
    for (const p of alive) d = Math.min(d, Math.hypot(p.x - s.x, p.y - s.y));
    d += Math.random() * 60;
    if (d > bestD) { bestD = d; best = s; }
  }
  return best;
}

function spawn(p) {
  const s = pickSpawn();
  p.x = s.x; p.y = s.y; p.hp = G.MAX_HP; p.alive = true;
  p.grenade = p.boost = p.bits = 0;
  p.dc = p.shield = 0;
  p.gun = p.special = p.rounds = 0;
  p.dest = null;
  p.ammo = G.MAG_SIZE; p.reload = 0; p.cool = 0; p.spawnProt = 1.5; p.jump = 0; p.jcd = 0;
  // proteção por inatividade: invencível (e semitransparente) até apertar qualquer tecla/botão
  p.idle = true;
}

function addPlayer(name, sock) {
  const ghost = ghosts.get(name.toLowerCase());
  ghosts.delete(name.toLowerCase());
  const used = new Set([...players.values()].map(p => p.color));
  const color = (ghost && !used.has(ghost.color) && ghost.color) ||
    COLORS.find(c => !used.has(c)) || COLORS[Math.floor(Math.random() * COLORS.length)];
  const p = {
    id: nextId++, name, color, sock,
    x: 0, y: 0, a: 0, hp: G.MAX_HP, alive: true,
    kills: ghost ? ghost.kills : 0, deaths: ghost ? ghost.deaths : 0,
    ammo: G.MAG_SIZE, reload: 0, cool: 0, respawn: 0, spawnProt: 0, jump: 0, jcd: 0,
    bits: 0, ack: 0, budget: 0.1, seen: Date.now(),
  };
  spawn(p);
  players.set(p.id, p);
  if (sock) events.push({ t: 'msg', text: ghost ? `${name} voltou para a sala` : `${name} entrou na sala` });
  return p;
}

// Comandos de entrada chegam já fatiados em passos de 1/60 s.
// O "budget" impede que um cliente ande mais rápido mandando comandos demais.
function applyCommands(p, cmds) {
  for (const c of cmds) {
    if (!Array.isArray(c)) continue;
    const [seq, bits, a] = c;
    if (!(seq > p.ack)) continue;
    p.ack = seq;
    p.bits = bits | 0;
    if (Number.isFinite(a)) p.a = a;
    if (!p.alive) continue;
    if (p.budget < G.STEP * 0.5) continue;     // excesso de comandos: descarta (cliente corrige)
    p.budget -= G.STEP;
    const x = p.x, y = p.y;
    if (G.step(p, p.bits, G.STEP)) events.push({ t: 'jump', id: p.id });
    if (p.bits & B.TAKE) supplies.take(p, events);
    else if (p.bits & B.SWAP) p.gun = p.gun ? 0 : p.special;
    if (Math.hypot(p.x - x, p.y - y) > 3) events.push({ t: 'dash', id: p.id, x, y, endX: p.x, endY: p.y });
    if ((p.bits & B.THROW) && !p.grenade && Number.isFinite(c[3])) {
      const range = Math.max(0, Math.min(G.RANGE, c[3]));
      grenades.push({ owner: p.id, x: p.x, y: p.y, fuse: G.FUSE,
        vx: Math.cos(p.a) * range, vy: Math.sin(p.a) * range });
      p.grenade = G.GRENADE_CD;
      p.spawnProt = 0;
      events.push({ t: 'throw', id: p.id });
    }
  }
}

function damage(p, owner, amount, x, y, blast = false) {
  if (p.spawnProt > 0 || p.idle) return;
  const absorbed = Math.min(p.shield, amount);
  p.shield -= absorbed;
  p.hp = Math.max(0, p.hp - amount + absorbed);
  events.push({ t: 'hit', id: p.id, owner, amount, x, y });
  if (p.hp) return;
  p.alive = false; p.respawn = G.RESPAWN_TIME;
  supplies.drop(p);
  if (bot) p.practiceDeaths++;
  else p.deaths++;
  const k = players.get(owner);
  if (k && k !== p) {
    if (bot) k.practiceKills++;
    else k.kills++;
  }
  events.push({ t: 'kill', killer: k?.name || '?', kc: k?.color || '#fff',
    victim: p.name, vc: p.color, x: p.x, y: p.y, blast });
}

function explode(g) {
  events.push({ t: 'blast', x: g.x, y: g.y });
  for (const p of players.values()) {
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
    if (!p.alive || d >= G.BLAST) continue;
    const steps = Math.ceil(d);
    let blocked = false;
    for (let i = 1; i < steps; i++) {
      if (G.isWall(g.x + dx * i / steps, g.y + dy * i / steps)) { blocked = true; break; }
    }
    if (!blocked) damage(p, g.owner, Math.round(100 - 80 * d / G.BLAST), p.x, p.y, true);
  }
  walls.blast(g.x, g.y);
}

function moveGrenade(g, dt) {
  // A velocidade cai linearmente até parar sobre a mira em 0,75 s.
  const remaining = Math.max(0, g.fuse - (G.FUSE - 0.75));
  const travel = (remaining ** 2 - Math.max(0, remaining - dt) ** 2) / 0.75 ** 2;
  const steps = Math.ceil(G.RANGE * travel / 2);
  for (let i = 0; i < steps; i++) {
    const x = g.x + g.vx * travel / steps;
    if (G.boxHitsWall(x, g.y, 3)) g.vx *= -0.65;
    else g.x = x;
    const y = g.y + g.vy * travel / steps;
    if (G.boxHitsWall(g.x, y, 3)) g.vy *= -0.65;
    else g.y = y;
  }
  g.fuse -= dt;
  if (g.fuse <= 0) explode(g);
  return g.fuse > 0;
}

function updatePractice(dt) {
  if (bot && players.size !== 2) {
    players.delete(bot.id);
    bot = null;
    bullets = []; grenades = [];
    supplies = new Supplies();
    walls.reset();
    for (const item of pickups) item.cd = 0;
    for (const p of players.values()) spawn(p);
    zone = newZone(0);
    if (players.size) events.push({ t: 'msg', text: 'Fim do treino • Valendo!' });
  }
  if (!bot && players.size === 1) {
    bot = addPlayer('[BOT] Faísca', null);
    for (const p of players.values()) p.practiceKills = p.practiceDeaths = 0;
    events.push({ t: 'msg', text: 'Treino • Placar separado' });
  }
  if (bot) train(bot, [...players.values()].find(p => p !== bot), dt);
}

function update(dt) {
  updatePractice(dt);
  if (!players.size) return;
  walls.update(dt, players, grenades, supplies.items);
  updateZone(dt);
  supplies.update(dt, players.size, zone, events);
  for (const item of pickups) item.cd = Math.max(0, item.cd - dt);
  for (const p of players.values()) {
    p.budget = Math.min(p.budget + dt, 0.25);
    if (!p.alive) {
      p.respawn -= dt;
      if (p.respawn <= 0) spawn(p);
      continue;
    }
    if (p.spawnProt > 0) p.spawnProt -= dt;
    if (p.idle && p.bits) p.idle = false;          // qualquer ação (andar, atirar, mirar, pular...) encerra a proteção
    p.grenade = Math.max(0, p.grenade - dt);
    p.boost = Math.max(0, p.boost - dt);
    for (const item of pickups) {
      if (item.cd || Math.hypot(item.x - p.x, item.y - p.y) > 12) continue;
      const amount = Math.min(G.HEAL, G.MAX_HP - p.hp);
      if (!item.boost && !amount) continue;
      if (item.boost) p.boost = G.BOOST;
      else p.hp += amount;
      item.cd = item.boost ? 18 : 12;
      events.push({ t: 'pickup', id: p.id, x: item.x, y: item.y, boost: item.boost, amount });
    }
    // arma
    if (p === bot && !p.special) supplies.take(p, events);
    const bits = p.bits;
    p.cool -= dt;
    if (p.reload > 0) {
      p.reload -= dt;
      if (p.reload <= 0) { p.reload = 0; p.ammo = G.MAG_SIZE; }
    } else if (!p.gun && (bits & B.RELOAD) && p.ammo < G.MAG_SIZE) {
      p.reload = G.RELOAD_TIME;
    }
    if ((bits & B.FIRE) && p.cool <= 0 && (p.gun || (!p.reload && p.ammo)))
      fire(p, b => bullets.push({ ...b, id: nextBulletId++ }), events);
  }

  // balas (sub-passos para não atravessar paredes)
  bullets = bullets.filter(b => {
    const gun = G.GUNS[b.gun];
    const travel = Math.min(dt, b.life);
    const steps = Math.ceil(gun.speed * travel / 3);
    for (let i = 0; i < steps; i++) {
      if (!advance(b, travel / steps, events)) return false;
      for (const p of players.values()) {
        if (!p.alive || p.id === b.owner || p.jump > 0 || p.idle) continue;   // bala atravessa quem está protegido
        if (Math.hypot(p.x - b.x, p.y - b.y) < G.RADIUS + 2) {
          damage(p, b.owner, gun.damage, b.x, b.y);
          return false;
        }
      }
    }
    b.life -= dt;
    return b.life > 0;
  });
  grenades = grenades.filter(g => moveGrenade(g, dt));
}

const r2 = v => Math.round(v * 100) / 100;
function broadcast(now) {
  // Parte comum a todos; cada cliente recebe também o "ack" do seu último comando.
  const body = JSON.stringify({
    ts: now,
    p: [...players.values()].map(p => ({
      id: p.id, n: p.name, c: p.color, sk: p.skin || undefined, x: r2(p.x), y: r2(p.y), a: r2(p.a), hp: p.hp, al: p.alive ? 1 : 0,
      k: bot ? p.practiceKills : p.kills, d: bot ? p.practiceDeaths : p.deaths,
      dc: r2(p.dc), shield: p.shield, am: p.ammo, rl: p.reload > 0 ? 1 : 0, rs: p.alive ? 0 : Math.ceil(p.respawn),
      m: (p.bits & B.AIM) ? 1 : 0, j: r2(p.jump), jc: r2(p.jcd), sp: p.spawnProt > 0 ? 1 : 0, ip: p.idle && p.alive ? 1 : 0,
      gc: Math.ceil(p.grenade * 10) / 10, boost: Math.ceil(p.boost),
      gun: p.gun, special: p.special, rounds: p.rounds,
    })),
    // balas: id, posição e velocidade -> o cliente as move suavemente entre pacotes
    b: bullets.map(b => [b.id, Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy), b.gun]),
    drops: supplies.items.map(i => [Math.round(i.x), Math.round(i.y), i.gun, i.ammo, Math.ceil(i.fall * 100) / 100, Math.ceil(i.life), !!i.used]),
    nextDrop: Math.ceil(supplies.timer),
    walls: walls.snapshot(),
    g: grenades.map(g => [r2(g.x), r2(g.y), r2(g.fuse)]),
    practice: !!bot, zone: [zone.x, zone.y, Math.ceil(zone.delay), Math.ceil(zone.time), r2(zone.progress / G.CAPTURE)],
    items: pickups.map(i => [i.x, i.y, i.boost, Math.ceil(i.cd)]),
    e: events,
  }).slice(1);
  events = [];
  for (const p of players.values()) if (p.sock) wsSend(p.sock, `{"t":"state","q":${p.ack},${body}`);
}

let last = Date.now();
setInterval(() => {
  const now = Date.now();
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  try {
    update(dt);
    broadcast(now);
  } catch (err) { console.error('[erro no loop]', err); }
}, TICK_MS);

setInterval(() => {
  const now = Date.now();
  for (const p of players.values())
    if (p.sock && now - p.seen > IDLE_TIMEOUT) { console.log(`! ${p.name} sem resposta, removendo`); p.sock.destroy(); }
}, 2000);

// ---------- HTTP ----------
const PUBLIC = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let url;
  try { url = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
  if (url === '/') url = '/index.html';
  const file = path.join(PUBLIC, path.normalize(url));
  if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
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
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sock.setNoDelay(true);          // sem algoritmo de Nagle: pacotes saem na hora
  sock.setKeepAlive(true, 5000);

  let buf = Buffer.alloc(0);
  let player = null;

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

      if (op === 0x8) { sock.end(); return; }
      if (op === 0x9) { sock.write(frame(data, 0xA)); continue; }
      if (op !== 0x1) continue;
      let msg;
      try { msg = JSON.parse(data.toString('utf8')); } catch { continue; }
      handle(msg);
    }
  });

  function handle(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (player) player.seen = Date.now();
    if (msg.t === 'in' && player) {
      if (Array.isArray(msg.c)) applyCommands(player, msg.c.slice(0, 30));
    } else if (msg.t === 'err') {
      console.log(`[erro no navegador de ${player ? player.name : req.socket.remoteAddress}] ${String(msg.msg).slice(0, 300)}`);
    } else if (msg.t === 'ping') {
      wsSend(sock, JSON.stringify({ t: 'pong', ts: msg.ts }));
    } else if (msg.t === 'join' && !player) {
      // mesma aba reconectando: remove a conexão antiga (que pode estar "pendurada")
      const token = typeof msg.token === 'string' ? msg.token.slice(0, 40) : '';
      if (token) for (const o of [...players.values()]) {
        if (o.token !== token) continue;
        players.delete(o.id);
        ghosts.set(o.name.toLowerCase(), { kills: o.kills, deaths: o.deaths, color: o.color });
        o.sock.destroy();
      }
      const base = String(msg.name || '').replace(/[^\p{L}\p{N} _\-.]/gu, '').trim().slice(0, 12) || 'Jogador';
      let name = base, n = 2;
      const taken = nm => [...players.values()].some(p => p.name.toLowerCase() === nm.toLowerCase());
      while (taken(name)) name = `${base}${n++}`;
      player = addPlayer(name, sock);
      player.token = token;
      // visual escolhido na tela de entrada (só números pequenos; o cliente interpreta)
      player.skin = Array.isArray(msg.skin) ? msg.skin.slice(0, 10).map(v => Math.max(0, Math.min(31, v | 0))) : null;
      // cor preferida da roupa, se ninguém estiver usando
      if (typeof msg.color === 'string' && COLORS.includes(msg.color) &&
          ![...players.values()].some(o => o !== player && o.color === msg.color)) player.color = msg.color;
      wsSend(sock, JSON.stringify({ t: 'welcome', id: player.id, name: player.name, build: BUILD }));
      console.log(`+ ${name} conectou (${req.socket.remoteAddress})`);
    }
  }

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return; cleaned = true;
    if (player && players.has(player.id)) {
      players.delete(player.id);
      bullets = bullets.filter(b => b.owner !== player.id);
      grenades = grenades.filter(g => g.owner !== player.id);
      if (!players.size) for (const item of pickups) item.cd = 0;
      ghosts.set(player.name.toLowerCase(), { kills: player.kills, deaths: player.deaths, color: player.color });
      events.push({ t: 'msg', text: `${player.name} saiu da sala` });
      console.log(`- ${player.name} desconectou`);
    }
  };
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

server.listen(PORT, '0.0.0.0', () => {
  console.log('\n  === PIXEL PISTOLAS ===\n');
  console.log(`  Você:     http://localhost:${PORT}`);
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (/vethernet|wsl|virtualbox|vmware|hyper-v|loopback/i.test(name)) continue;
    for (const a of list || [])
      if (a.family === 'IPv4' && !a.internal) console.log(`  Amigos:   http://${a.address}:${PORT}   (${name})`);
  }
  console.log('\n  Ctrl+C para encerrar.\n');
});
