(() => {
const G = window.GAME;
const {audioInit,noise,tone,sfxShot,sfxHit,sfxKill}=AudioJogo;
const { MAP, TILE, B, STEP } = G;
const W = 640, H = 384;            // resolução interna (pixel art)
const INTERP_MS = 50;              // atraso mínimo de interpolação dos OUTROS jogadores (LAN)
const INTERP_MAX = 200;            // teto: com rede oscilando o atraso cresce até aqui (mais suave, mas mostra mais o passado)
const SNAP_MS = 1000 / 30;         // o servidor manda um estado a cada 2 passos de 1/60 s
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
// Resolução: o mundo continua 640x384, mas o canvas tem R vezes mais pixels
// (2x ou 3x conforme a tela) -> texto, personagens e efeitos bem mais nítidos.
let R = 2, mapDirty = true;
const mapDirtyCells = new Set();    // ids de tiles de parede que mudaram (redesenho parcial; mapDirty = completo)
cv.width = W * R; cv.height = H * R;
ctx.imageSmoothingEnabled = false;

// ---------- rede / estado ----------
let ws = null, myId = 0, joinedName = null, connected = false;
let latest = { p: [], b: [] };     // último estado recebido (HUD, placar)
const snaps = [];                  // buffer de estados para interpolação
let clockOffset = null;            // relógio do servidor - relógio local
// atraso de interpolação adaptativo: quanto os estados chegam atrasados em relação ao mais rápido (últimos ~3 s).
// Precisa cobrir um intervalo entre estados + o atraso extra, senão o boneco dos outros para e depois pula.
let interpMs = INTERP_MS;
const lateness = [];
// predição do meu boneco
let pred = null;                   // {x, y, jump, jcd}
let pending = [];                  // comandos enviados ainda não confirmados
let seq = 0, acc = 0;
const smooth = { x: 0, y: 0 };     // correção visual suave
let ping = 0, pingShown = 0;

const recoil = new Map();
const particles = [], feed = [];
const effects = [];
const threats = new Map();
let throwQueued = false;
let knifeQueued = false, knifeHeld = false, knifeReadyAt = 0;   // knifeHeld: motosserra corta enquanto F fica apertado
const slashes = new Map();   // id -> golpe de faca em andamento (animação)
let weaponAction = 0;
let dashUntil = 0, dashDirection = 0;
const moveMask = B.U | B.D | B.L | B.R;
const keys = {}; const mouse = { x: W / 2, y: H / 2 };
let aimHeld = false, fireHeld = false, showBoard = false, shake = 0;

// ---------- escala ----------
// TELA CHEIA: o canvas ocupa 100% da janela.
// Mundo: escala "cobrir" (sem faixas pretas), cortando no máximo CROP unidades de cada borda
// (só a parede externa). HUD: escala "caber", sempre inteiro na tela.
const CROP = 14;
const VIEW = { k: 2, ox: 0, oy: 0, hk: 2, hx: 0, hy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = Math.max(1, Math.round(innerWidth * dpr)), ch = Math.max(1, Math.round(innerHeight * dpr));
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const contain = Math.min(cw / W, ch / H);
  const k = Math.max(contain, Math.min(Math.max(cw / W, ch / H), cw / (W - 2 * CROP), ch / (H - 2 * CROP)));
  VIEW.k = k; VIEW.ox = (cw - W * k) / 2; VIEW.oy = (ch - H * k) / 2;
  VIEW.hk = contain; VIEW.hx = (cw - W * contain) / 2; VIEW.hy = (ch - H * contain) / 2;
  const nr = Math.max(2, Math.min(4, Math.ceil(k)));   // nitidez do mapa pré-desenhado
  if (nr !== R) { R = nr; mapDirty = true; }
}
addEventListener('resize', resize); resize();

// ---------- login ----------
const loginEl = document.getElementById('login'), errEl = document.getElementById('err');
const nameEl = document.getElementById('name');
try { nameEl.value = localStorage.getItem('pp_name') || ''; } catch {}
// ---------- salas (menu em rooms.js) ----------
let roomChoice = null, leaving = false;
function goFullscreen() {
  try { if (!document.fullscreenElement) document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch {}
}
function enterRoom(name, choice) {
  roomChoice = choice;
  errEl.textContent = '';
  audioInit();
  goFullscreen();                      // tela cheia de verdade; ESC sai
  connect(name);
}
function exitRoom() {
  const wasIn = connected;
  NET.send({t:'quit'});
  joinedName = null; connected = false; roomChoice = null;
  if (ws) { ws.onclose = null; try { ws.close(); } catch {} ws = null; }
  rooms.leave.open && rooms.leave.close();
  if (wasIn) {                         // saiu da sala: recarrega limpo e abre a lista de salas
    leaving = true;
    sessionStorage.setItem('pp_browse', '1');
    location.reload();
  }
}
const rooms = roomMenu(enterRoom, exitRoom);
// ESC (ou sair da tela cheia) durante o jogo: pergunta se quer sair da sala
function askLeave() {
  if (!connected || rooms.waiting.open || rooms.leave.open) return;
  releaseAll();
  rooms.leave.showModal();
}
addEventListener('keydown', e => { if (e.code === 'Escape' && connected && !rooms.leave.open) { e.preventDefault(); askLeave(); } });
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) askLeave(); });
document.getElementById('continueGame').addEventListener('click', goFullscreen);

// Qualquer erro no navegador de um jogador aparece na janela do servidor (para diagnóstico)
function reportError(msg) {
  try { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ t: 'err', msg: String(msg).slice(0, 300) })); } catch {}
}
addEventListener('error', e => reportError(`${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`));
addEventListener('unhandledrejection', e => reportError(e.reason && e.reason.stack || e.reason));

// identifica esta aba: ao reconectar, o servidor troca a conexão velha pela nova (sem boneco duplicado)
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
let TOKEN = sessionStorage.getItem('pp_token') || newToken();
sessionStorage.setItem('pp_token', TOKEN);

function connect(name) {
  if (ws) { ws.onclose = null; try { ws.close(); } catch {} }
  let sock;
  try { sock = ws = new WebSocket(`ws://${location.host}`); }
  catch { setTimeout(() => connect(name), 1000); return; }
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name, token: TOKEN, room: roomChoice || undefined, ...(window.SKINS ? SKINS.current() : {}) }));
  ws.onmessage = ev => {
    if (sock !== ws) return;           // mensagem atrasada de uma conexão antiga desta aba
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    try { handleMsg(m, name); } catch (err) { reportError(err && err.stack || err); }
  };
  ws.onclose = () => {
    connected = false; releaseKeysLocal();
    if (joinedName) setTimeout(() => connect(joinedName), 1000);   // reconexão automática
    else if (roomChoice) rooms.error('Não foi possível conectar ao servidor. Confira o endereço e o firewall.');
  };
}
// canal para a camada visual enviar votos/emotes
window.NET = { send: o => { if (!(ws && ws.readyState === 1 && connected)) return false; ws.send(JSON.stringify(o)); return true; } };
// troca de mapa ao vivo (nova partida): mesmo mapa em cliente e servidor, para a predição bater
function applyMap(i) {
  if (i === undefined || i === G.mapIndex) return;
  openings = new Map();
  G.loadMap(i); mapDirty = true;
  pred = null; pending = [];
  fx('mapChanged');
}
function handleMsg(m, name) {
  // outra aba com o mesmo token (aba duplicada copia o sessionStorage) entrou no nosso lugar:
  // esta aba vira outro jogador em vez de as duas se derrubarem para sempre
  if (m.t === 'replaced') { TOKEN = newToken(); try { sessionStorage.setItem('pp_token', TOKEN); } catch {} return; }
  if (m.t === 'lobby') {
    myId=m.me;
    roomChoice={mode:'resume', name:m.name, game:m.game};
    if (m.waiting) {
      recoil.clear();
      releaseKeysLocal(); pred=null; pending=[]; snaps.length=0;
      latest={p:[],b:[]}; cv.style.display='none';
      particles.length=feed.length=effects.length=0; if (window.Queda) Queda.limpa();
      slashes.clear(); threats.clear(); knifeReadyAt=0;
      fx('mapChanged');
      tut('reset');                    // partida nova = Faísca nova: o tutorial avisa de novo
    } else cv.style.display='block';
    rooms.lobby(m);
  }
  else if(m.t==='pause') { releaseKeysLocal(); latest.paused=true; }
  else if (m.t === 'state') onState(m);
  else if (m.t === 'pong') { const r = performance.now() - m.ts; ping = ping ? ping * 0.7 + r * 0.3 : r; }
  else if (m.t === 'roomError') {           // sala fechou, nome em uso etc.: volta ao menu de salas
    joinedName = null; roomChoice = null;
    if (ws) ws.onclose = null;
    rooms.error(m.text);
  }
  else if (m.t === 'welcome') {
    // servidor reiniciado com versão nova: recarrega a página e volta sozinho para a sala
    const prev = sessionStorage.getItem('pp_build');
    sessionStorage.setItem('pp_build', m.build);
    if (prev && prev !== m.build) {
      sessionStorage.setItem('pp_autojoin', name);
      if (m.room) sessionStorage.setItem('pp_room', JSON.stringify({ name: m.room.name, game: m.room.game }));
      location.reload(); return;
    }
    // reconexões voltam para a MESMA sala pelo nome (recria se ela tiver fechado nesse meio-tempo)
    if (m.room) { roomChoice = { mode: 'resume', name: m.room.name, game: m.room.game }; rooms.welcome(m.room.name); }
    myId = m.id; joinedName = name; connected = true;
    applyMap(m.map);
    pred = null; pending = []; snaps.length = 0; clockOffset = null; lateness.length = 0; interpMs = INTERP_MS;
    loginEl.style.display = 'none'; cv.style.display = 'block'; errEl.textContent = '';
    if (m.name && m.name !== name) feed.push({ t: 'msg', text: `nome já em uso: você é ${m.name}`, life: 6 });
  }
}
function releaseKeysLocal() { for (const k in keys) keys[k] = false; aimHeld = fireHeld = showBoard = throwQueued = knifeQueued = knifeHeld = false; weaponAction = dashUntil = dashDirection = 0; }
{ // depois de recarregar por versão nova, entra de novo automaticamente
  const auto = sessionStorage.getItem('pp_autojoin');
  const room = sessionStorage.getItem('pp_room');
  sessionStorage.removeItem('pp_room');
  let saved = null;
  try { saved = room && JSON.parse(room); } catch { saved = { name: room }; }   // versão antiga guardava só o nome
  if (saved && typeof saved !== 'object') saved = { name: String(saved) };
  if (auto) { sessionStorage.removeItem('pp_autojoin'); roomChoice = saved ? { mode: 'resume', name: saved.name, game: saved.game } : null; setTimeout(() => connect(auto), 0); }
}
setInterval(() => { if (connected && ws.readyState === 1) ws.send(JSON.stringify({ t: 'ping', ts: performance.now() })); }, 1000);

let openings = new Map();
function syncWalls(rows) {
  if (!rows.length && !openings.size) return;
  const next = new Map(rows);
  function change(id, broken) {
    G.setBroken(id, broken);
    mapDirtyCells.add(id);
    const x = (id % G.MAP_W + 0.5) * TILE, y = (Math.floor(id / G.MAP_W) + 0.5) * TILE;
    for (let i = 0; i < 10; i++) particles.push(part(x, y, broken ? '#b39ac8' : '#ffe5aa', broken ? 130 : 45));
    if (window.Impacto) {                // parede abrindo: lascas na cor do lugar e poeira; voltando: poeira fina
      const cols = typeof Cenario !== 'undefined' ? Cenario.dust(G) : undefined;
      if (broken) { Impacto.chips(x, y, { n: 10, cols, speed: 70, up: 60 }); Impacto.smoke(x, y, { n: 5, size: 3.2, col: '150,138,150', spread: 6 }); }
      else Impacto.smoke(x, y + 4, { n: 3, size: 2.2, col: '200,190,170', rise: 6 });
    }
  }
  for (const id of openings.keys()) if (!next.has(id)) change(id, false);
  for (const id of next.keys()) if (!openings.has(id)) change(id, true);
  openings = next;
}

let lastWallSound = 0;
function onState(m) {
  applyMap(m.map);
  G.setClima(m.cl);                 // física do clima (caos) e poças da bexiga iguais às do servidor antes de prever
  G.setPuddles((m.pd || []).map(d => [d[0], d[1], d[2]]));
  syncWalls(m.walls || []);
  const now = performance.now();
  // estimativa do relógio do servidor (o pacote mais rápido é o mais confiável)
  const off = m.ts - now;
  if (clockOffset === null || off > clockOffset) clockOffset = off;
  else clockOffset += (off - clockOffset) * 0.01;
  lateness.push(clockOffset - off);
  if (lateness.length > 90) lateness.shift();
  const late = lateness.slice().sort((a, b) => a - b)[Math.floor(lateness.length * 0.9)];
  const want = Math.max(INTERP_MS, Math.min(INTERP_MAX, SNAP_MS + late + 5));
  interpMs += (want - interpMs) * (want > interpMs ? 0.15 : 0.01);   // sobe rápido, desce devagar (sem solavanco)

  const pm = new Map(); for (const p of m.p) pm.set(p.id, p);
  const bm = new Map(); for (const b of m.b) bm.set(b[0], b);
  snaps.push({ ts: m.ts, p: pm, b: bm });
  // guarda ~2,6 s de estados: a interpolação usa os últimos; a câmera de abate repete os 2 s antes da morte
  while (snaps.length > 2 && snaps[0].ts < m.ts - 2600) snaps.shift();
  while (snaps.length > 240) snaps.shift();
  hearMovement(AudioJogo.context, latest, m, myId);
  latest = m;

  // reconciliação: parte da posição oficial e reaplica os comandos ainda não confirmados
  const sp = pm.get(myId);
  if (sp && sp.al) {
    const base = { x: sp.x, y: sp.y, jump: sp.j, jcd: sp.jc, dc: sp.dc, hv: sp.hv || 0, vx: sp.vx || 0, vy: sp.vy || 0, kx: sp.kx || 0, ky: sp.ky || 0 };
    pending = pending.filter(c => c[0] > m.q);
    for (const c of pending) G.step(base, c[1], STEP);
    if (pred) {
      const dx = pred.x - base.x, dy = pred.y - base.y;
      if (dx * dx + dy * dy < 40 * 40) { smooth.x += dx; smooth.y += dy; } else { smooth.x = smooth.y = 0; }
    }
    pred = base;
  } else { pred = null; pending = []; smooth.x = smooth.y = dashUntil = dashDirection = 0; }

  tut('onState', m, myId);
  for (const e of m.e) {
    // partida nova no mesmo mapa (fim do treino): limpa sangue, marcas, partículas e o feed de abates
    if (e.t === 'matchstart') { if (window.Impacto) Impacto.clear(); particles.length = effects.length = 0; feed.length = 0; poseMem.clear(); fx('mapChanged'); }
    fx('onEvent', e, myId, latest);
    if (window.Queda) Queda.onEvent(e);
    tut('onEvent', e, myId);
    if (e.t === 'shot') {
      recoil.set(e.id, { t: performance.now(), gun: e.gun || 0 });   // coice e clarão na ponta da arma
      if (window.Impacto && !Painel.prefs.lightFx) Impacto.smoke(e.x, e.y, { n: 1, size: 1.1, rise: 8, life: 0.45, spread: 1, col: '190,184,200' });
      { const self = meLatest(); sfxShot(e.id === myId ? 1 : 0.45, e.gun, self && e.id !== myId ? (e.x - self.x) / 110 : 0); }
    } else if (e.t === 'incoming') {
      if (!(window.Som && Som.play('aviso-caixa'))) tone(420, 800, 0.23, 0.06, 'triangle');
    } else if (e.t === 'land' || e.t === 'equip') {
      const gun = G.itemOf(e.gun);
      for (let i = 0; i < 16; i++) particles.push(part(e.x, e.y, gun.color, 95));
      if (e.t === 'land') { const self = meLatest(); if (!(window.Som && Som.play('caixa-pousa', { pan: self ? (e.x - self.x) / 120 : 0, vol: self ? Math.max(0.3, 1 - Math.hypot(e.x - self.x, e.y - self.y) / 400) : 1 }))) noise(0.19, 0.28, 650); if (window.Impacto) Impacto.smoke(e.x, e.y + 5, { n: 6, size: 2.6, rise: 4, spread: 8, col: '196,180,150' }); }
      else {
        effects.push({ ...e, label: gun.name, color: gun.color, life: 0.85 });
        if (e.id === myId && !(window.Som && Som.play('equipar'))) tone(440, 990, 0.16, 0.09);
      }
    } else if (e.t === 'dash') {
      for (let i = 0; i < 25; i++) {
        const f = i / 25;
        particles.push(part(e.x + (e.endX - e.x) * f, e.y + (e.endY - e.y) * f, i % 2 ? '#91ffff' : '#fff', 32));
      }
      if (e.id === myId && !(window.Som && Som.play('dash'))) noise(0.2, 0.23, 1600);
    } else if (e.t === 'slash') {
      if (e.w === 2) for (let i = 0; i < 2; i++)   // motosserra: serragem e fumaça
        particles.push(part(e.x + Math.cos(e.a) * 16, e.y + Math.sin(e.a) * 16, i ? '#c9b48a' : '#6b6478', 40));
      if (e.id !== myId) {
        startSlash(e.id, e.w || 0);
        const self = meLatest();
        if (self) actionSound(AudioJogo.context, BLADE_CUES[e.w || 0], (e.x - self.x) / 90,
          Math.max(0, 0.8 - Math.hypot(e.x - self.x, e.y - self.y) / 200));
      }
    } else if (e.t === 'broke') {                  // lâmina da caixa acabou: volta a faca
      const item = G.BLADES[e.bl] || G.KNIFE, self = meLatest();
      effects.push({ ...e, label: item.name + ' QUEBROU', color: '#c9d3df', life: 1 });
      for (let i = 0; i < 10; i++) particles.push(part(e.x, e.y, i % 2 ? item.color : '#fff', 70));
      if (self) actionSound(AudioJogo.context, 'broke', (e.x - self.x) / 90, e.id === myId ? 1 : 0.5);
    } else if (e.t === 'shield') {
      effects.push({ ...e, label: 'ESCUDO +' + G.SHIELD, color: '#72edff', life: 0.85 });
      if (e.id === myId && !(window.Som && Som.play('escudo'))) tone(260, 1050, 0.35, 0.09, 'triangle');
    } else if (e.t === 'throw') {
      const self = meLatest();
      if (self) actionSound(AudioJogo.context, 'armed', (e.x - self.x) / 115,
        Math.max(0.12, 1 - Math.hypot(e.x - self.x, e.y - self.y) / 300));
    } else if (e.t === 'blast') {
      effects.push({ ...e, life: 0.28 });
      noise(0.5, 0.65, 1300); tone(130, 32, 0.36, 0.24, 'triangle');
      for (let i = 0; i < 48; i++) particles.push(part(e.x, e.y, i % 2 ? '#ff7832' : '#fff490', 260));
      if (window.Impacto) {                // explosão: fumaça escura subindo, faíscas e lascas do chão
        Impacto.smoke(e.x, e.y, { n: 10, size: 5, rise: 14, life: 1.3, spread: 12, col: '62,54,62', dark: 1 });
        Impacto.smoke(e.x, e.y, { n: 4, size: 3.5, rise: 20, life: 0.5, spread: 6, col: '255,150,60' });
        Impacto.spark(e.x, e.y, { n: 16, speed: 170, col: '255,170,70', life: 0.4 });
        Impacto.chips(e.x, e.y, { n: 10, cols: typeof Cenario !== 'undefined' ? Cenario.dust(G) : undefined, speed: 90, up: 80 });
      }
    } else if (e.t === 'pickup') {
      const color = e.boost ? '#ffcd50' : '#62fdb1';
      effects.push({ ...e, color, label: e.boost ? 'TIRO RÁPIDO' : '+' + e.amount, life: 0.85 });
      for (let i = 0; i < 15; i++) particles.push(part(e.x, e.y, color, 90));
      if (e.id === myId && !(window.Som && Som.play(e.boost ? 'raio' : 'cura'))) tone(450, 1300, 0.25, 0.12, 'triangle');
    } else if (e.t === 'spark') {
      for (let i = 0; i < 5; i++) particles.push(part(e.x, e.y, e.slap ? '#ff9cc8' : '#f9d76b', 40));
      if (!e.slap && window.Som) {         // bala batendo na parede perto de mim (no máximo ~12 por segundo)
        const self = meLatest(), d = self ? Math.hypot(e.x - self.x, e.y - self.y) : 999, nowMs = performance.now();
        if (d < 220 && nowMs - lastWallSound > 80) { lastWallSound = nowMs; Som.play('parede', { pan: (e.x - self.x) / 110, vol: Math.max(0.15, 1 - d / 220) * 0.8, far: d / 300 }); }
      }
      if (window.Impacto && !e.slap) {     // bala na parede: faíscas, lasquinhas e um fio de fumaça
        Impacto.spark(e.x, e.y, { n: 5, speed: 85 });
        Impacto.chips(e.x, e.y, { n: 2, cols: typeof Cenario !== 'undefined' ? Cenario.dust(G) : undefined, speed: 35, up: 30 });
        Impacto.smoke(e.x, e.y, { n: 1, size: 1.4, rise: 9, life: 0.55, spread: 1 });
      }
      const self = meLatest();
      if (e.slap && self) actionSound(AudioJogo.context, 'tlec', (e.x - self.x) / 90, Math.max(0, 0.9 - Math.hypot(e.x - self.x, e.y - self.y) / 260));
    } else if (e.t === 'splash') {         // bexiga estourou
      for (let i = 0; i < 18; i++) particles.push(part(e.x, e.y, i % 3 ? '#7fd8ff' : '#e2f7ff', 90));
      const self = meLatest(), d = self ? Math.hypot(e.x - self.x, e.y - self.y) : 0;
      const vol = Math.max(0.15, 1 - d / 300);
      if (!(window.Som && Som.play('splash', { vol, pan: self ? (e.x - self.x) / 120 : 0 }))) { noise(0.22, 0.3 * vol, 700); tone(700, 140, 0.16, 0.06 * vol, 'sine'); }
      if (e.ids && e.ids.includes(myId)) shake = Math.max(shake, 3);
    } else if (e.t === 'apagou') {         // fogo apagado pela água: tsss e vapor
      if (window.Impacto) Impacto.smoke(e.x, e.y - 6, { n: 6, size: 2.4, rise: 22, life: 0.7, spread: 5, col: '225,235,245' });
      const self = meLatest(), d = self ? Math.hypot(e.x - self.x, e.y - self.y) : 0;
      if (window.Som) Som.play('apagou', { vol: Math.max(0.1, 1 - d / 260), pan: self ? (e.x - self.x) / 120 : 0 });
    } else if (e.t === 'hit' && e.bn) {    // queimadura: só brasas e o número; sem tranco, sangue nem som de tiro
      for (let i = 0; i < 3; i++) particles.push(part(e.x, e.y - 6, i % 2 ? '#ff7a1a' : '#ffd84a', 35));
      if (Painel.prefs.numbers && e.owner === myId && e.id !== myId) effects.push({ ...e, label: '-' + e.amount, color: '#ffb03c', life: 0.5 });
    } else if (e.t === 'hit') {
      if (e.id === myId && Number.isFinite(e.angle))
        threats.set(e.owner, { angle: e.angle, blast: e.blast, life: 1.05 });
      if (Painel.prefs.numbers && e.owner === myId && e.id !== myId) effects.push({ ...e, label: '-' + e.amount, color: '#ffb48c', life: 0.6 });
      for (let i = 0; i < 8; i++) particles.push(part(e.x, e.y, e.w === 11 ? (i % 2 ? '#ff7a1a' : '#ffd84a') : '#c0392b', 60));
      if (e.w === 10) {                     // chinelada
        const self = meLatest();
        if (window.Impacto) Impacto.word(e.x, e.y, 'PLAFT!', '#ff5fa2');
        else effects.push({ ...e, label: 'PLAFT!', color: '#ff5fa2', life: 0.7 });
        if (self) actionSound(AudioJogo.context, 'plaft', (e.x - self.x) / 90, e.id === myId || e.owner === myId ? 1 : Math.max(0, 0.8 - Math.hypot(e.x - self.x, e.y - self.y) / 220));
      }
      if (e.knife && e.bl === 2) {          // motosserra: o motor já faz o barulho; só respinga
        for (let i = 0; i < 6; i++) particles.push(part(e.x, e.y, i % 3 ? '#e0283c' : '#7a0f1c', 130));
      } else if (e.knife) {
        const self = meLatest(), near = e.id === myId || e.owner === myId;
        for (let i = 0; i < 10; i++) particles.push(part(e.x, e.y, i % 3 ? '#e0283c' : '#fff', 110));
        if (window.Impacto) Impacto.spark(e.x, e.y, { n: 4, speed: 70, col: '235,245,255' });
        if (self) actionSound(AudioJogo.context, 'stab', near ? 0 : (e.x - self.x) / 90,
          near ? 1 : Math.max(0, 0.8 - Math.hypot(e.x - self.x, e.y - self.y) / 200));
        if (e.owner === myId) shake = Math.max(shake, 2);
      }
      if (e.sh) {                          // escudo segurou: TONG!
        const self = meLatest();
        for (let i = 0; i < 6; i++) particles.push(part(e.x, e.y, i % 2 ? '#9df6ff' : '#fff', 90));
        if (window.Impacto) { Impacto.word(e.x, e.y, 'TONG!', '#9df6ff'); Impacto.spark(e.x, e.y, { n: 8, speed: 110, col: '157,246,255' }); }
        if (self) actionSound(AudioJogo.context, 'tong', (e.x - self.x) / 90, e.id === myId || e.owner === myId ? 0.9 : Math.max(0, 0.6 - Math.hypot(e.x - self.x, e.y - self.y) / 250));
      }
      if (e.id === myId) { shake = 4; sfxHit(); }
    } else if (e.t === 'kill') {
      for (let i = 0; i < 24; i++) particles.push(part(e.x, e.y, i % 2 ? '#c0392b' : e.vc, 90));
      const self = meLatest();
      if (self && e.vid === myId) kc('start', e, latest, snaps, mapLayer, myId, G);
      feed.push({ ...e, life: 5 });
      if (e.slept) feed.push({ t: 'msg', text: `${e.victim} dormiu no ponto  zzz`, life: 5, color: '#bfd4ff' });
      if(feed.length>6) feed.splice(0,feed.length-6);
      if (e.vid === myId && window.Som) Som.play('morte');      // morri: só o som da morte
      else sfxKill(e.kid === myId);
    } else if (e.t === 'msg') {
      feed.push({ t: 'msg', text: e.text, life: 4 });
    } else if (e.t === 'flag') {
      const color = G.TEAMS[e.team].color, flag = 'bandeira ' + teamName(e.team);
      const text = { take: `${e.name} pegou a ${flag}`, drop: `${e.name} largou a ${flag}`,
        capture: `${e.name} capturou a ${flag}!`,
        return: e.name ? `${e.name} devolveu a ${flag}` : `a ${flag} voltou para a base` }[e.act];
      feed.push({ t: 'msg', text, life: 5, color });
      for (let i = 0; i < (e.act === 'capture' ? 40 : 12); i++) particles.push(part(e.x, e.y, i % 2 ? color : '#fff', e.act === 'capture' ? 170 : 70));
      if (window.Som) Som.play({ take: 'bandeira-pega', capture: 'bandeira-captura', return: 'bandeira-volta' }[e.act] || 'bandeira-cai');
      else if (e.act === 'take') { tone(520, 780, 0.12, 0.08, 'triangle'); setTimeout(() => tone(780, 1040, 0.12, 0.08, 'triangle'), 90); }
      else if (e.act === 'capture') [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, f * 1.01, 0.16, 0.08, 'square'), i * 95));
      else if (e.act === 'return') tone(880, 440, 0.2, 0.07, 'triangle');
      else noise(0.15, 0.2, 900);
    } else if (e.t === 'round') {
      if (e.act === 'go') { if (!(window.Som && Som.play('rodada-go'))) tone(660, 1320, 0.25, 0.1, 'square'); feed.push({ t: 'msg', text: `RODADA ${e.n} • VALENDO!`, life: 4, color: '#ffe18b' }); }
      else if (e.act === 'end') {
        const text = e.team < 0 ? `rodada ${e.n} empatada` : `rodada ${e.n}: time ${teamName(e.team)}` + (e.timeUp ? ' (mais vida)' : '');
        feed.push({ t: 'msg', text, life: 5, color: e.team < 0 ? '#e8e3d3' : G.TEAMS[e.team].color });
        if (!(window.Som && Som.play('rodada-fim', { empate: e.team < 0 }))) tone(e.team < 0 ? 300 : 520, e.team < 0 ? 200 : 1040, 0.3, 0.09, 'triangle');
      }
    }
  }
  while (feed.length > 5) feed.shift();
  // com a aba em segundo plano não há quadros para gastar os efeitos: teto para não crescer sem fim
  if (particles.length > 800) particles.splice(0, particles.length - 800);
  if (effects.length > 200) effects.splice(0, effects.length - 200);
  fx('trim');
}
// ---------- modo de jogo (dados extras do servidor em latest.md) ----------
const mode = () => latest.md || {};
const teamColor = p => (p && (p.tm === 0 || p.tm === 1) ? G.TEAMS[p.tm].color : null);
const teamName = t => (G.TEAMS[t] ? G.TEAMS[t].name : '?');

// alterna o lado do corte a cada golpe (direita->esquerda, esquerda->direita); w = lâmina (0 faca)
const BLADE_CUES = ['slash', 'whip', 'saw', 'sword'];
function startSlash(id, w = 0) {
  const old = slashes.get(id);
  slashes.set(id, { life: G.BLADES[w].anim, w, side: old && old.life > -0.4 ? -old.side : 1 });
}
function part(x, y, c, sp) {
  const a = Math.random() * Math.PI * 2, s = Math.random() * sp;
  return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, c, life: 0.3 + Math.random() * 0.4 };
}

// ---------- entrada ----------
// teclas pela posição física: funciona com Caps Lock, Shift e qualquer layout de teclado
const KEYMAP = { KeyW: 'w', ArrowUp: 'w', KeyS: 's', ArrowDown: 's', KeyA: 'a', ArrowLeft: 'a',
  KeyD: 'd', ArrowRight: 'd', Space: ' ', KeyR: 'r', KeyG: 'g', Tab: 'tab' };
addEventListener('keydown', e => {
  if (!connected || document.querySelector('dialog[open]')) return;
  if(e.code==='KeyM' && !e.repeat) document.getElementById('radar').click();
  if(e.code==='KeyN' && !e.repeat) Painel.toggleMute();
  if (e.code === 'KeyE' || e.code === 'KeyQ') {
    if (!e.repeat && meLatest()?.al) weaponAction = e.code === 'KeyE' ? B.TAKE : B.SWAP;
    return;
  }
  if (e.code === 'KeyF') {
    if (!e.repeat && meLatest()?.al) knifeQueued = knifeHeld = true;
    return;
  }
  if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
    if (!e.repeat && meLatest()?.al) {
      dashUntil = performance.now() + 150;
      dashDirection = currentBits() & moveMask;
    }
    return;
  }
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();             // impede rolagem da página / troca de foco
  keys[k] = true;
  if (dashUntil && !dashDirection) dashDirection = currentBits() & moveMask;
  if (k === 'g' && !e.repeat && meLatest()?.al) throwQueued = true;
  if (k === 'tab') showBoard = true;
});
addEventListener('keyup', e => {
  if (e.code === 'KeyF') knifeHeld = false;
  const k = KEYMAP[e.code];
  if (!k) return;
  keys[k] = false;
  if (k === 'tab') showBoard = false;
});
function releaseAll() {
  releaseKeysLocal();
  // avisa o servidor na hora (com a aba em segundo plano não há quadros para enviar)
  // com a mira atual (ângulo 0 virava a arma para a direita nos outros) e entrando na predição
  if (!connected || !ws || ws.readyState !== 1) return;
  const me = myRenderPos(), cmd = [++seq, 0, Math.round(Math.atan2(mouse.y - me.y, mouse.x - me.x) * 1000) / 1000];
  if (pred) { G.step(pred, 0, STEP); pending.push(cmd); }
  ws.send(JSON.stringify({ t: 'in', c: [cmd] }));
}
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
// Mouse na janela INTEIRA: clicar fora da arena não abre menu do navegador
// nem perde o controle — mira e tiro continuam funcionando.
const inGame = () => cv.style.display === 'block' && !document.querySelector('dialog[open]');
const block = e => { if (inGame()) e.preventDefault(); };
document.addEventListener('contextmenu', block);   // menu do botão direito
document.addEventListener('dragstart', block);     // arrastar imagem/texto
document.addEventListener('selectstart', block);   // selecionar texto
addEventListener('auxclick', block);               // botão do meio
addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect();
  if (!r.width) return;
  // posição em pixels do canvas -> coordenadas do mundo (e do HUD, para cliques em menus)
  mouse.sx = (e.clientX - r.left) * cv.width / r.width;
  mouse.sy = (e.clientY - r.top) * cv.height / r.height;
  mouse.x = Math.max(0, Math.min(W - 1, (mouse.sx - VIEW.ox) / VIEW.k));
  mouse.y = Math.max(0, Math.min(H - 1, (mouse.sy - VIEW.oy) / VIEW.k));
});
addEventListener('mousedown', e => {
  if (!inGame()) return;
  if (e.button === (Painel.prefs.reverse?2:0)) aimHeld = true;
  if (e.button === (Painel.prefs.reverse?0:2)) fireHeld = true;
  if (e.button === 1 && meLatest()?.al) knifeQueued = knifeHeld = true;
  e.preventDefault();
});
addEventListener('mouseup', e => {
  if (e.button === (Painel.prefs.reverse?2:0)) aimHeld = false;
  if (e.button === (Painel.prefs.reverse?0:2)) fireHeld = false;
  if (e.button === 1) knifeHeld = false;
  if (e.button === 3 || e.button === 4) block(e);  // botões laterais (voltar/avançar)
});
// pergunta antes de fechar/recarregar a aba sem querer no meio da partida
addEventListener('beforeunload', e => {
  if (connected && !leaving && !sessionStorage.getItem('pp_autojoin')) { e.preventDefault(); e.returnValue = ''; }
});

function currentBits() {
  return (keys.w ? B.U : 0) | (keys.s ? B.D : 0) | (keys.a ? B.L : 0) | (keys.d ? B.R : 0) |
    (fireHeld ? B.FIRE : 0) | (aimHeld ? B.AIM : 0) | (keys[' '] ? B.JUMP : 0) | (keys.r ? B.RELOAD : 0);
}

// gera comandos em passos fixos de 1/60 s, aplica localmente (predição) e envia em lote
function processInput(dt) {
  if (!connected || ws.readyState !== 1 || rooms.waiting.open || latest.paused) return;
  // tela de resultado: o servidor ignora comandos (não acumula predição nem anima faca/pulo à toa)
  if (latest.res) { acc = 0; pending.length = 0; knifeQueued = throwQueued = false; return; }
  acc = Math.min(acc + dt, 0.25);
  const out = [];
  while (acc >= STEP) {
    acc -= STEP;
    let bits = currentBits() | weaponAction;
    weaponAction = 0;
    if (dashUntil && performance.now() > dashUntil) dashUntil = dashDirection = 0;
    if (dashUntil && pred && Math.round(pred.dc / STEP) <= 1 && ((bits & moveMask) || dashDirection)) {
      if (!(bits & moveMask)) bits |= dashDirection;
      bits |= B.DASH;
      dashUntil = dashDirection = 0;
    }
    const me = myRenderPos();
    const a = Math.round(Math.atan2(mouse.y - me.y, mouse.x - me.x) * 1000) / 1000;
    const cmd = [++seq, bits, a];
    if (throwQueued) {
      cmd[1] |= B.THROW;
      cmd.push(Math.hypot(mouse.x - me.x, mouse.y - me.y));
      throwQueued = false;
    }
    const bladeId = meLatest()?.bl || 0, blade = G.BLADES[bladeId];
    if (knifeQueued || (knifeHeld && blade.hold)) {
      knifeQueued = false;
      const now = performance.now();
      if (pred && now >= knifeReadyAt) {
        cmd[1] |= B.KNIFE;
        knifeReadyAt = now + blade.cd * 1000 + (blade.hold ? 20 : 40);   // folga: não anima golpe que o servidor recusaria
        startSlash(myId, bladeId);              // resposta imediata; o servidor confirma o acerto
        actionSound(AudioJogo.context, BLADE_CUES[bladeId]);
      }
    }
    if (pred) { if (G.step(pred, bits, STEP) && !(window.Som && Som.play('pulo'))) tone(180, 420, 0.12, 0.07); pending.push(cmd); }
    out.push(cmd);
  }
  if (pending.length > 180) pending.splice(0, pending.length - 180);
  if (out.length) ws.send(JSON.stringify({ t: 'in', c: out }));
}

function myRenderPos() {
  if (pred) return { x: pred.x + smooth.x, y: pred.y + smooth.y };
  const p = latest.p.find(p => p.id === myId);
  return p ? { x: p.x, y: p.y } : { x: W / 2, y: H / 2 };
}
// HUD por cima do próprio boneco (nasceu num canto): o texto fica transparente para não esconder o jogador
function hudFade(x0, y0, x1, y1) {
  if (!connected || !meLatest()) return 1;
  const me = myRenderPos(), hx = v => (v * VIEW.k + VIEW.ox - VIEW.hx) / VIEW.hk, hy = v => (v * VIEW.k + VIEW.oy - VIEW.hy) / VIEW.hk;
  const l = hx(me.x - 8), r = hx(me.x + 8), t = hy(me.y - 24), b = hy(me.y + 5);
  return r > x0 && l < x1 && b > y0 && t < y1 ? 0.3 : 1;
}
window.hudFade = hudFade;            // a caixa da Faísca (tutorial.js) usa também
function meLatest() { return latest.p.find(p => p.id === myId); }
// ganchos da camada visual (visuals.js) — um erro lá nunca derruba o jogo
// câmera de abate (killcam.js) e tutorial (tutorial.js): um erro neles também não derruba o jogo
function safe(name, fn, ...args) {
  try { const o = window[name]; if (o && o[fn]) o[fn](...args); }
  catch (err) { if (!safe[name]) { safe[name] = 1; reportError(name + '.' + fn + ': ' + (err && err.stack || err)); } }
}
const kc = (fn, ...args) => safe('Killcam', fn, ...args);
const tut = (fn, ...args) => safe('Tutorial', fn, ...args);
function fx(fn, ...args) {
  try { if (window.FX && window.FX[fn]) window.FX[fn](...args); }
  catch (err) { if (!fx.err) { fx.err = 1; reportError('FX.' + fn + ': ' + (err && err.stack || err)); } }
}
function fxInfo(view) {
  const b = currentBits();
  const mouseHud = { x: ((mouse.sx || 0) - VIEW.hx) / VIEW.hk, y: ((mouse.sy || 0) - VIEW.hy) / VIEW.hk };
  return { view, latest, myId, mouse, mouseHud, me: myRenderPos(), myJz: pred ? G.jumpHeight(pred.jump) : 0,
    myMoving: !!(b & (B.U | B.D | B.L | B.R)) };
}

// ---------- mapa pré-renderizado ----------
const rnd = HD2D.ruido;
const mapLayer = document.createElement('canvas');
function paintMap(g) {                 // camadas do mapa (tiles, decoração e tema); o clip de quem chama limita onde pinta
  for (let ty = 0; ty < MAP.length; ty++) for (let tx = 0; tx < MAP[0].length; tx++) {
    const x = tx * TILE, y = ty * TILE;
    if (MAP[ty][tx] === '#') {
      g.fillStyle = '#4a4063'; g.fillRect(x, y, TILE, TILE);
      g.fillStyle = '#5e5280'; g.fillRect(x, y, TILE, 3);
      g.fillStyle = '#2b2540'; g.fillRect(x, y + TILE - 3, TILE, 3);
      g.fillStyle = '#3c3454';
      g.fillRect(x, y + 8, TILE, 1);
      g.fillRect(x + ((ty % 2) ? 4 : 11), y + 3, 1, 5);
      g.fillRect(x + ((ty % 2) ? 11 : 4), y + 9, 1, 4);
    } else {
      const v = rnd(tx, ty);
      // faixas de rua definidas pelo mapa (pares [primeira, última] linha/coluna)
      const row = G.LANES.rows.find(([a, b]) => ty >= a && ty <= b), col = G.LANES.cols.find(([a, b]) => tx >= a && tx <= b);
      g.fillStyle = row || col ? '#304447' : (tx + ty) % 2 ? '#233e3b' : '#203936';
      g.fillRect(x, y, TILE, TILE);
      g.fillStyle = '#486261';
      if (row) { if (ty === row[0]) g.fillRect(x + 4, y + 1, 8, 1); if (ty === row[1]) g.fillRect(x + 4, y + 14, 8, 1); }
      if (col) { if (tx === col[0]) g.fillRect(x + 1, y + 4, 1, 8); if (tx === col[1]) g.fillRect(x + 14, y + 4, 1, 8); }
      g.fillStyle = '#324635';
      for (let i = 0; i < 3; i++) g.fillRect(x + Math.floor(rnd(tx + i, ty * 3) * 15), y + Math.floor(rnd(tx * 7, ty + i) * 15), 1, 1);
      if (v > 0.9) { g.fillStyle = '#3f5a3d'; g.fillRect(x + 6, y + 7, 1, 2); g.fillRect(x + 8, y + 6, 1, 3); g.fillRect(x + 10, y + 8, 1, 1); }
      if (ty > 0 && MAP[ty - 1][tx] === '#') { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y, TILE, 4); }
    }
  }
  fx('decorateMap', g);
  Ambiente.build(g,G);
  if (typeof Cenario !== 'undefined') Cenario.finish(g, G);   // HD-2D: sombras projetadas, luz nas paredes, grão do chão
}
function buildMap() {
  mapDirty = false; mapDirtyCells.clear();
  mapLayer.width = W * R; mapLayer.height = H * R;
  const g = mapLayer.getContext('2d');
  g.setTransform(R, 0, 0, R, 0, 0); g.imageSmoothingEnabled = false;
  paintMap(g);
}
// Redesenha só a região suja (tiles alterados + vizinhos + objetos que os cobrem), recortando o
// canvas. Fora da região o desenho antigo fica intacto; a chamada completa continua sendo o fallback.
function buildMapCells() {
  const mw = G.MAP_W, mh = G.MAP_H;
  let x0 = mw, y0 = mh, x1 = 0, y1 = 0;
  const include = (a, b, c, d) => {
    if (a < x0) x0 = a; if (b < y0) y0 = b;
    if (c > x1) x1 = c; if (d > y1) y1 = d;
  };
  const props = G.MAPS[G.mapIndex].props || [];
  for (const id of mapDirtyCells) {
    const tx = id % mw, ty = Math.floor(id / mw);
    if (!(tx >= 0 && ty >= 0 && tx < mw && ty < mh)) { mapDirtyCells.clear(); mapDirty = true; return; }
    // célula, vizinhas (sombra/oclusão e decoração olham os lados) e objetos do tema que a contêm
    let ax = tx - 1, ay = ty - 1, bx = tx + 2, by = ty + 2;
    for (const [i, j, w, h] of props)
      if (tx >= i && tx < i + w && ty >= j && ty < j + h) {
        // objetos do tema podem passar um pouco do canto (roda gigante, sombra): margem de 2 tiles
        if (i - 2 < ax) ax = i - 2; if (j - 2 < ay) ay = j - 2;
        if (i + w + 2 > bx) bx = i + w + 2; if (j + h + 2 > by) by = j + h + 2;
      }
    include(Math.max(0, ax), Math.max(0, ay), Math.min(mw, bx), Math.min(mh, by));
  }
  mapDirtyCells.clear();
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return;
  // região grande demais (ou camada fora do tamanho esperado): redesenho completo
  if (mapLayer.width !== W * R || mapLayer.height !== H * R || w * h > mw * mh * 0.45) { mapDirty = true; return; }
  const g = mapLayer.getContext('2d');
  g.save();
  g.setTransform(R, 0, 0, R, 0, 0); g.imageSmoothingEnabled = false;
  g.globalAlpha = 1; g.lineWidth = 1;
  g.beginPath(); g.rect(x0 * TILE, y0 * TILE, w * TILE, h * TILE); g.clip();
  g.clearRect(x0 * TILE, y0 * TILE, w * TILE, h * TILE);
  paintMap(g);
  g.restore();
}

// ---------- desenho ----------
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

function laserLen(x, y, a) {
  for (let d = 10; d < 500; d += 2) {
    if (G.isWall(x + Math.cos(a) * d, y + Math.sin(a) * d)) return d;
  }
  return 500;
}

// Estado só visual por jogador: altura anterior (subindo/caindo), recarga do dash anterior e o rastro do dash.
const poseMem = new Map();     // id -> {jz, dc, x, y, dash: {x, y, life} | null}
function drawPlayer(p, t) {
  const isMe = p.id === myId;
  let x = p.x, y = p.y, jz = p.jz, a = p.a, aiming = p.m, moving = p.mv;
  if (isMe && pred) {
    const r = myRenderPos(); x = r.x; y = r.y; jz = G.jumpHeight(pred.jump);
    a = Math.atan2(mouse.y - y, mouse.x - x); aiming = aimHeld;
    const b = currentBits(); moving = !!(b & (B.U | B.D | B.L | B.R));
  }
  const px = Math.round(x), py = Math.round(y);
  // pose: subindo/caindo, dash (a recarga acabou de encher) e para onde a mira aponta
  const mem = poseMem.get(p.id) || { jz: 0, dc: 0, x, y, dash: null };
  const dc = isMe && pred ? pred.dc || 0 : p.dc || 0;
  if (dc > mem.dc + 1 && Math.hypot(x - mem.x, y - mem.y) > 3) mem.dash = { x: mem.x, y: mem.y, t0: t, life: 0.22 };
  if (mem.dash) { mem.dash.life = 0.22 - (t - mem.dash.t0); if (mem.dash.life <= 0) mem.dash = null; }
  const rising = jz >= mem.jz - 0.01, dashing = !!mem.dash;
  if (mem.jz > 0.5 && jz <= 0.5) mem.land = t;                     // acabou de cair: amortece por um instante
  mem.vx = (mem.vx || 0) * 0.8 + (x - mem.x) * 0.2;
  mem.back = Math.abs(mem.vx) > 0.15 && mem.vx < 0 !== Math.cos(a) < 0;   // corre para trás em relação à mira
  mem.jz = jz; mem.dc = dc; mem.x = x; mem.y = y;
  poseMem.set(p.id, mem);
  const look = Math.sin(a) < -0.6 ? -1 : Math.sin(a) > 0.6 ? 1 : 0;
  const emote = window.FX && FX.activeEmote ? FX.activeEmote(p.id) : undefined;
  if (!p.al) {
    mem.rl = null;
    if (window.Queda && Queda.jogador(ctx, p, x, y, t, teamColor(p) || '')) return;
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(px - 6, py + 2, 12, 3);
    ctx.fillStyle = shade(teamColor(p) || p.c, 0.5); ctx.fillRect(px - 6, py - 1, 12, 4);
    return;
  }
  if (window.Queda) Queda.vivo(p.id);
  if (p.ip) ctx.globalAlpha = 0.65 + 0.1 * Math.sin(t * 4);
  else if (p.sp > 0) {
    ctx.save();
    ctx.translate(px, py - 2 - jz);
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = '#64dfff35'; ctx.fill();
    ctx.strokeStyle = '#66d8ff60'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 13, -Math.PI / 2, Math.PI * (2 * p.sp / G.PROTECTION - .5));
    ctx.lineWidth = 2; ctx.strokeStyle = '#9df6ff'; ctx.stroke();
    ctx.restore();
  }
  const flip = Math.cos(a) < 0;
  if (p.shield) {
    ctx.beginPath(); ctx.arc(px, py - 2 - jz, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#37daff26'; ctx.fill();
    ctx.strokeStyle = '#72edff'; ctx.lineWidth = 1; ctx.stroke();
  }

  if (aiming) {
    ctx.strokeStyle = isMe ? 'rgba(255,60,60,.55)' : 'rgba(255,60,60,.25)';
    ctx.lineWidth = 1; ctx.beginPath();
    const len = laserLen(x, y, a);
    ctx.moveTo(x + Math.cos(a) * 9, y + Math.sin(a) * 9);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke();
  }
  const tc = teamColor(p);
  if (tc) {                              // anel do time no chão: contorno escuro + anel grosso (destaca também na areia e com daltonismo)
    ctx.beginPath(); ctx.ellipse(px, py + 6, 7.5, 3.4, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(10,7,18,.85)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = tc; ctx.lineWidth = 1.6; ctx.stroke();
  }
  // sombra oval no chão: encolhe e clareia durante o pulo
  if (window.HD2D) HD2D.shadow(ctx, px, py + 6.5, 5.5, jz);
  else { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(px - 5, py + 5, 10, 2); }
  const bob = window.FX && FX.bobOf ? FX.bobOf(p.id, t) : 0;   // dancinha (emote)
  const [ex, ey] = window.Queda ? Queda.tranco(p.id, t) : [0, 0];   // empurrão do tiro
  ctx.save(); ctx.translate(ex, ey - Math.round(jz + bob));
  const step = jz ? 1 : moving ? (Math.floor(t * 8) % 2) : 0;
  // personagem personalizado (skins.js); se faltar, usa o boneco simples antigo
  const flashT = window.FX && FX.flashOf ? FX.flashOf(p.id) : 0;
  const pose = { moving, back: mem.back, t, jz, rising, land: t - mem.land < 0.11, dash: dashing, dor: !!window.Queda && Queda.dor(p.id, t), look, emote, emoteT: window.FX && FX.emoteT ? FX.emoteT(p.id) : 0, flip, team: teamColor(p), fio: typeof Temas !== 'undefined' ? Temas.fio(G.MAPS[G.mapIndex].theme) : 0 };
  // rastro do dash: cópias translúcidas entre o ponto de partida e o de chegada
  if (mem.dash && window.SKINS) {
    const ga = ctx.globalAlpha;
    for (let i = 1; i <= 3; i++) {
      const f = i / 4;
      ctx.globalAlpha = ga * (0.1 + 0.1 * i) * (mem.dash.life / 0.22);
      SKINS.draw(ctx, p, Math.round(mem.dash.x + (px - mem.dash.x) * f), Math.round(mem.dash.y + (py - mem.dash.y) * f), { ...pose, flash: 0, fio: 0 });
    }
    ctx.globalAlpha = ga;
  }
  if (!(window.SKINS && SKINS.draw(ctx, p, px, py, { ...pose, flash: flashT }))) {
    ctx.fillStyle = '#222';
    ctx.fillRect(px - 3, py + 3, 2, 3 - step); ctx.fillRect(px + 1, py + 3, 2, 2 + step);
    ctx.fillStyle = shade(p.c, 0.6); ctx.fillRect(px - 4, py - 3, 8, 7);
    ctx.fillStyle = p.c; ctx.fillRect(px - 4, py - 3, 7, 6);
    ctx.fillStyle = '#f2c79a'; ctx.fillRect(px - 3, py - 8, 6, 5);
    ctx.fillStyle = shade(p.c, 0.45); ctx.fillRect(px - 3, py - 9, 6, 2);
    ctx.fillStyle = '#111'; ctx.fillRect(px + (flip ? -2 : 1), py - 6, 1, 1);
  }
  if (p.bl) drawBackBlade(p, px, py, flip);
  const carried = (mode().fl || []).findIndex(f => f[2] === p.id);
  if (carried >= 0) drawFlag(px - 6, py + 2, G.TEAMS[carried].color, t);
  const slash = slashes.get(p.id);
  if (slash && slash.life > 0) { drawSlash(px, py, a, slash, p); drawTag(p, px, py, isMe); ctx.restore(); ctx.globalAlpha = 1; return; }
  ctx.save(); ctx.translate(px, py); ctx.rotate(a); if (flip) ctx.scale(1, -1);
  const tiro = recoil.get(p.id), desdeTiro = tiro ? performance.now() - tiro.t : 999;
  if (tiro) {
    const kick = Math.max(0, 1 - desdeTiro / 115), forca = window.Arsenal ? Arsenal.RECUO[tiro.gun] || 2 : 2;
    if (!kick) recoil.delete(p.id);
    else if (!Painel.prefs.lightFx) { ctx.translate(-kick * forca, 0); ctx.rotate(-kick * forca * 0.085); }
  }
  // recarga da pistola: o servidor só diz que está recarregando; o andamento é contado aqui
  const recarrega = p.rl && !p.gun && !p.kf && window.Arsenal;
  if (!recarrega) mem.rl = null; else if (mem.rl == null) mem.rl = t;
  const rec = recarrega ? Arsenal.recarga(Math.min(1, (t - mem.rl) / G.RELOAD_TIME)) : null;
  if (rec) { ctx.translate(rec.dx, rec.dy); ctx.rotate(rec.giro); }
  // Braço: manga na cor da roupa e mão no tom de pele do personagem (skins.js, em subpixels com luz)
  const hand = window.SKINS && SKINS.tone ? SKINS.tone(p) : '#d5a47d';
  if (window.SKINS && SKINS.arm) SKINS.arm(ctx, teamColor(p) || p.c || '#888888', hand, flip, p);
  else {
    ctx.fillStyle = '#352c31'; ctx.fillRect(-1, -2, 7, 4);
    ctx.fillStyle = shade(p.c || '#888888', 0.8); ctx.fillRect(0, -1, 3, 2);
    ctx.fillStyle = hand; ctx.fillRect(3, -1, 3, 2);
  }
  if (window.Arsenal) {                  // arma/faca HD-2D (arsenal.js); a luz continua vindo de cima com a mira para a esquerda
    if (rec) Arsenal.pente(ctx, rec.pente, hand);
    if (p.kf) Arsenal.blade(ctx, 'faca', 5, flip); else Arsenal.hand(ctx, p.gun || 0, flip);
    if (tiro && !p.kf) Arsenal.clarao(ctx, tiro.gun, desdeTiro / 1000, flip, Painel.prefs.lightFx);
  } else if (p.kf) {
    ctx.fillStyle = '#281d1c'; ctx.fillRect(5, -2, 4, 4);
    ctx.fillStyle = '#805539'; ctx.fillRect(5, -1, 3, 2);
    ctx.fillStyle = '#555865'; ctx.fillRect(8, -3, 1, 5);
    ctx.fillStyle = '#8f9dad'; ctx.fillRect(9, -2, 5, 3);
    ctx.fillStyle = '#edf5fa'; ctx.fillRect(9, -2, 4, 1);
    ctx.fillStyle = '#d1dce5'; ctx.fillRect(14, -2, 1, 2);
  } else {
    const gun = p.gun || 0, len = [6,8,6,11,7,10,6,9,7,8,5,9,8,4][gun] || 6;
    const metal = gun && G.GUNS[gun] ? G.GUNS[gun].color : '#777777';
    ctx.fillStyle = '#181922'; ctx.fillRect(4, -3, len, 4); ctx.fillRect(5, 0, 3, 3);
    ctx.fillStyle = metal; ctx.fillRect(4, -2, len, 2);
    ctx.fillStyle = shade(metal, 1.35); ctx.fillRect(5, -2, Math.max(1, len - 3), 1);
    ctx.fillStyle = shade(metal, 0.6); ctx.fillRect(5, 0, 2, 2); ctx.fillRect(4 + len - 1, -2, 1, 2);
    ctx.fillStyle = '#d7bd85'; ctx.fillRect(7, -1, 1, 1);
    if (gun === 7) { ctx.fillStyle = '#272630'; ctx.fillRect(10, -6, 1, 10); ctx.fillStyle = '#ad9c82'; ctx.fillRect(10, -5, 1, 2); }
    if (gun === 8) { ctx.fillStyle = '#272630'; ctx.fillRect(4, 1, 7, 2); ctx.fillStyle = metal; ctx.fillRect(5, 1, 5, 1); }
    if (gun === 9) { ctx.fillStyle = '#272630'; ctx.fillRect(8, -4, 3, 5); ctx.fillStyle = metal; ctx.fillRect(9, -3, 2, 3); }
    if (gun === 5) { ctx.fillStyle = '#272630'; ctx.fillRect(7, 0, 3, 4); ctx.fillStyle = metal; ctx.fillRect(8, 1, 1, 2); }
    if (gun === 3) { ctx.fillStyle = '#272630'; ctx.fillRect(6, -5, 4, 2); ctx.fillStyle = '#a8bac1'; ctx.fillRect(7, -4, 2, 1); }
    if (gun === 2) { ctx.fillStyle = '#272630'; ctx.fillRect(8, 0, 2, 3); }
    if (gun === 10) {                     // chinelo na mão (por cima do "cano")
      ctx.fillStyle = '#5a1838'; ctx.fillRect(4, -3, 7, 5);
      ctx.fillStyle = '#ff5fa2'; ctx.fillRect(5, -2, 5, 3);
      ctx.fillStyle = '#fff'; ctx.fillRect(7, -3, 1, 2); ctx.fillRect(9, -3, 1, 2);
    }
    if (gun === 11) {                     // tanque de gás + bico com chama-piloto
      ctx.fillStyle = '#2a0f0c'; ctx.fillRect(4, 0, 5, 5); ctx.fillStyle = '#c8321e'; ctx.fillRect(5, 1, 3, 3);
      ctx.fillStyle = Math.sin(performance.now() / 50) > 0 ? '#ffd84a' : '#4fa8ff'; ctx.fillRect(13, -2, 1, 1);
    }
    if (gun === 12) {                     // cano grosso + tambor
      ctx.fillStyle = '#272630'; ctx.fillRect(4, -4, 8, 6); ctx.fillStyle = metal; ctx.fillRect(5, -3, 6, 4);
      ctx.fillStyle = '#1d2a12'; ctx.fillRect(6, 1, 4, 3);
    }
    if (gun === 13) {                     // bexiga d'água na mão
      ctx.fillStyle = '#1d5a7a'; ctx.fillRect(6, -4, 7, 7); ctx.fillRect(4, -1, 2, 1);
      ctx.fillStyle = '#4fc3ff'; ctx.fillRect(7, -3, 5, 5);
      ctx.fillStyle = '#c8efff'; ctx.fillRect(8, -2, 2, 1);
    }
  }
  ctx.restore();
  drawTag(p, px, py, isMe);
  ctx.restore();
  ctx.globalAlpha = 1;
}
function drawTag(p, px, py, isMe) {
  // chapéu roubável: o balde vai na cabeça e o nome e a vida sobem para caber
  const hat = latest.hat && latest.hat[2] === p.id && p.al;
  // o sprite HD-2D é 3 pixels mais alto que o antigo: balde, nome e vida sobem junto
  if (hat) fx('drawBucket', ctx, px, py - 7);
  py -= (hat ? 8 : 0) + 3;
  ctx.font = 'bold 8px "Courier New", monospace'; ctx.textAlign = 'center';
  ctx.fillStyle = '#000'; ctx.fillText(p.n, px + 1, py - 15);
  ctx.fillStyle = isMe ? '#f1c40f' : teamColor(p) || '#fff'; ctx.fillText(p.n, px, py - 16);
  const hpf = p.hp / (mode().hp || G.MAX_HP);       // fração: com "vida baixa" (50) cheio continua verde
  const hpc = window.Hud ? Hud.hpColor(hpf, performance.now() / 1000) : hpf > 0.5 ? '#36d3c0' : hpf > 0.25 ? '#fff35a' : '#f2661c';
  if (window.Hud) { Hud.bar(ctx, px - 8, py - 13, 16, 2 + 2 / 3, hpf, hpc); return; }
  ctx.fillStyle = '#000'; ctx.fillRect(px - 8, py - 13, 16, 3);
  ctx.fillStyle = hpc;
  ctx.fillRect(px - 7, py - 12, Math.ceil(14 * hpf), 1);
}
// Bandeira com tecido ondulando; (x, y) é o pé do mastro.
function drawFlag(x, y, color, t) {
  ctx.fillStyle = '#1a1424'; ctx.fillRect(x - 1, y - 15, 3, 16);
  ctx.fillStyle = '#e8e3d3'; ctx.fillRect(x, y - 15, 1, 16);
  for (let i = 0; i < 8; i++) {
    const off = Math.round(Math.sin(t * 8 - i * 0.7) * (i / 8) * 1.6);
    ctx.fillStyle = i === 7 ? shade(color, 0.7) : color;
    ctx.fillRect(x + 1 + i, y - 15 + off, 1, 6);
    ctx.fillStyle = shade(color, 0.55); ctx.fillRect(x + 1 + i, y - 10 + off, 1, 1);
  }
}
function drawBases(t) {
  const fl = mode().fl;
  if (!fl || !G.BASES) return;
  G.BASES.forEach(([tx, ty], team) => {
    const x = tx * TILE + 8, y = ty * TILE + 8, color = G.TEAMS[team].color;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = color + '22'; ctx.beginPath(); ctx.arc(0, 0, G.FLAG.capture, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color; ctx.setLineDash([3, 3]); ctx.lineDashOffset = t * 6; ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = shade(color, 0.5); ctx.fillRect(-5, 3, 10, 3);
    ctx.restore();
    if (!fl[team][3]) txt('BASE', x, y + 14, color, 'center');
  });
  fl.forEach(([x, y, carrier, home, back], team) => {
    if (carrier) return;
    drawFlag(x, y + 4, G.TEAMS[team].color, t);
    if (!home) txt(back + 's', x + 4, y - 15, '#fff', 'center');
  });
}
// Golpe da lâmina atual: faca e espada giram de um lado ao outro da mira deixando um rastro em leque;
// o chicote estica e estala na ponta; a motosserra fica tremendo à frente.
function drawSlash(px, py, a, s, p) {
  const w = s.w || 0, { arc, anim, reach } = G.BLADES[w];
  const f = 1 - s.life / anim, ease = 1 - (1 - f) ** 3;
  const skin = p && window.SKINS && SKINS.tone ? SKINS.tone(p) : '#f2c79a';
  if (w === 1) {                                     // chicote
    const len = 8 + (reach - 6) * Math.sin(Math.min(1, f * 1.25) * Math.PI / 2), bend = s.side * 9 * (1 - f);
    const ex = px + Math.cos(a) * len, ey = py + Math.sin(a) * len;
    const cx = px + Math.cos(a) * len * 0.5 - Math.sin(a) * bend, cy = py + Math.sin(a) * len * 0.5 + Math.cos(a) * bend;
    ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + Math.cos(a) * 6, py + Math.sin(a) * 6); ctx.quadraticCurveTo(cx, cy, ex, ey); ctx.stroke();
    ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 1; ctx.stroke();
    if (f > 0.55 && f < 0.9) {                       // estalo
      ctx.fillStyle = '#fff6c8';
      ctx.fillRect(Math.round(ex) - 3, Math.round(ey), 7, 1); ctx.fillRect(Math.round(ex), Math.round(ey) - 3, 1, 7);
    }
    ctx.save(); ctx.translate(px, py); ctx.rotate(a);
    ctx.fillStyle = skin; ctx.fillRect(3, -1, 3, 2);
    if (window.Arsenal) Arsenal.blade(ctx, 'chicote', 4, Math.cos(a) < 0);
    else { ctx.fillStyle = '#5a3a22'; ctx.fillRect(5, -1, 4, 2); }
    ctx.restore();
    return;
  }
  if (w === 2) {                                     // motosserra
    const j = Math.random() < 0.5 ? 1 : 0;
    ctx.save(); ctx.translate(px, py + j * 0.5); ctx.rotate(a + (Math.random() - 0.5) * 0.08);
    drawSaw(3, Math.cos(a) < 0);
    ctx.restore();
    return;
  }
  const start = a - s.side * arc, swing = a - s.side * arc * (1 - 2 * ease);
  const r = reach + 2, sword = w === 3, tint = sword ? '200,225,255' : '235,245,255';
  // rastro: fatias finas do início do corte até a lâmina, mais fortes perto dela
  const slices = sword ? 10 : 7;
  for (let i = 0; i < slices; i++) {
    const k0 = i / slices, k1 = (i + 1) / slices;
    const a0 = start + (swing - start) * k0, a1 = start + (swing - start) * k1;
    ctx.beginPath();
    ctx.arc(px, py, r, Math.min(a0, a1), Math.max(a0, a1));
    ctx.arc(px, py, r - (sword ? 9 : 5) - 3 * k1, Math.max(a0, a1), Math.min(a0, a1), true);
    ctx.closePath();
    ctx.fillStyle = `rgba(${tint},${(0.08 + 0.5 * k1) * (1 - f * 0.7)})`;
    ctx.fill();
  }
  ctx.beginPath(); ctx.arc(px, py, r, Math.min(start, swing), Math.max(start, swing));
  ctx.strokeStyle = `rgba(255,255,255,${0.9 - f * 0.6})`; ctx.lineWidth = 1; ctx.stroke();
  // braço + lâmina
  ctx.save(); ctx.translate(px, py); ctx.rotate(swing);
  ctx.fillStyle = skin; ctx.fillRect(3, -1, 3, 2);
  if (sword) drawSword(5, Math.cos(swing) < 0);
  else if (window.Arsenal) Arsenal.blade(ctx, 'faca', 6, Math.cos(swing) < 0);
  else {
    ctx.fillStyle = '#5a3a22'; ctx.fillRect(6, -1, 3, 2);         // cabo
    ctx.fillStyle = '#2b2b33'; ctx.fillRect(9, -2, 1, 4);         // guarda
    ctx.fillStyle = '#c9d3df'; ctx.fillRect(10, -1, 7, 2);        // lâmina
    ctx.fillStyle = '#ffffff'; ctx.fillRect(10, -1, 6, 1);        // fio brilhando
    ctx.fillStyle = '#c9d3df'; ctx.fillRect(17, 0, 1, 1);         // ponta
  }
  ctx.restore();
}
// espada longa deitada no eixo x a partir de x0 (cabo, guarda dourada, lâmina comprida)
function drawSword(x0, flip = false) {
  if (window.Arsenal) return Arsenal.blade(ctx, 'espada', x0, flip);
  ctx.fillStyle = '#3b2a4a'; ctx.fillRect(x0, -1, 4, 2);
  ctx.fillStyle = '#e6b84a'; ctx.fillRect(x0 + 4, -3, 2, 6);
  ctx.fillStyle = '#7f93b3'; ctx.fillRect(x0 + 6, -1, 22, 3);
  ctx.fillStyle = '#e6f0ff'; ctx.fillRect(x0 + 6, -1, 21, 1);
  ctx.fillStyle = '#b8d4ff'; ctx.fillRect(x0 + 28, 0, 1, 1);
}
// motosserra deitada no eixo x a partir de x0 (motor laranja, sabre com corrente correndo)
function drawSaw(x0, flip = false) {
  if (window.Arsenal) return Arsenal.blade(ctx, 'serra', x0, flip);
  ctx.fillStyle = '#2a1a0c'; ctx.fillRect(x0, -3, 8, 6);
  ctx.fillStyle = '#ff8a1e'; ctx.fillRect(x0 + 1, -2, 6, 4);
  ctx.fillStyle = '#ffd08a'; ctx.fillRect(x0 + 1, -2, 6, 1);
  ctx.fillStyle = '#3d3f4a'; ctx.fillRect(x0 + 8, -2, 12, 4);
  ctx.fillStyle = '#b9c0cc'; ctx.fillRect(x0 + 8, -1, 11, 2);
  const run = Math.floor(performance.now() / 40) % 2;
  ctx.fillStyle = '#1b1c22';
  for (let i = run; i < 12; i += 2) { ctx.fillRect(x0 + 8 + i, -2, 1, 1); ctx.fillRect(x0 + 8 + i, 1, 1, 1); }
}
// lâmina da caixa guardada nas costas (fora do golpe), do lado oposto à mira
function drawBackBlade(p, px, py, flip) {
  const back = flip ? 1 : -1;
  ctx.save(); ctx.translate(px + back * 4, py - 2);
  if (p.bl === 1) {                       // chicote enrolado na cintura
    ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 3, 2.5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#c98a4b'; ctx.lineWidth = 1; ctx.stroke();
  } else if (p.bl === 2) {                // motosserra pendurada
    ctx.rotate(Math.PI / 2 + back * 0.4); ctx.scale(0.6, 0.6); drawSaw(-8);
  } else if (p.bl === 3) {                // espada atravessada nas costas
    ctx.rotate(-Math.PI / 2 + back * 0.5); ctx.scale(0.6, 0.6); drawSword(-12);
  }
  ctx.restore();
}

const txt = (s, x, y, c = '#fff', align = 'left', size = 8) => Texto.sombra(ctx, s, x, y, c, size, align);

let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - lastT) / 1000, 0.1); lastT = now;
  // o feed de abates envelhece sempre, inclusive na tela de resultado (não pode sobrar para a partida nova)
  for (let i = feed.length - 1; i >= 0; i--) { feed[i].life -= dt; if (feed[i].life <= 0) feed.splice(i, 1); }
  processInput(dt);
  const k = Math.exp(-dt * 15); smooth.x *= k; smooth.y *= k;
  if (cv.style.display !== 'block') return;
  if (mapDirty) buildMap();
  else if (mapDirtyCells.size) buildMapCells();
  // fundo (aparece só em telas muito fora do formato, como 4:3)
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#1b1726'; ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.setTransform(VIEW.k, 0, 0, VIEW.k, VIEW.ox, VIEW.oy); ctx.imageSmoothingEnabled = false;
  ctx.lineWidth = 1; ctx.globalAlpha = 1; ctx.setLineDash([]);   // placar/votação não vazam traço grosso para o mundo
  const t = now / 1000;
  const view = interpView(G,snaps,clockOffset,interpMs);
  const info = fxInfo(view);

  ctx.save();
  if(Painel.prefs.lightFx) { shake=0; if(particles.length>35) particles.splice(0,particles.length-35); }
  if (shake > 0) { ctx.translate(Math.round((Math.random() - .5) * shake), Math.round((Math.random() - .5) * shake)); shake = Math.max(0, shake - dt * 20); }
  ctx.drawImage(mapLayer, 0, 0, W, H);
  if (typeof Cenario !== 'undefined') {             // água animada e reflexo de quem pisa nela (Praia)
    const me = myRenderPos();
    const onMap = view.players.map(p => p.id === myId && pred ? { ...p, x: me.x, y: me.y } : p);
    Cenario.water(ctx, G, t, onMap, p => window.SKINS && SKINS.draw(ctx, p, Math.round(p.x), Math.round(p.y), { moving: p.mv, back: poseMem.get(p.id)?.back, t, jz: 0, flip: Math.cos(p.a) < 0, team: teamColor(p) }));
  }
  Ambiente.fauna(ctx,G,view.players,t,dt);
  drawRubble(t);
  drawItems(t);
  drawBases(t);
  fx('under', ctx, dt, t, info);
  drawDrops(t);

  for (const [id, s] of slashes) { s.life -= dt; if (s.life < -1) slashes.delete(id); }
  // caídos no chão primeiro; depois jogadores e zumbis por profundidade (mais embaixo = na frente)
  const ps = view.players.sort((a, b) => (a.al - b.al) || (a.y - b.y));
  for (const p of ps) if (!p.al) drawPlayer(p, t);
  if (window.Queda) Queda.pecas(ctx, t);
  const actors = Painel.enemies(latest.horde?.list, t, dt);
  for (const p of ps) if (p.al) actors.push({ y: p.id === myId && pred ? myRenderPos().y : p.y, draw: () => drawPlayer(p, t) });
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) a.draw(ctx);
  drawEffects(dt);

  ctx.fillStyle = '#fff6a8';
  for (const [bx, by, gun, id = 0] of view.bullets) drawBullet(Math.round(bx), Math.round(by), gun, id, t);
  for (let i = particles.length - 1; i >= 0; i--) {
    const q = particles[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.9; q.vy *= 0.9;
    ctx.fillStyle = q.c; ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1);
    if (q.life <= 0) particles.splice(i, 1);
  }
  if (window.Impacto) Impacto.draw(ctx, dt, Painel.prefs.lightFx);
  fx('over', ctx, dt, t, info);
  kc('world', ctx, dt, view, meLatest());
  drawThreats(dt);
  ctx.restore();

  ctx.setTransform(VIEW.hk, 0, 0, VIEW.hk, VIEW.hx, VIEW.hy);      // HUD sempre inteiro na tela
  if(!latest.res || !connected) drawHUD(dt);
  if (!latest.res) { kc('hud', ctx, dt, t); tut('hud', ctx, dt, t); } else kc('stop');
  if(!showBoard) Painel.radar(ctx,G,latest,meLatest());
  if(latest.paused) txt('Aguardando reconexão • até 15 s',320,192,'#ffe18b','center',13);
  fx('screen', ctx, dt, t, info);
  ctx.setTransform(VIEW.k, 0, 0, VIEW.k, VIEW.ox, VIEW.oy);        // mira no mesmo lugar do mouse
  drawCursor();
}

// projéteis: bala comum é um quadradinho; as armas da zoeira têm desenho próprio
function drawBullet(x, y, gun, id, t) {
  if (gun === 10) {                       // chinelo girando
    ctx.save(); ctx.translate(x, y); ctx.rotate(t * 18 + id);
    ctx.fillStyle = '#5a1838'; ctx.fillRect(-4, -2, 8, 4);
    ctx.fillStyle = '#ff5fa2'; ctx.fillRect(-3, -1, 6, 2);
    ctx.fillStyle = '#fff'; ctx.fillRect(-1, -2, 1, 2); ctx.fillRect(1, -2, 1, 2);
    ctx.restore();
  } else if (gun === 11) {                // labareda que tremula
    const k = (id * 37 % 7) / 7, s = 2 + Math.round(k * 2 + Math.sin(t * 30 + id) * 0.8);
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = k > 0.5 ? '#ff5a1a' : '#ff9a2a'; ctx.fillRect(x - s, y - s, s * 2, s * 2);
    ctx.fillStyle = '#ffe36a'; ctx.fillRect(x - 1, y - 1, 2, 2);
    ctx.globalAlpha = 1;
  } else if (gun === 13) {                // bexiga balançando
    const w = Math.round(Math.sin(t * 25 + id) * 0.6);
    ctx.fillStyle = '#1d5a7a'; ctx.fillRect(x - 3, y - 3 + w, 6, 6);
    ctx.fillStyle = '#4fc3ff'; ctx.fillRect(x - 2, y - 2 + w, 4, 4);
    ctx.fillStyle = '#c8efff'; ctx.fillRect(x - 1, y - 2 + w, 1, 1);
  } else if (gun === 12) {                // granada do lança-granadas
    ctx.fillStyle = '#1d2a12'; ctx.fillRect(x - 2, y - 2, 4, 4);
    ctx.fillStyle = '#9bd34a'; ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = '#e8ffc4'; ctx.fillRect(x - 1, y - 1, 1, 1);
  } else {
    ctx.fillStyle = gun ? G.GUNS[gun].color : '#fff6a8';
    ctx.fillRect(x - 1, y - 1, 2, 2);
  }
}

function drawThreats(dt) {
  if (!meLatest()?.al) { threats.clear(); return; }
  const p = myRenderPos();
  for (const [id, hit] of threats) {
    hit.life -= dt;
    if (hit.life <= 0) { threats.delete(id); continue; }
    ctx.save();
    ctx.translate(p.x, p.y - 2);
    ctx.rotate(hit.angle);
    ctx.globalAlpha = Math.min(1, hit.life * 3);
    const color = hit.blast ? '#ffb43d' : '#ff475f';
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 20, -.39, .39); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(32, 0); ctx.lineTo(23, -6);
    ctx.lineTo(25, 0); ctx.lineTo(23, 6); ctx.closePath();
    ctx.strokeStyle = '#270d21'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = color; ctx.fill();
    ctx.restore();
  }
}

function drawRubble(t) {
  if (typeof Cenario !== 'undefined') return Cenario.rubble(ctx, G, openings, t, txt);
  for (const [id, tenths] of openings) {
    const x = id % G.MAP_W * TILE, y = Math.floor(id / G.MAP_W) * TILE;
    ctx.fillStyle = '#18132366'; ctx.fillRect(x, y, TILE, TILE);
    if (tenths <= 30) txt(tenths ? Math.ceil(tenths / 10) : '!', x + 8, y + 11, '#ffe99a', 'center');
  }
}

function drawDrops(t) {
  const me = meLatest();
  for (const [x, y, id, ammo, fall, life, used] of latest.drops || []) {
    const gun = G.itemOf(id);
    const near = !fall && me?.al && Math.hypot(me.x - x, me.y - y) <= G.TAKE_RADIUS;
    ctx.save();
    ctx.translate(x, y);
    const hd = typeof Cenario !== 'undefined' && !used;
    if (!hd && !(used && window.Arsenal)) { ctx.fillStyle = '#0a071899'; ctx.fillRect(-10, 4, 20, 4); }
    ctx.strokeStyle = gun.color;
    ctx.beginPath(); ctx.arc(0, 0, fall ? 15 + 2 * Math.sin(t * 9) : 12, 0, Math.PI * 2);
    ctx.setLineDash([4, 4]); ctx.lineDashOffset = t * 10; ctx.stroke(); ctx.setLineDash([]);
    if (hd && (life > 3 || Math.sin(t * 15) > 0 || fall)) {   // caixa de madeira e paraquedas HD-2D
      if (fall) txt('↓ ' + Math.ceil(fall) + 's', 0, 4, '#fff', 'center');
      Cenario.supply(ctx, 0, 0, gun.color, fall, G.DROP_TIME, t);
    }
    if (fall && !hd) {
      txt('↓ ' + Math.ceil(fall) + 's', 0, 4, '#fff', 'center');
      ctx.translate(Math.round(Math.sin(t * 4) * fall), -Math.round(66 * fall / G.DROP_TIME));
      ctx.strokeStyle = '#fbf2d5'; ctx.beginPath();
      ctx.moveTo(-13, -16); ctx.lineTo(-6, -5); ctx.lineTo(0, -16);
      ctx.lineTo(6, -5); ctx.lineTo(13, -16); ctx.stroke();
      ctx.fillStyle = gun.color;
      ctx.fillRect(-14, -21, 28, 6); ctx.fillRect(-11, -24, 22, 4); ctx.fillRect(-6, -26, 12, 3);
      ctx.fillStyle = '#fff5d8'; ctx.fillRect(-4, -25, 8, 10);
    }
    if (used && window.Arsenal && (life > 3 || Math.sin(t * 15) > 0)) {
      const aid = id < 0 ? ['faca', 'chicote', 'serra0', 'espada'][-id] || 'faca' : id;
      Arsenal.ground(ctx, aid, 0, 0, t);
    } else if (!hd && (life > 3 || Math.sin(t * 15) > 0)) {
      ctx.fillStyle = '#130e23'; ctx.fillRect(-9, -7, 18, 14);
      ctx.fillStyle = gun.color;
      if (used) {
        ctx.fillRect(-6, -3, 13, 3); ctx.fillRect(-5, 0, 3, 4);
      } else {
        ctx.fillRect(-8, -6, 16, 4); ctx.fillRect(-8, -1, 16, 7);
        ctx.fillStyle = '#44304b'; ctx.fillRect(-6, -6, 2, 12); ctx.fillRect(4, -6, 2, 12);
        ctx.fillStyle = '#fff'; ctx.fillRect(-2, -2, 4, 4);
      }
    }
    if (!fall) {
      const label = (near ? '[E] ' : '') + gun.name + (near || used ? ' ' + ammo : '');
      ctx.fillStyle = '#100d20de'; ctx.fillRect(-label.length * 2.5 - 3, 10, label.length * 5 + 6, 11);
      txt(label, 0, 18, near ? '#fff' : gun.color, 'center');
    }
    ctx.restore();
  }
}

function drawItems(t) {
  if (latest.zone) {
    const [x, y, delay, time, progress, holder, points] = latest.zone;
    ctx.save();
    ctx.translate(x, y);
    if (points) {                        // domínio: zona dourada, na cor de quem a segura
      const col = holder || '#ffd45e';
      ctx.beginPath(); ctx.arc(0, 0, G.ZONE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = delay ? '#3a311238' : col + (holder ? '40' : '26'); ctx.fill();
      ctx.strokeStyle = delay ? '#a8975e88' : col; ctx.lineWidth = holder ? 2 : 1;
      ctx.setLineDash([5, 4]); ctx.lineDashOffset = -t * (holder ? 25 : 10); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 1;
      ctx.fillStyle = delay ? '#8a7d55' : col;
      for (let i = 0; i < 5; i++) ctx.fillRect(-1 - i, -6 + i * 2, 3 + 2 * i, 2);   // estrela
      txt(delay ? 'EM ' + delay + 's' : (holder ? '+1/s  ' : '') + time + 's', 0, 16, holder || '#ffe9a6', 'center');
      ctx.restore();
    } else {
    ctx.beginPath(); ctx.arc(0, 0, G.ZONE_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = delay ? '#12394438' : '#25baff30'; ctx.fill();
    ctx.strokeStyle = delay ? '#69b6bf88' : '#62eaff';
    ctx.setLineDash([5, 4]); ctx.lineDashOffset = -t * 10; ctx.stroke();
    if (progress) {
      ctx.setLineDash([]); ctx.lineWidth = 3; ctx.strokeStyle = '#e4fcff';
      ctx.beginPath(); ctx.arc(0, 0, G.ZONE_RADIUS, -Math.PI / 2, Math.PI * (2 * progress - 0.5)); ctx.stroke();
    }
    ctx.fillStyle = delay ? '#6999aa' : '#68eaff';
    for (let i = 0; i < 6; i++) ctx.fillRect(-5 + i, -5, 10 - 2 * i, 6 + i);
    ctx.fillStyle = '#164666'; ctx.fillRect(-3, -3, 6, 2);
    txt(delay ? 'EM ' + delay + 's' : time + 's', 0, 16, '#b6faff', 'center');
    ctx.restore();
    }
  }
  for (const it of latest.items || []) {
    const [x, y, boost, cooldown] = it;
    if (typeof Cenario !== 'undefined') {           // kit de cura e raio HD-2D (sombra, flutuação, brilho)
      Cenario.item(ctx, it, t);
      if (cooldown) txt(cooldown, x, y - 8, '#ced7d5', 'center');
      continue;
    }
    const color = boost ? '#ffcd50' : '#62fdb1';
    ctx.fillStyle = '#0d121dcc'; ctx.fillRect(x - 8, y - 6, 16, 14);
    ctx.fillStyle = cooldown ? '#536168' : color;
    ctx.fillRect(x - 7, y + 6, 14, 1);
    if (cooldown) {
      txt(cooldown, x, y + 3, '#ced7d5', 'center');
      continue;
    }
    const h = y - 2 + Math.round(Math.sin(t * 4));
    ctx.fillStyle = color + '26'; ctx.fillRect(x - 10, h - 9, 20, 18);
    ctx.fillStyle = color;
    if (boost) {
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(x - 1 - Math.floor(i / 2), h - 6 + i, 4, 1);
        ctx.fillRect(x + 2 - i, h + i, 5 - Math.floor(i / 1.3), 1);
      }
      ctx.fillRect(x - 3, h, 7, 1);
    } else {
      ctx.fillRect(x - 6, h - 4, 12, 9);
      ctx.fillStyle = '#125944';
      ctx.fillRect(x - 1, h - 3, 2, 7); ctx.fillRect(x - 4, h - 1, 8, 3);
    }
  }
  for (const [x, y, total, sky] of latest.g || []) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    // chuva de granadas (caos): primeiro ela cai do céu (G.SKY s) sobre o aviso no chão
    const fall = sky ? Math.max(0, total - G.FUSE) : 0, fuse = total - fall;
    if (fall > 0) {
      const h = Math.round(fall / G.SKY * 150), k = 1 - fall / G.SKY;
      ctx.beginPath(); ctx.arc(0, 0, G.BLAST, 0, Math.PI * 2);
      ctx.strokeStyle = Math.floor(total * 8) % 2 ? '#ff7a3d' : '#ff493d'; ctx.setLineDash([2, 5]); ctx.stroke(); ctx.setLineDash([]);
      if (typeof Cenario !== 'undefined') Cenario.grenadeShadow(ctx, 0, -4, h * 0.25);
      else { ctx.fillStyle = `rgba(0,0,0,${0.15 + 0.3 * k})`; ctx.fillRect(-2 - Math.round(k * 3), -1, 4 + Math.round(k * 6), 3); }
      if (window.Arsenal) { ctx.save(); ctx.translate(0, -h); ctx.rotate(total * 9); Arsenal.blade(ctx, 'granada', -2); ctx.restore(); }
      else {
        ctx.fillStyle = '#121222'; ctx.fillRect(-3, -h - 3, 6, 6);
        ctx.fillStyle = '#ed5231'; ctx.fillRect(-2, -h - 2, 4, 4);
        ctx.fillStyle = '#fff'; ctx.fillRect(-1, -h - 6, 2, 2);
      }
      ctx.restore();
      continue;
    }
    const flash = Math.floor(fuse * 12) % 2;
    if (typeof Cenario !== 'undefined') Cenario.grenadeShadow(ctx, 0, 0, 0);
    ctx.beginPath(); ctx.arc(0, 0, G.BLAST, 0, Math.PI * 2);
    ctx.fillStyle = fuse < 0.4 ? '#ff451d35' : '#ff451d12'; ctx.fill();
    ctx.strokeStyle = flash ? '#ffa353' : '#ff493d';
    ctx.setLineDash([4, 4]); ctx.stroke(); ctx.setLineDash([]);
    if (window.Arsenal) {                // granada HD-2D com a luz do pavio piscando
      Arsenal.blade(ctx, 'granada', -2);
      ctx.fillStyle = flash ? 'rgba(255,244,151,.95)' : 'rgba(255,80,50,.9)'; ctx.fillRect(1, -4, 1, 1);
      if (flash) { ctx.fillStyle = 'rgba(255,244,151,.35)'; ctx.fillRect(0, -5, 3, 3); }
    } else {
      ctx.fillStyle = '#121222'; ctx.fillRect(-4, -4, 8, 8);
      ctx.fillStyle = flash ? '#fff497' : '#ed5231'; ctx.fillRect(-3, -3, 6, 6);
      ctx.fillStyle = '#fff'; ctx.fillRect(-1, -5, 4, 2);
    }
    txt(fuse.toFixed(1), 0, -9, '#fff497', 'center');
    ctx.restore();
  }
}

function drawEffects(dt) {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects[i];
    e.life -= dt;
    if (e.life <= 0) { effects.splice(i, 1); continue; }
    if (e.label) {
      txt(e.label, Math.round(e.x), Math.max(9, Math.round(e.y - 36 + e.life * 25)), e.color, 'center', 9);
      continue;
    }
    const fade = e.life / 0.28;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.beginPath(); ctx.arc(e.x, e.y, G.BLAST * (1 - fade ** 3), 0, Math.PI * 2);
    ctx.fillStyle = '#ff842984'; ctx.fill();
    ctx.strokeStyle = '#ffe68c'; ctx.lineWidth = 4 * fade; ctx.stroke();
    ctx.restore();
  }
}

let hpGhost = 1, hudT = 0;
// escala de um sprite em subpixels (1/3 px) no HUD para cada subpixel cair num número inteiro de pixels da tela
const crisp = s => { const k = VIEW.hk || 1, n = Math.max(1, Math.round(k / 3 * s)); return 3 * n / k; };
// cartão do jogador (mockups v2): retrato com o rosto do seu personagem, nome, vida e escudo, no canto de cima
function playerCard(m, md, hpf, hpColor) {
  const x = 2, y = 1, w = 74, h = 33, team = teamColor(m);
  ctx.save();
  ctx.globalAlpha = hudFade(0, 0, x + w + 2, y + h + 2);
  Hud.panel(ctx, x, y, w, h, { accent: team || null, alpha: 0.9 });
  // retrato: fundo com luz em cima, o personagem ampliado e recortado na altura do rosto
  const px = x + 4, py = y + 4, pw = 24, ph = h - 8;
  ctx.fillStyle = Hud.OUT; ctx.fillRect(px - 1, py - 1, pw + 2, ph + 2);
  ctx.fillStyle = '#2a3550'; ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = '#34426a'; ctx.fillRect(px, py, pw, ph / 2);
  ctx.fillStyle = team || m.c || '#67f1c7'; ctx.globalAlpha *= 0.35; ctx.fillRect(px, py + ph - 6, pw, 6); ctx.globalAlpha /= 0.35;
  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
  const sc = crisp(2);
  ctx.translate(px + pw / 2, py + ph / 2 + 5.5 * sc); ctx.scale(sc, sc);
  SKINS.draw(ctx, m, 0, 0, { moving: false, t: 0, jz: 0, flip: false, flash: 0, team: team || '' });
  ctx.restore();
  if (!m.al) { ctx.fillStyle = 'rgba(10,7,18,.6)'; ctx.fillRect(px, py, pw, ph); Hud.icon(ctx, 'caveira', px + pw / 2, py + ph / 2, 1.5); }
  ctx.fillStyle = Hud.GOLD.dk; ctx.fillRect(px, py + ph - 1 / 3, pw, 1 / 3); ctx.fillRect(px + pw - 1 / 3, py, 1 / 3, ph);
  // nome e barras
  const lx = px + pw + 4, bw = x + w - 4 - lx;
  ctx.font = 'bold 7px "Courier New", monospace';
  let name = String(m.n || '');
  while (name.length > 1 && ctx.measureText(name).width > bw) name = name.slice(0, -1);
  if (name !== String(m.n || '')) name = name.slice(0, -1) + '…';
  txt(name, lx, y + 11, team || '#ffe9a8', 'left', 7);
  Hud.icon(ctx, 'vida', lx + 2, y + 17, 2 / 3);
  Hud.bar(ctx, lx + 6, y + 15, bw - 6, 5, hpf, hpColor, { ghost: hpGhost, t: hudT });
  Hud.icon(ctx, 'escudo', lx + 2, y + 25, 2 / 3);
  Hud.bar(ctx, lx + 6, y + 23, bw - 6, 4, (m.shield || 0) / G.SHIELD, '#73dafa');
  ctx.restore();
}
function drawHUD(dt) {
  const m = meLatest();
  let fy = 14;
  for (const f of feed) {
    if (f.t === 'kill') {
      ctx.font = 'bold 8px "Courier New", monospace';
      const tag = f.blast ? 'G' : f.bl ? G.BLADES[f.bl]?.tag : f.knife ? 'F' : G.GUNS[f.w]?.tag;
      // HD-2D: o desenho da arma no meio (granada, lâmina, faca ou a arma do tiro)
      const art = window.Arsenal && window.Hud ? (f.blast && f.w !== 12 ? 'granada' : f.bl ? ['faca', 'chicote', 'serra0', 'espada'][f.bl] || 'faca' : f.knife ? 'faca' : (f.w || 0)) : null;
      const artS = crisp(1), artW = art !== null ? Arsenal.widthOf(art, artS) : 0;
      const mid = art !== null ? '' : tag ? ` [${tag}] ` : '  ▸  ', vw = ctx.measureText(f.victim).width;
      const mw = art !== null ? artW + 8 : ctx.measureText(mid).width;
      const total = ctx.measureText(f.killer).width + mw + vw;
      const mine = f.kid === myId || f.vid === myId;
      if (window.Hud) Hud.panel(ctx, W - total - 12, fy - 9, total + 8, 12, { accent: mine ? '#f1c40f' : null, alpha: 0.82 });
      else { ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(W - total - 12, fy - 8, total + 8, 11); }
      txt(f.victim, W - 8, fy, f.vc, 'right');
      if (art !== null) Arsenal.drawIcon(ctx, art, W - 8 - vw - mw / 2, fy - 3, artS);
      else txt(mid, W - 8 - vw, fy, '#ccc', 'right');
      txt(f.killer, W - 8 - vw - mw, fy, f.kc, 'right');
    } else txt(f.text, W - 8, fy, f.color || '#9a93ad', 'right');
    fy += 14;
  }

  pingShown += (ping - pingShown) * 0.1;
  if (m) {
    const gun = G.GUNS[m.gun || 0], rounds = m.gun ? m.rounds : m.am;
    const hpf = m.hp / (mode().hp || G.MAX_HP);
    const hpColor = window.Hud ? Hud.hpColor(hpf, hudT) : hpf > 0.5 ? '#36d3c0' : hpf > 0.25 ? '#fff35a' : '#f2661c';
    const clock = n => (Math.ceil(n * 10) / 10).toFixed(1) + 's';
    function slot(x, width, label, value, color, progress, ic, ghost = null) {
      if (window.Hud) {                  // HD-2D: moldura, ícone, barra em três tons (com rastro do dano na vida)
        Hud.panel(ctx, x + 1, H - 15, width - 2, 15);
        const lx = ic ? x + 14 : x + 4;
        if (ic) Hud.icon(ctx, ic, x + 8, H - 8, 1);
        Hud.bar(ctx, lx, H - 5, x + width - 4 - lx, 3, progress, color, { ghost, t: hudT });
        txt(label, lx, H - 7, color);
        txt(value, x + width - 4, H - 7, '#f3f7ff', 'right');
        return;
      }
      ctx.fillStyle = '#0a1020f5'; ctx.fillRect(x, H - 16, width, 16);
      ctx.fillStyle = '#283450'; ctx.fillRect(x + 4, H - 4, width - 8, 2);
      ctx.fillStyle = color; ctx.fillRect(x + 4, H - 4, Math.round((width - 8) * progress), 2);
      txt(label, x + 4, H - 6, color);
      txt(value, x + width - 4, H - 6, '#f3f7ff', 'right');
    }
    const reload = !m.gun && m.rl, md = mode();
    hudT += dt;
    // rastro do dano: a parte perdida da vida fica clara e encolhe devagar
    hpGhost = hpf >= hpGhost ? hpf : Math.max(hpf, hpGhost - dt * 0.6);
    if (m.kf) slot(0, 113, 'FACA', '∞', '#c9d3df', 1, 'faca');
    else if (md.id === 'corrida') slot(0, 113, gun.name, '∞', gun.color, 1, 'bala');
    else slot(0, 113, reload ? 'RECARGA' : gun.name, reload ? clock(m.reloadLeft) : rounds + '/' + gun.ammo,
      gun.color, reload ? 1 - m.reloadLeft / G.RELOAD_TIME : rounds / gun.ammo, 'bala');
    slot(114, 79, '+ VIDA', m.hp, hpColor, m.hp / (md.hp || G.MAX_HP), 'vida', hpGhost);
    slot(194, 72, 'ESCUDO', m.shield, '#73dafa', m.shield / G.SHIELD, 'escudo');
    slot(267, 111, '[G] GRANADA', m.gc ? clock(m.gc) : 'PRONTA', '#ffad69', 1 - m.gc / G.GRENADE_CD, 'granada');
    slot(379, 101, '[SHIFT]', m.dc ? clock(m.dc) : 'DASH', '#85f7e2', 1 - m.dc / G.DASH_CD, 'dash');
    slot(481, 80, 'PULO', m.jc ? clock(m.jc) : 'OK', '#caa0ff', 1 - m.jc / G.JUMP_COOLDOWN, 'pulo');
    slot(562, 78, 'PING', Math.round(pingShown) + 'ms', pingShown < 90 ? '#a0b9da' : '#ff887a', 1, 'sinal');
    // cartão da arma na mão (sprite HD-2D) acima do primeiro espaço
    const fadeL = hudFade(0, H - 50, 150, H - 15), fadeR = hudFade(W - 130, H - 54, W, H - 15);
    ctx.globalAlpha = fadeL;
    if (window.Hud && window.Arsenal && m.al) {
      const art = m.kf ? 'faca' : (m.gun || 0), sc = crisp(1.5), aw = Arsenal.widthOf(art, sc), cw = Math.max(30, Math.ceil(aw) + 10), ch = 17;
      Hud.panel(ctx, 1, H - 19 - ch, cw, ch, { accent: m.kf ? '#c9d3df' : gun.color, alpha: 0.88 });
      Arsenal.drawIcon(ctx, art, 1 + cw / 2, H - 19 - ch / 2 + 0.5, sc);
    }
    // ícone à esquerda de um texto alinhado à direita
    const tagIcon = (s, y, ic) => { if (!window.Hud) return; ctx.font = 'bold 8px "Courier New", monospace'; Hud.icon(ctx, ic, W - 8 - ctx.measureText(s).width - 7, y - 3, 1); };
    ctx.globalAlpha = fadeR;
    if (m.al) {
      const blade = G.BLADES[m.bl || 0];
      const s = `[F] ${blade.name}${m.bl ? ' ' + m.bu : ''} ` + (m.kn > 0.15 ? clock(m.kn) : 'OK');
      tagIcon(s, H - 20, 'faca');
      txt(s, W - 8, H - 20, m.kn > 0.15 ? '#7d8aa3' : m.bl ? blade.color : '#e6eefc', 'right');
    }
    if (m.al) { tagIcon('[T] EMOTES', H - 32, 'emote'); txt('[T] EMOTES', W - 8, H - 32, '#9a93ad', 'right'); }
    if (Painel.prefs.mute) { tagIcon('SEM SOM (N)', H - 44, 'som'); txt('SEM SOM (N)', W - 8, H - 44, '#ff887a', 'right'); }
    ctx.globalAlpha = fadeL;
    if (m.special) {
      const art = window.Arsenal && window.Hud && m.al ? Math.max(30, Math.ceil(Arsenal.widthOf(m.kf ? 'faca' : (m.gun || 0), crisp(1.5))) + 10) + 6 : 8;
      txt('[Q] ' + G.GUNS[m.gun ? 0 : m.special].name, art, H - 21, '#fff');
    }
    ctx.globalAlpha = 1;
    if (window.Hud) Hud.panel(ctx, 78, -1, 370, 15);
    else { ctx.fillStyle = '#0a1020ef'; ctx.fillRect(78, 0, 370, 15); }
    txt('ABATES ' + m.k + '    MORTES ' + m.d, 86, 10, '#ffdf88');
    txt((latest.practice ? 'TREINO' : latest.p.length + ' NA SALA') + '   [TAB] PLACAR', 202, 10, '#d2ddf8');
    if (window.Hud && window.SKINS) playerCard(m, md, hpf, hpColor);
    const noBoxes = md.id === 'corrida' || (md.mods || []).some(id => id === 'faca' || id === 'semcaixas');
    if (md.id === 'corrida') txt(`ARMA ${m.sc}/${G.LADDER.length + 1}`, 360, 10, '#ffbd80');
    else if (m.sc !== undefined) txt('PONTOS ' + m.sc, 360, 10, '#ffe18b');
    else if (teamColor(m)) txt('TIME ' + teamName(m.tm), 360, 10, teamColor(m));
    else if (!noBoxes) txt('CAIXA EM ' + latest.nextDrop + 's', 360, 10, '#ffbd80');
    if (m.al && !m.ip && (m.sp || m.boost)) {
      const label = m.sp ? 'PROTEÇÃO  ' + clock(m.sp) : 'TIRO RÁPIDO  ' + m.boost + 's';
      if (window.Hud) Hud.panel(ctx, W / 2 - 51, H - 34, 102, 14, { accent: m.sp ? '#9df6ff' : '#ffcd50' });
      else { ctx.fillStyle = '#0a1020dc'; ctx.fillRect(W / 2 - 51, H - 34, 102, 14); }
      txt(label, W / 2, H - 24, m.sp ? '#9df6ff' : '#ffcd50', 'center');
    }
    if (!m.al && !latest.res) {
      ctx.fillStyle = 'rgba(80,0,0,.35)'; ctx.fillRect(0, 0, W, H);
      if(latest.horde) {
        txt('Você volta na próxima onda',320,174,'#ffe18b','center',12);
      } else if (mode().rd) {                   // eliminação: espera a próxima rodada
        txt('ELIMINADO', W / 2, H / 2 - 6, '#e74c3c', 'center', 20);
        txt('assista aos aliados • você volta na próxima rodada', W / 2, H / 2 + 12, '#fff', 'center', 10);
      } else {
        txt('VOCÊ MORREU', W / 2, H / 2 - 6, '#e74c3c', 'center', 20);
        txt(`renascendo em ${m.rs}...`, W / 2, H / 2 + 12, '#fff', 'center', 10);
      }
    }
  }

  if (!connected) {
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 0, W, H);
    txt('CONEXÃO PERDIDA', W / 2, H / 2 - 6, '#f1c40f', 'center', 16);
    txt('reconectando... (seu placar é mantido)', W / 2, H / 2 + 12, '#fff', 'center', 9);
  }

  if (showBoard) {
    const md = mode(), teams = !!md.ts, scored = latest.p.some(p => p.sc !== undefined);
    const rows = [...latest.p].sort((a, b) => (teams ? (a.tm ?? 2) - (b.tm ?? 2) : 0) ||
      (b.sc || 0) - (a.sc || 0) || b.k - a.k || a.d - b.d);
    const groups = teams ? [0, 1].filter(t => rows.some(p => p.tm === t)).length : 0;
    const bw = 300, bh = 40 + rows.length * 14 + groups * 16, bx = (W - bw) / 2, by = 50;
    if (window.Hud) Hud.panel(ctx, bx, by, bw, bh, { accent: '#f1c40f', alpha: 0.95 });
    else {
      ctx.fillStyle = 'rgba(13,11,20,.92)'; ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#e8e3d3'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
    txt('PLACAR' + (md.id && md.id !== 'ffa' ? ' • ' + G.modeOf(md.id).short : ''), W / 2, by + 16, '#f1c40f', 'center', 10);
    const unit = md.id === 'corrida' ? 'ARMA' : 'PONTOS';
    txt((scored ? unit + '  ' : '') + 'ABATES  MORTES', bx + bw - 12, by + 30, '#9a93ad', 'right');
    let y = by + 30, lastTeam = null;
    for (const p of rows) {
      if (teams && p.tm !== lastTeam && (p.tm === 0 || p.tm === 1)) {
        lastTeam = p.tm; y += 16;
        ctx.fillStyle = G.TEAMS[p.tm].color + '30'; ctx.fillRect(bx + 6, y - 9, bw - 12, 12);
        txt('TIME ' + teamName(p.tm), bx + 12, y, G.TEAMS[p.tm].color);
        txt(String(md.ts[p.tm]), bx + bw - 12, y, G.TEAMS[p.tm].color, 'right');
      }
      y += 14;
      ctx.fillStyle = teamColor(p) || p.c; ctx.fillRect(bx + 12, y - 7, 6, 6);
      txt(p.n + (p.id === myId ? ' (você)' : ''), bx + 24, y, p.id === myId ? '#f1c40f' : '#fff');
      if (scored) txt(String(p.sc ?? '-'), bx + bw - 132, y, '#ffe18b', 'right');
      txt(String(p.k), bx + bw - 78, y, '#fff', 'right');
      txt(String(p.d), bx + bw - 22, y, '#fff', 'right');
    }
  }
}

function drawCursor() {
  const x = Math.round(mouse.x), y = Math.round(mouse.y);
  const g = aimHeld ? 2 : 4;
  ctx.fillStyle = aimHeld ? '#ff4d4d' : '#fff';
  ctx.fillRect(x - g - 3, y, 3, 1); ctx.fillRect(x + g + 1, y, 3, 1);
  ctx.fillRect(x, y - g - 3, 1, 3); ctx.fillRect(x, y + g + 1, 1, 3);
  ctx.fillRect(x, y, 1, 1);
}

requestAnimationFrame(frame);
})();
