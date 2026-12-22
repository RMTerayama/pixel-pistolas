// Pixel Pistolas — camada visual (iluminação, rastros, cápsulas, marcas no chão,
// poeira, coroa do líder, anúncios de sequência de abates, feedback de dano).
// Só desenha: não altera regras do jogo. O game.js chama os ganchos abaixo.
(function () {
  const W = 640, H = 384;
  let G = null;
  const rnd = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  const shade = (hex, f) => {
    const n = parseInt(String(hex).slice(1, 7), 16) || 0;
    const c = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
    return `rgb(${c(16)},${c(8)},${c(0)})`;
  };

  // ---------- som: o mesmo AudioContext do audio.js (nunca cria outro) ----------
  function tone(f0, f1, dur, vol, type = 'square', delay = 0) {
    const ac = AudioJogo.context;
    if (!ac) return;
    if (typeof Som !== 'undefined') return Som.tone(f0, f1, dur, vol, type, delay);   // instrumento suave (som.js)
    const t0 = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(Painel.output(ac)); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  const fanfare = (n) => (typeof Som !== 'undefined' && Som.play('fanfarra', { n })) || [523, 659, 784, 1047, 1319].slice(0, n).forEach((f, i) => tone(f, f * 1.01, 0.12, 0.06, 'square', i * 0.07));

  // ---------- camadas ----------
  const decal = document.createElement('canvas'); decal.width = W; decal.height = H;
  const dg = decal.getContext('2d');
  const LS = 1;                                  // luz na resolução do mundo: degradê suave (HD-2D) e ainda em pixels
  const light = document.createElement('canvas'); light.width = W / LS; light.height = H / LS;
  const lg = light.getContext('2d');
  const vignette = document.createElement('canvas'); vignette.width = W; vignette.height = H;
  {
    const v = vignette.getContext('2d');
    const gr = v.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)');
    v.fillStyle = gr; v.fillRect(0, 0, W, H);
  }

  // ---------- estado dos efeitos ----------
  const lamps = [];          // luminárias fixas nas paredes
  const flashes = [];        // luzes temporárias {x,y,r,life,max,col}
  const casings = [];        // cápsulas de bala voando
  const souls = [];          // alminha subindo
  const dust = [];           // poeira dos passos
  // baforada no chão, na cor do lugar
  function puff(x, y, vx, vy, r, life) {
    const c = typeof Cenario !== 'undefined' && G ? Cenario.dust(G) : ['#a89878'], HD = window.HD2D;
    const rgb = HD ? HD.hex2rgb(c[c.length - 1]) : [168, 152, 120], tom = f => rgb.map((v, i) => Math.round(v + ([255, 246, 226][i] - v) * f)).join(',');
    dust.push({ x, y, vx, vy, r, life, max: life, cor: tom(0.3), claro: tom(0.72) });
  }
  // pancada no chão: baforada para os dois lados
  function poeira(x, y, n) { for (let i = 0; i < n; i++) { const k = i / (n - 1 || 1) * 2 - 1; puff(x + k * 5, y, k * 34, -5 - Math.random() * 6, 1.8, 0.35 + Math.random() * 0.15); } }
  const ghosts = [];         // rastro do dash
  const rings = [];          // anéis (escudo, pouso)
  const trails = [];         // rastros das balas
  let prevBullets = [];
  const motes = Array.from({ length: 28 }, () => ({ x: Math.random() * W, y: Math.random() * H, ph: Math.random() * 6.28, sp: 3 + Math.random() * 6 }));
  const hitFlash = new Map(); // id -> tempo restante do "piscar branco"
  const lastDust = new Map(), lastJz = new Map();
  const streak = new Map(), multi = new Map(), lastKillAt = new Map();
  const banners = [];
  const dizzy = new Map();   // id -> estrelinhas depois de dar de cara na parede
  const zs = [];             // "z" subindo de quem dorme no ponto
  let lastLeader = null;     // para as palmas quando o líder muda
  let hitmarker = 0, hitmarkerKill = false, dmg = 0, killFlash = 0, beat = 0, decayT = 0;
  let killedBy = null, clock = 0;

  // ---------- mapa: decoração ----------
  function decorateMap(g) {
    G = window.GAME;
    lamps.length = 0;                 // o mapa pode ser redesenhado (mudança de resolução)
    const { MAP, TILE } = G;
    const floor = (x, y) => MAP[y] && MAP[y][x] && MAP[y][x] !== '#';
    const wall = (x, y) => !MAP[y] || !MAP[y][x] || MAP[y][x] === '#';
    for (let ty = 0; ty < MAP.length; ty++) for (let tx = 0; tx < MAP[0].length; tx++) {
      const x = tx * TILE, y = ty * TILE, v = rnd(tx * 3.1, ty * 1.7);
      if (wall(tx, ty)) {
        if (floor(tx, ty + 1)) {
          g.fillStyle = '#201e37'; g.fillRect(x, y + 10, TILE, 6);
          g.fillStyle = '#393354'; g.fillRect(x, y + 10, TILE - 1, 4);
          g.fillStyle = '#7565a0'; g.fillRect(x, y + 9, TILE, 1);
          g.fillStyle = '#a291c2'; g.fillRect(x + 1, y + 9, 2, 1);
        }
        if (floor(tx - 1, ty)) { g.fillStyle = '#897aac'; g.fillRect(x, y, 1, 10); }
        if (floor(tx + 1, ty)) { g.fillStyle = '#262442'; g.fillRect(x + 14, y, 2, 10); }
        // topo iluminado quando há chão acima
        if (floor(tx, ty - 1)) { g.fillStyle = '#7266a0'; g.fillRect(x, y, TILE, 1); }
        // musgo
        if (v > 0.8) { g.fillStyle = '#3f5a3d'; for (let i = 0; i < 4; i++) g.fillRect(x + Math.floor(rnd(tx + i, ty) * 14), y + 1 + (i % 2), 2, 1); }
        // luminária na face de parede voltada para o chão
        if (floor(tx, ty + 1) && v > 0.83 && lamps.length < 14) {
          lamps.push({ x: x + 8, y: y + 12, ph: v * 10 });
          g.fillStyle = '#1b1726'; g.fillRect(x + 6, y + 9, 5, 2);
          g.fillStyle = '#ffe08a'; g.fillRect(x + 7, y + 11, 3, 2);
          g.fillStyle = '#fff6cf'; g.fillRect(x + 8, y + 11, 1, 1);
        }
        continue;
      }
      // oclusão ambiente ao lado das paredes
      g.fillStyle = 'rgba(0,0,0,.22)';
      if (wall(tx - 1, ty)) g.fillRect(x, y, 2, TILE);
      if (wall(tx + 1, ty)) g.fillRect(x + TILE - 2, y, 2, TILE);
      // manchas de terra
      if (v > 0.9) {
        g.fillStyle = '#3a3626';
        for (let i = 0; i < 14; i++) g.fillRect(x + 3 + Math.floor(rnd(tx + i, ty - i) * 10), y + 3 + Math.floor(rnd(tx - i, ty + i * 2) * 10), 2, 1);
      } else if (v > 0.86) { // rachadura
        g.fillStyle = '#1d2a1f';
        let cx = x + 4, cy = y + 4;
        for (let i = 0; i < 7; i++) { g.fillRect(cx, cy, 1, 1); cx += 1; cy += rnd(tx + i, ty) > 0.5 ? 1 : 0; }
      } else if (v > 0.83) { // florzinhas
        const col = v > 0.845 ? '#e8d36a' : '#d46a8a';
        for (let i = 0; i < 2; i++) {
          const fx = x + 3 + Math.floor(rnd(tx, ty + i) * 10), fy = y + 4 + Math.floor(rnd(tx + i, ty) * 8);
          g.fillStyle = '#3f6a3d'; g.fillRect(fx, fy + 1, 1, 2);
          g.fillStyle = col; g.fillRect(fx - 1, fy, 3, 1); g.fillRect(fx, fy - 1, 1, 3);
        }
      } else if (v < 0.05) { // pedrinhas
        g.fillStyle = '#56605a'; g.fillRect(x + 5, y + 9, 2, 1); g.fillRect(x + 10, y + 5, 1, 1);
        g.fillStyle = '#7c867f'; g.fillRect(x + 5, y + 8, 1, 1);
      }
      // ponto de nascimento
      if (MAP[ty][tx] === 'S') {
        g.strokeStyle = 'rgba(120,200,255,.25)'; g.lineWidth = 1;
        g.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
        g.fillStyle = 'rgba(120,200,255,.35)';
        g.fillRect(x + 2, y + 2, 2, 1); g.fillRect(x + TILE - 4, y + 2, 2, 1);
        g.fillRect(x + 2, y + TILE - 3, 2, 1); g.fillRect(x + TILE - 4, y + TILE - 3, 2, 1);
      }
    }
    // mapas temáticos: as luzes vêm dos objetos do lugar (velas, janelas, carrossel...)
    const def = G.MAPS[G.mapIndex];
    if (typeof Temas !== 'undefined' && Temas.kinds(def.theme)) { lamps.length = 0; lamps.push(...Temas.lights(def)); }
  }

  // ---------- eventos do servidor ----------
  const findP = (latest, id) => latest && latest.p ? latest.p.find(p => p.id === id) : null;
  function splat(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = Math.random() * spread;
      dg.fillStyle = Math.random() < 0.5 ? '#5e1717' : '#7d1f1f';
      dg.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.7), Math.random() < 0.3 ? 2 : 1, 1);
    }
  }
  function banner(text, color, big = true, key = text) {
    // um anúncio novo do mesmo jogador substitui o anterior (ex.: DUPLO -> TRIPLO)
    for (let i = banners.length - 1; i >= 0; i--) if (banners[i].key === key) banners.splice(i, 1);
    banners.push({ text, color, life: 2.4, max: 2.4, big, key });
    while (banners.length > 3) banners.shift();
  }

  // som de zoeira posicionado em relação a mim (action.js)
  // sons de zoeira: desligáveis nas preferências (Painel.prefs.zoeira)
  const zoeiraOn = () => typeof Painel === 'undefined' || Painel.prefs.zoeira !== false;   // const global: não fica em window
  function jeer(cue, x, latest, myId, volume = 0.9) {
    if (typeof actionSound !== 'function' || !zoeiraOn()) return;
    const me = findP(latest, myId);
    actionSound(AudioJogo.context, cue, me && x !== undefined ? (x - me.x) / 120 : 0, volume);
  }

  // ---------- eventos do caos ----------
  // latest.cx = [evento, 0 aviso / 1 valendo, segundos]; G.CAOS tem nome, cor e clima
  let caosNow = null, beatAt = 0, beatN = 0, blackout = 0;
  function caosOf(latest) {
    const cx = latest && latest.cx, def = cx && window.GAME.CAOS[cx[0]];
    return def ? { def, id: def.id, on: cx[1] === 1, left: cx[2] } : null;
  }
  const caosOn = id => !!(caosNow && caosNow.on && caosNow.id === id);
  const CAOS_SOM = {
    apagao: () => { tone(420, 50, 0.7, 0.1, 'sawtooth'); tone(120, 40, 0.5, 0.08, 'square', 0.15); },
    rave: () => [0, 0.12, 0.24].forEach(d => tone(660, 640, 0.1, 0.07, 'sawtooth', d)),
    granadas: () => tone(2200, 500, 1.1, 0.05, 'sine'),
    gelo: () => [0, 0.06, 0.12, 0.18].forEach((d, i) => tone(1800 + i * 400, 2400 + i * 400, 0.08, 0.03, 'triangle', d)),
    mola: () => tone(160, 900, 0.3, 0.07, 'sine'),
    cafe: () => { tone(300, 900, 0.25, 0.04, 'triangle'); tone(900, 300, 0.2, 0.03, 'triangle', 0.25); },
  };
  function onCaos(e) {
    const def = window.GAME.CAOS[e.i];
    if (!def) return;
    if (e.act === 'warn') {
      banner(`CLIMA: ${def.name}`, def.color, true, 'caos');
      tone(700, 950, 0.25, 0.05, 'square'); tone(700, 950, 0.25, 0.05, 'square', 0.35);
    } else if (e.act === 'go') {
      banner(`${def.name}!`, def.color, true, 'caos');
      banner(def.desc, def.color, false, 'caos-desc');
      (CAOS_SOM[def.id] || (() => {}))();
    } else if (e.act === 'end') banner(`fim: ${def.name.toLowerCase()}`, '#c9c2db', false, 'caos');
  }

  // ---------- chapéu roubável (latest.hat = [x, y, dono, segundos para o ponto]) ----------
  let hatDrop = 0;                               // animação do chapéu caindo do céu ao aparecer
  // balde de lata virado de cabeça para baixo, com faixa dourada; y = boca do balde
  function drawBucket(ctx, x, y) {
    x = Math.round(x); y = Math.round(y);
    ctx.fillStyle = '#4a525c'; ctx.fillRect(x - 7, y, 1, 3); ctx.fillRect(x + 7, y, 1, 3);   // alça virou jugular
    ctx.fillStyle = '#5d6873'; ctx.fillRect(x - 7, y - 1, 15, 2);
    for (let i = 0; i < 7; i++) {
      const w = 13 - Math.floor(i / 2) * 2, x0 = x - Math.floor(w / 2);
      ctx.fillStyle = '#a9b5c1'; ctx.fillRect(x0, y - 2 - i, w, 1);
      ctx.fillStyle = '#e4ebf2'; ctx.fillRect(x0 + 1, y - 2 - i, 1, 1);
      ctx.fillStyle = '#6f7b87'; ctx.fillRect(x0 + w - 1, y - 2 - i, 1, 1);
    }
    ctx.fillStyle = '#f1c40f'; ctx.fillRect(x - 5, y - 5, 11, 1);
    ctx.fillStyle = '#7d8995'; ctx.fillRect(x - 3, y - 9, 7, 1);
  }
  function onHat(e, myId, latest) {
    const who = findP(latest, e.id), name = who ? who.n : '?';
    if (e.act === 'spawn') { hatDrop = 0.6; banner('O CHAPÉU CAIU NO MAPA!', '#f1c40f', false, 'hat'); tone(1200, 300, 0.5, 0.05, 'sine'); }
    else if (e.act === 'take') { banner(e.id === myId ? 'VOCÊ PEGOU O CHAPÉU!' : `${name} PEGOU O CHAPÉU`, '#f1c40f', false, 'hat'); fanfare(3); }
    else if (e.act === 'steal') {
      const from = findP(latest, e.from);
      banner(e.id === myId ? 'VOCÊ ROUBOU O CHAPÉU!' : e.from === myId ? 'ROUBARAM SEU CHAPÉU!' : `${name} ROUBOU O CHAPÉU!`, '#f1c40f', true, 'hat');
      if (zoeiraOn()) [0, 0.09, 0.18].forEach((d, i) => tone(500 + i * 250, 700 + i * 250, 0.09, 0.06, 'square', d));
      if (from) flashes.push({ x: from.x, y: from.y, r: 70, life: 0.25, max: 0.25, col: '241,196,15' });
    } else if (e.act === 'drop') banner('O CHAPÉU CAIU NO CHÃO', '#e6d28a', false, 'hat');
    else if (e.act === 'point') {
      hatPop.push({ id: e.id, life: 1.4 });
      if (e.id === myId) tone(880, 1320, 0.15, 0.06, 'square');
    }
  }
  const hatPop = [];                             // "+1" subindo da cabeça de quem pontuou
  const wet = new Map();                         // id -> segundos pingando depois da bexiga

  function onEvent(e, myId, latest) {
    if (!G) G = window.GAME;
    switch (e.t) {
      case 'conquista': {                  // conquista nova: aviso só para quem ganhou
        const def = (G.CONQUISTAS || []).find(c => c.id === e.k);
        if (def && e.id === myId) {
          if (toasts.length < 6) toasts.push({ def, life: TOAST, max: TOAST });
        }
        break;
      }
      case 'shot': {
        flashes.push({ x: e.x, y: e.y, r: 55, life: 0.07, max: 0.07, col: '255,200,120' });
        const p = findP(latest, e.id);
        if (p && casings.length < 80) {
          const a = Math.atan2(e.y - p.y, e.x - p.x) - Math.PI / 2 + (Math.random() - 0.5) * 0.6;
          const s = 35 + Math.random() * 25;
          casings.push({ x: p.x, y: p.y, z: 5, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 45 + Math.random() * 20, rot: Math.random() * 4 });
        }
        break;
      }
      case 'spark':
        flashes.push({ x: e.x, y: e.y, r: 18, life: 0.1, max: 0.1, col: '255,220,140' });
        dg.fillStyle = 'rgba(20,16,30,.5)'; dg.fillRect(e.x - 1, e.y - 1, 2, 2);
        break;
      case 'hit':
        hitFlash.set(e.id, 0.1);
        splat(e.x, e.y, 5, 5);
        if (e.id === myId) dmg = 0.45;
        if (e.owner === myId && e.id !== myId) { hitmarker = 0.18; hitmarkerKill = false; if (!(typeof Som !== 'undefined' && Som.play('acerto'))) tone(1500, 1100, 0.04, 0.05, 'square'); }
        break;
      case 'kill': {
        splat(e.x, e.y, 80, 14);
        // zoeira: o anúncio mais forte leva o som
        if (e.king) { banner(`${e.killer} DERRUBOU O REI!`, '#f1c40f', true, 'king'); jeer('king', e.x, latest, myId); }
        if (e.revenge) {
          banner(`${e.killer}  ${e.revenge >= 2 ? 'VINGANÇA DUPLA!' : 'VINGANÇA!'}`, e.kc, true, 'rev' + e.kid);
          if (!e.king) jeer('revenge', e.x, latest, myId);
        }
        if (e.lost) {
          banner(`${e.victim} perdeu a sequência de ${e.lost}`, '#9a93ad', false, 'lost' + e.vid);
          if (!e.king && !e.revenge) jeer('trombone', e.x, latest, myId, 0.8);
        }
        if (e.blast && e.kid === e.vid) jeer('boo', e.x, latest, myId, 0.8);
        // armas da zoeira
        if (e.w === 10 && e.kid !== e.vid) banner(`${e.victim} levou uma CHINELADA!`, '#ff5fa2', false, 'chinelo' + e.vid);
        if (e.w === 11) banner(`${e.victim} virou churrasco`, '#ff7a1a', false, 'fogo' + e.vid);
        if (e.bl === 2) banner(`${e.victim} virou picadinho`, '#ff8a1e', false, 'serra' + e.vid);
        if (e.vid > 0) souls.push({ x: e.x, y: e.y, life: 1.3 });   // o corpo caído e o zumbi desmontado são do queda.js
        flashes.push({ x: e.x, y: e.y, r: 50, life: 0.25, max: 0.25, col: '255,80,80' });
        // sequências
        const now = clock;
        streak.set(e.vid, 0); multi.set(e.vid, 0);
        if (e.kid !== e.vid) {
          const s = (streak.get(e.kid) || 0) + 1; streak.set(e.kid, s);
          const m = now - (lastKillAt.get(e.kid) ?? -99) < 3.5 ? (multi.get(e.kid) || 1) + 1 : 1;
          multi.set(e.kid, m); lastKillAt.set(e.kid, now);
          const total = (latest.p || []).reduce((a, p) => a + (p.k || 0), 0);
          let txt = null;
          if (m >= 4) txt = 'MASSACRE!'; else if (m === 3) txt = 'ABATE TRIPLO!'; else if (m === 2) txt = 'ABATE DUPLO!';
          else if (s === 7) txt = 'LENDÁRIO!'; else if (s === 5) txt = 'IMPARÁVEL!'; else if (s === 3) txt = 'EM CHAMAS!';
          else if (total === 1) txt = 'PRIMEIRO SANGUE!';
          if (txt) { banner(`${e.killer}  ${txt}`, e.kc, true, e.kid); fanfare(Math.min(5, 2 + Math.max(m, Math.floor(s / 2)))); }
          if (e.kid === myId) { hitmarker = 0.3; hitmarkerKill = true; killFlash = 0.12; }
        } else if (e.blast) {
          banner(`${e.victim} se explodiu!`, '#ff9a3c', false);
        }
        if (e.vid === myId) killedBy = e.kid !== e.vid ? { name: e.killer, c: e.kc } : null;
        break;
      }
      case 'blast': {
        flashes.push({ x: e.x, y: e.y, r: 150, life: 0.35, max: 0.35, col: '255,150,60' });
        // marca de queimado
        for (let i = 0; i < 90; i++) {
          const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * 20;
          dg.fillStyle = `rgba(12,10,8,${0.25 + Math.random() * 0.35})`;
          dg.fillRect(Math.round(e.x + Math.cos(a) * d), Math.round(e.y + Math.sin(a) * d * 0.75), 2, 1);
        }
        rings.push({ x: e.x, y: e.y, r0: 6, r1: (G && G.BLAST) || 55, life: 0.4, max: 0.4, col: '255,210,120' });
        break;
      }
      case 'dash': {
        const p = findP(latest, e.id), c = p ? p.c : '#fff';
        for (let i = 0; i < 5; i++) ghosts.push({ x: e.x + (e.endX - e.x) * i / 5, y: e.y + (e.endY - e.y) * i / 5, c, life: 0.12 + i * 0.05 });
        for (let i = 0; i < 6; i++) puff(e.x + (Math.random() - 0.5) * 6, e.y + 5.5, (Math.random() - 0.5) * 34, -7, 1.7, 0.45);
        if (e.id !== myId && typeof Som !== 'undefined') { const me = findP(latest, myId); Som.play('dash', { far: 0.6, vol: 0.5, pan: me ? (e.x - me.x) / 120 : 0 }); }
        else if (typeof Som === 'undefined') tone(900, 300, 0.12, 0.05, 'triangle');
        // arrancada completa anda ~45 px; menos que isso = parou na parede
        if (Math.hypot(e.endX - e.x, e.endY - e.y) < 42) { dizzy.set(e.id, 1.3); jeer('boing', e.endX, latest, myId, 0.7); }
        break;
      }
      case 'say':                      // fala livre (Faísca no treino)
        balloons.set(e.id, { i: -1, text: e.text, col: '#ff8a3d', life: 2.4, max: 2.4 });
        if (zoeiraOn()) { tone(620, 880, 0.06, 0.04, 'square'); tone(880, 520, 0.08, 0.04, 'square', 0.07); }
        break;
      case 'chorus':
        chorusFx(e, lastInfo);
        break;
      case 'emote':
        balloons.set(e.id, { i: e.i, life: 2.6, max: 2.6 });
        emoteSound(e.i, e.id === myId);
        break;
      case 'matchstart':
        streak.clear(); multi.clear(); lastKillAt.clear(); banners.length = 0; lastLeader = null;
        banner(e.mode ? `${e.mode.toUpperCase()} • ${e.map}` : `NOVA PARTIDA • ${e.map}`, '#9fe8ff');
        fanfare(3);
        if (window.GAME.SURPRESAS[e.su]) {
          const su = window.GAME.SURPRESAS[e.su];
          banner(`SURPRESA: ${su.name}!`, su.color, true, 'surpresa');
          banner(su.desc, su.color, false, 'surpresa-desc');
          [0, 0.1, 0.2, 0.3, 0.45].forEach((d, i) => tone(400 + i * 180, 420 + i * 180, 0.1, 0.06, 'square', d + 0.35));
        }
        break;
      case 'matchend':
        banners.length = 0;
        if (!(typeof Som !== 'undefined' && Som.play('vitoria'))) [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.16, 0.07, 'square', i * 0.11));
        break;
      case 'caos': onCaos(e); break;
      case 'hat': onHat(e, myId, latest); break;
      case 'splash': for (const id of e.ids || []) wet.set(id, 2); break;
      case 'jump': if (caosOn('mola')) tone(140, 760, 0.28, 0.06, 'sine'); break;
      case 'round': {
        const T = window.GAME.TEAMS;
        if (e.act === 'prep') { banners.length = 0; banner(`RODADA ${e.n} • PREPARAR`, '#ffe18b'); }
        else if (e.act === 'go') banner('VALENDO!', '#ff6a5a', true, 'go');
        else if (e.act === 'end') {
          banners.length = 0;
          if (e.team < 0) banner('RODADA EMPATADA', '#e8e3d3');
          else { banner(`TIME ${T[e.team].name} VENCE A RODADA`, T[e.team].color); fanfare(3); }
        }
        break;
      }
      case 'flag': {
        const T = window.GAME.TEAMS, c = T[e.team].color, mine = (findP(latest, myId) || {}).tm;
        if (e.act === 'capture') { banner(`${e.name} CAPTUROU!`, T[e.by].color, true); fanfare(e.by === mine ? 4 : 2); }
        else if (e.act === 'take') banner(e.team === mine ? `${e.name} PEGOU SUA BANDEIRA!` : `${e.name} PEGOU A BANDEIRA`, c, false, 'flag' + e.team);
        flashes.push({ x: e.x, y: e.y, r: e.act === 'capture' ? 120 : 50, life: 0.3, max: 0.3, col: e.team ? '69,166,255' : '255,84,104' });
        break;
      }
      case 'shield':
        rings.push({ x: e.x, y: e.y, r0: 9, r1: 16, life: 0.4, max: 0.4, col: '120,220,255', follow: e.id });
        break;
      case 'pickup':
        flashes.push({ x: e.x, y: e.y, r: 45, life: 0.3, max: 0.3, col: e.boost ? '255,205,80' : '98,253,177' });
        rings.push({ x: e.x, y: e.y, r0: 4, r1: 20, life: 0.35, max: 0.35, col: e.boost ? '255,205,80' : '98,253,177' });
        break;
    }
  }

  // ---------- desenho: chão (antes dos jogadores) ----------
  // baforada de poeira assada por raio (em subpixels) e par de cores: bola achatada, com o topo mais claro
  const baforadas = new Map();
  function baforada(R, claro, cor) {
    const key = R + claro + '|' + cor;
    let cv = baforadas.get(key);
    if (cv) return cv;
    const h = Math.max(1, Math.round(R * 0.75)), g = (cv = document.createElement('canvas')).getContext('2d');
    cv.width = R * 2; cv.height = h * 2;
    for (let j = 0; j < h * 2; j++) {
      const dy = (j + 0.5 - h) / h, hw = Math.round(R * Math.sqrt(Math.max(0, 1 - dy * dy)));
      g.fillStyle = `rgb(${dy < 0.2 ? claro : cor})`;
      g.fillRect(R - hw, j, hw * 2, 1);
    }
    if (baforadas.size > 200) baforadas.clear();
    baforadas.set(key, cv);
    return cv;
  }
  function under(ctx, dt, t, info) {
    clock = t;
    lastInfo = info;
    decayT += dt;
    if (decayT > 1) { // marcas no chão somem devagar (~30 s)
      decayT = 0;
      dg.globalCompositeOperation = 'destination-out'; dg.fillStyle = 'rgba(0,0,0,.035)'; dg.fillRect(0, 0, W, H);
      dg.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(decal, 0, 0);
    caosNow = caosOf(info.latest);
    // poças da bexiga (somem nos últimos 2 s)
    for (const [x, y, r, life] of info.latest.pd || []) {
      const a = Math.min(1, life / 2);
      ctx.fillStyle = `rgba(70,170,255,${0.35 * a})`;
      ctx.beginPath(); ctx.ellipse(x, y + 2, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(200,240,255,${0.35 * a})`;
      ctx.beginPath(); ctx.ellipse(x - r * 0.25, y, r * 0.45, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      if ((t * 3 + x) % 1 < 0.3) { ctx.fillStyle = `rgba(255,255,255,${0.7 * a})`; ctx.fillRect(Math.round(x + r * 0.3), Math.round(y - 2), 2, 1); }
    }
    if (caosOn('gelo')) {                   // piso escorregadio: brilho de gelo no chão
      ctx.fillStyle = 'rgba(150,215,255,0.32)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';            // reflexos diagonais
      for (let i = 0; i < 9; i++) { const x = Math.floor(rnd(i, 1) * W); for (let k = 0; k < 60; k++) ctx.fillRect(x + k, Math.floor(rnd(i, 2) * H) + k, 3, 1); }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 70; i++) {
        const x = Math.floor(rnd(i, 3) * W), y = Math.floor(rnd(i, 7) * H);
        if ((t * 2 + rnd(i, 9)) % 1 < 0.25) { ctx.fillRect(x, y, 1, 1); ctx.fillRect(x - 1, y + 1, 3, 1); ctx.fillRect(x, y + 2, 1, 1); }
      }
    }

    // poeira dos passos e pouso de pulo
    for (const p of info.view.players) {
      if (!p.al) continue;
      const me = p.id === info.myId;
      const x = me ? info.me.x : p.x, y = me ? info.me.y : p.y, jz = me ? info.myJz : p.jz;
      const moving = me ? info.myMoving : p.mv;
      const lj = lastJz.get(p.id) || 0;
      if (lj > 0.5 && jz <= 0.5) for (let i = 0; i < 8; i++) {
        const a = i / 8 * 6.28; puff(x + Math.cos(a) * 3, y + 6, Math.cos(a) * 32, Math.sin(a) * 9 - 2, 1.5, 0.42);
      }
      lastJz.set(p.id, jz);
      // um pufe por passo, no quadro em que o pé toca o chão, soprado para o lado contrário da corrida
      const passo = window.SKINS && SKINS.passoDe ? SKINS.passoDe(p.id, t) : Math.floor(t * 5), ant = lastDust.get(p.id);
      if (moving && jz < 1 && ant && ant.passo !== passo) {
        const dx = x - ant.x, dy = y - ant.y, d = Math.hypot(dx, dy) || 1, ux = d > 40 ? 0 : dx / d, uy = d > 40 ? 0 : dy / d;
        for (let i = 0; i < (Painel.prefs.lightFx ? 1 : 2); i++)
          puff(x - ux * 3 + (Math.random() - 0.5) * 3, y + 6.3 + (Math.random() - 0.5), -ux * (8 + i * 14), -uy * 8 - 6, (i ? 0.9 : 1.4) + Math.random() * 0.4, 0.36 + i * 0.1);
      }
      if (!ant || ant.passo !== passo) lastDust.set(p.id, { passo, x, y });
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 0.92;
      if (d.life <= 0) { dust.splice(i, 1); continue; }
      // baforada em subpixels: abre e some; metade de cima mais clara
      const k = 1 - d.life / d.max, r = d.r * (0.8 + k * 0.9), al = Math.min(0.85, 1.7 * (1 - k)), q = v => Math.round(v * 3) / 3;
      const img = baforada(Math.max(1, Math.round(r * 3)), d.claro, d.cor), ga = ctx.globalAlpha;
      ctx.globalAlpha = ga * al;
      ctx.drawImage(img, q(d.x - img.width / 6), q(d.y - img.height / 6), img.width / 3, img.height / 3);
      ctx.globalAlpha = ga;
    }
    // rastro do dash
    for (let i = ghosts.length - 1; i >= 0; i--) {
      const g = ghosts[i]; g.life -= dt;
      if (g.life <= 0) { ghosts.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(0.6, g.life * 3);
      ctx.fillStyle = g.c; ctx.fillRect(Math.round(g.x) - 4, Math.round(g.y) - 9, 8, 13);
      ctx.globalAlpha = 1;
    }
  }

  // ---------- desenho: por cima do mundo (antes do HUD) ----------
  function over(ctx, dt, t, info) {
    // cápsulas (física simples com quique) — depois de paradas viram marca no chão
    for (let i = casings.length - 1; i >= 0; i--) {
      const c = casings[i];
      c.vz -= 260 * dt; c.z += c.vz * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += dt * 18;
      if (c.z <= 0) { c.z = 0; c.vz *= -0.35; c.vx *= 0.5; c.vy *= 0.5; if (Math.abs(c.vz) < 12) c.vz = 0; }
      if (G && G.isWall(c.x, c.y)) { c.vx *= -0.5; c.vy *= -0.5; c.x += c.vx * dt * 2; c.y += c.vy * dt * 2; }
      const settled = c.z === 0 && c.vz === 0 && Math.abs(c.vx) + Math.abs(c.vy) < 2;
      const horiz = Math.floor(c.rot) % 2 === 0;
      const px = Math.round(c.x), py = Math.round(c.y - c.z);
      if (settled) { dg.fillStyle = '#9c7a1c'; dg.fillRect(px, py, horiz ? 2 : 1, horiz ? 1 : 2); casings.splice(i, 1); continue; }
      ctx.fillStyle = '#e8b830'; ctx.fillRect(px, py, horiz ? 2 : 1, horiz ? 1 : 2);
    }
    // alminha subindo
    for (let i = souls.length - 1; i >= 0; i--) {
      const s = souls[i]; s.life -= dt;
      if (s.life <= 0) { souls.splice(i, 1); continue; }
      const k = 1 - s.life / 1.3, x = Math.round(s.x + Math.sin(k * 9) * 2), y = Math.round(s.y - 6 - k * 26);
      ctx.globalAlpha = Math.min(1, s.life) * 0.75;
      ctx.fillStyle = '#e8f4ff';
      ctx.fillRect(x - 2, y - 3, 5, 5); ctx.fillRect(x - 3, y - 1, 7, 3); ctx.fillRect(x - 2, y + 2, 1, 1); ctx.fillRect(x + 2, y + 2, 1, 1);
      ctx.fillStyle = '#1b1726'; ctx.fillRect(x - 1, y - 1, 1, 1); ctx.fillRect(x + 1, y - 1, 1, 1);
      ctx.globalAlpha = 1;
    }
    // rastros das balas: liga a posição atual à anterior mais próxima
    const cur = info.view.bullets || [];
    for (const [bx, by] of cur) {
      let best = null, bd = 14 * 14;
      for (const [ox, oy] of prevBullets) { const d = (ox - bx) ** 2 + (oy - by) ** 2; if (d < bd && d > 0.5) { bd = d; best = [ox, oy]; } }
      if (best) trails.push({ x0: best[0], y0: best[1], x1: bx, y1: by, life: 0.09 });
    }
    prevBullets = cur.map(b => [b[0], b[1]]);
    ctx.lineWidth = 1;
    for (let i = trails.length - 1; i >= 0; i--) {
      const s = trails[i]; s.life -= dt;
      if (s.life <= 0) { trails.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(255,225,140,${s.life / 0.09 * 0.55})`;
      ctx.beginPath(); ctx.moveTo(s.x0, s.y0); ctx.lineTo(s.x1, s.y1); ctx.stroke();
    }
    // piscar branco ao ser atingido: desenhado pelo próprio personagem (skins.js via FX.flashOf)
    for (const [id, f] of hitFlash) { if (f - dt <= 0) hitFlash.delete(id); else hitFlash.set(id, f - dt); }
    // anéis (escudo / pouso / itens / explosão)
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.life -= dt;
      if (r.life <= 0) { rings.splice(i, 1); continue; }
      let x = r.x, y = r.y;
      if (r.follow) { const p = info.view.players.find(q => q.id === r.follow); if (p) { x = r.follow === info.myId ? info.me.x : p.x; y = r.follow === info.myId ? info.me.y : p.y; } }
      const k = 1 - r.life / r.max;
      ctx.strokeStyle = `rgba(${r.col},${r.life / r.max})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(Math.round(x), Math.round(y) - 2, r.r0 + (r.r1 - r.r0) * k, 0, Math.PI * 2); ctx.stroke();
    }
    // estrelinhas girando em quem deu de cara na parede com o dash
    for (const [id, left] of dizzy) {
      const life = left - dt;
      if (life <= 0) { dizzy.delete(id); continue; }
      dizzy.set(id, life);
      const vp = info.view.players.find(p => p.id === id);
      if (!vp || !vp.al) continue;
      const me = id === info.myId, x = me ? info.me.x : vp.x, y = (me ? info.me.y : vp.y) - (me ? info.myJz : vp.jz) - 15;
      for (let k = 0; k < 3; k++) {
        const a = t * 7 + k * 2.09, sx = Math.round(x + Math.cos(a) * 7), sy = Math.round(y + Math.sin(a) * 2.5);
        ctx.fillStyle = k === 1 ? '#fff6a8' : '#f1c40f';
        ctx.fillRect(sx, sy - 1, 1, 3); ctx.fillRect(sx - 1, sy, 3, 1);
      }
    }
    // molhados pela bexiga: pingos caindo
    for (const [id, left] of wet) {
      const vp = info.view.players.find(p => p.id === id);
      if (!vp || !vp.al || left - dt <= 0) { wet.delete(id); continue; }
      wet.set(id, left - dt);
      const me = id === info.myId, x = me ? info.me.x : vp.x, y = (me ? info.me.y - info.myJz : vp.y - vp.jz);
      for (let i = 0; i < 3; i++) {
        const k = (t * 2.2 + i / 3 + id * 0.31) % 1;
        ctx.fillStyle = `rgba(120,210,255,${0.9 * (1 - k)})`;
        ctx.fillRect(Math.round(x - 4 + i * 4), Math.round(y - 8 + k * 12), 1, 2);
      }
    }
    // dorminhoco: z subindo e balançando
    for (const vp of info.view.players) {
      if (!vp.zz || !vp.al || Math.random() > dt * 1.8) continue;
      const me = vp.id === info.myId, x = me ? info.me.x : vp.x, y = (me ? info.me.y : vp.y) - (me ? info.myJz : vp.jz) - 29;   // acima do nome
      zs.push({ x: x + 8, y, life: 1.8, big: Math.random() < 0.4 });
    }
    for (let k = zs.length - 1; k >= 0; k--) {
      const z = zs[k]; z.life -= dt; z.y -= dt * 9; z.x += Math.sin(z.life * 4) * dt * 6;
      if (z.life <= 0) { zs.splice(k, 1); continue; }
      ctx.globalAlpha = Math.min(1, z.life);
      text(ctx, z.big ? 'Z' : 'z', Math.round(z.x), Math.round(z.y), '#bfd4ff', z.big ? 10 : 8, 2);
      ctx.globalAlpha = 1;
    }
    // coroa do líder
    const ps = info.latest.p || [];
    const top = ps.reduce((a, p) => (!a || p.k > a.k ? p : a), null);
    const leaderNow = top && top.k > 0 && ps.filter(p => p.k === top.k).length === 1 ? top.id : null;
    if (leaderNow && lastLeader && leaderNow !== lastLeader && (info.latest.match || [])[0] !== 2) {
      if (typeof actionSound === 'function') actionSound(AudioJogo.context, 'claps', 0, 0.7);
      banner(`${top.n} ASSUMIU A LIDERANÇA`, '#ffe18b', false, 'leader');
    }
    if (leaderNow || (info.latest.match || [])[0] === 2) lastLeader = leaderNow;
    const hat = info.latest.hat;
    if (hat) {
      if (!hat[2]) {                       // na cabeça, o game.js desenha (drawTag → FX.drawBucket)
        hatDrop = Math.max(0, hatDrop - dt);
        const fall = Math.round((hatDrop / 0.6) ** 2 * 120), bob = Math.round(Math.sin(t * 4) * 1.5);
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(hat[0] - 6, hat[1] + 5, 13, 2);
        drawBucket(ctx, hat[0], hat[1] + 3 - fall + bob);
        if (!fall) {
          const ay = hat[1] - 18 + Math.round(Math.abs(Math.sin(t * 5)) * -3);
          ctx.fillStyle = '#f1c40f'; ctx.fillRect(hat[0] - 2, ay, 5, 1); ctx.fillRect(hat[0] - 1, ay + 1, 3, 1); ctx.fillRect(hat[0], ay + 2, 1, 1);
          text(ctx, 'CHAPÉU', hat[0], ay - 3, '#f1c40f', 7, 1);
        }
      }
      for (let k = hatPop.length - 1; k >= 0; k--) {
        const h = hatPop[k], vp = info.view.players.find(p => p.id === h.id);
        h.life -= dt;
        if (h.life <= 0 || !vp) { hatPop.splice(k, 1); continue; }
        ctx.globalAlpha = Math.min(1, h.life * 2);
        text(ctx, '+1', Math.round(vp.x), Math.round(vp.y - vp.jz - 30 - (1.4 - h.life) * 14), '#f1c40f', 10, 2);
        ctx.globalAlpha = 1;
      }
    }
    if (leaderNow && !(hat && hat[2] === leaderNow)) {
      const vp = info.view.players.find(p => p.id === top.id);
      if (vp && vp.al) {
        const me = vp.id === info.myId;
        const x = Math.round(me ? info.me.x : vp.x), y = Math.round((me ? info.me.y : vp.y) - (me ? info.myJz : vp.jz)) - 27 + (Math.floor(t * 3) % 2);
        ctx.fillStyle = '#7a5c00'; ctx.fillRect(x - 4, y + 1, 9, 3);
        ctx.fillStyle = '#f1c40f'; ctx.fillRect(x - 4, y, 9, 3); ctx.fillRect(x - 4, y - 2, 1, 2); ctx.fillRect(x, y - 3, 1, 3); ctx.fillRect(x + 4, y - 2, 1, 2);
        ctx.fillStyle = '#e74c3c'; ctx.fillRect(x, y + 1, 1, 1);
      }
    }

    // ---------- iluminação ----------
    lg.globalCompositeOperation = 'source-over';
    lg.clearRect(0, 0, light.width, light.height);
    const look = (typeof Temas !== 'undefined' && G && Temas.look(G.MAPS[G.mapIndex].theme)) || { dark: 'rgba(10,8,28,0.30)', light: '255,190,90', mote: '200,255,170' };
    lg.fillStyle = look.dark; lg.fillRect(0, 0, light.width, light.height);
    // queda de energia: escurece quase tudo; só sobra a luz em volta de cada um e dos tiros
    blackout += ((caosOn('apagao') ? 1 : 0) - blackout) * Math.min(1, dt * 3);
    if (blackout > 0.01) { lg.fillStyle = `rgba(2,2,12,${0.92 * blackout})`; lg.fillRect(0, 0, light.width, light.height); }
    lg.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => {
      const gr = lg.createRadialGradient(x / LS, y / LS, 0, x / LS, y / LS, r / LS);
      gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = gr; lg.fillRect((x - r) / LS, (y - r) / LS, 2 * r / LS, 2 * r / LS);
    };
    if (blackout < 0.9) for (const l of lamps) hole(l.x, l.y + 6, (l.r || 62) + Math.sin(t * 7 + l.ph) * 3 + (rnd(Math.floor(t * 12), l.ph) > 0.95 ? -10 : 0), 0.95 * (1 - blackout));
    // lanterna na queda de energia: cone para onde a mira aponta (além de um círculo pequeno em volta)
    const cone = (x, y, a, len, spread, al) => {
      lg.save(); lg.beginPath(); lg.moveTo(x / LS, y / LS); lg.arc(x / LS, y / LS, len / LS, a - spread, a + spread); lg.closePath(); lg.clip();
      const gr = lg.createRadialGradient(x / LS, y / LS, 4 / LS, x / LS, y / LS, len / LS);
      gr.addColorStop(0, `rgba(0,0,0,${al})`); gr.addColorStop(0.7, `rgba(0,0,0,${al * 0.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = gr; lg.fillRect((x - len) / LS, (y - len) / LS, 2 * len / LS, 2 * len / LS);
      lg.restore();
    };
    for (const p of info.view.players) if (p.al) {
      const me = p.id === info.myId, x = me ? info.me.x : p.x, y = me ? info.me.y : p.y;
      hole(x, y, (me ? 70 : 48) - blackout * (me ? 44 : 30), me ? 0.9 : 0.75);
      if (blackout > 0.05) {
        const a = me && info.mouse ? Math.atan2(info.mouse.y - y, info.mouse.x - x) : p.a;
        cone(x, y - 2, a, me ? 120 : 90, 0.42, 0.95 * blackout);
      }
    }
    for (const it of info.latest.items || []) if (!it[3]) hole(it[0], it[1], 28, 0.6);
    for (const z of info.latest.horde?.list || []) hole(z[1], z[2] - 4, z[3] === 2 ? 26 : 18, 0.35);   // vulto dos zumbis no escuro
    for (const g of info.latest.g || []) hole(g[0], g[1], 26, 0.7);
    for (const [bx, by] of cur) hole(bx, by, 14, 0.6);
    for (const f of flashes) hole(f.x, f.y, f.r, Math.min(1, f.life / f.max + 0.2));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(light, 0, 0, W, H);
    // brilho colorido aditivo
    ctx.globalCompositeOperation = 'lighter';
    // luz do sol vinda de cima/esquerda (mesma direção das sombras projetadas do cenario.js); some no apagão
    if (blackout < 0.95) {
      const sun = ctx.createLinearGradient(0, 0, W * 0.75, H * 0.9);
      sun.addColorStop(0, `rgba(${look.sun || look.light},${(look.sun ? 0.1 : 0.05) * (1 - blackout)})`); sun.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sun; ctx.fillRect(0, 0, W, H);
    }
    const aura = (x, y, color, r) => {
      const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, color + '42'); grad.addColorStop(1, color + '00');
      ctx.fillStyle = grad; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    };
    const glow = 25 + Math.sin(t * 3) * 3;
    for (const [x, y, boost, waiting] of info.latest.items || [])
      if (!waiting) aura(x, y, boost ? '#ffb044' : '#21ff9f', glow);
    for (const [x, y, gun] of info.latest.drops || []) aura(x, y, G.itemOf(gun).color, glow);
    const zone = info.latest.zone;
    if (zone && !zone[2]) aura(zone[0], zone[1], '#1aafff', glow + 18);
    const hatNow = info.latest.hat;
    if (hatNow) aura(hatNow[0], hatNow[1] - (hatNow[2] ? 14 : 0), '#f1c40f', glow + (hatNow[2] ? 0 : 10));
    if (caosOn('rave')) {                   // festa rave: canhões de luz coloridos no ritmo da batida
      const BEAT = 0.43, cores = ['#ff3df2', '#3df2ff', '#fff23d', '#7dff3d', '#ff7a3d'];
      if (t - beatAt >= BEAT) {
        beatAt = t; beatN++;
        if (!(typeof Som !== 'undefined' && Som.play('batida', { hat: beatN % 2 ? BEAT / 2 : 0 }))) {
          tone(150, 40, 0.18, 0.12, 'sine');
          if (beatN % 2) tone(7000, 6000, 0.03, 0.015, 'square', BEAT / 2);
        }
      }
      const pulse = 1 - Math.min(1, (t - beatAt) / 0.43);
      for (let k = 0; k < 4; k++) {
        const x = W / 2 + Math.cos(t * 0.9 + k * 1.57) * W * 0.36, y = H / 2 + Math.sin(t * 1.3 + k * 1.57) * H * 0.36;
        const c = cores[(beatN + k) % cores.length], r = 80 + pulse * 30;
        aura(x, y, c, r); aura(x, y, c, r * 0.6);
      }
      if (pulse > 0.85 && !Painel.prefs.lightFx) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(0, 0, W, H); }
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.life -= dt;
      if (f.life <= 0) { flashes.splice(i, 1); continue; }
      const gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 0.7);
      gr.addColorStop(0, `rgba(${f.col},${0.45 * f.life / f.max})`); gr.addColorStop(1, `rgba(${f.col},0)`);
      ctx.fillStyle = gr; ctx.fillRect(f.x - f.r, f.y - f.r, 2 * f.r, 2 * f.r);
    }
    // poças de luz quente das lâmpadas, velas e janelas: halo largo + miolo forte que tremula (some no apagão)
    if (blackout < 0.95) for (const l of lamps) {
      const fl = 1 + Math.sin(t * 9 + l.ph) * 0.06 + (rnd(Math.floor(t * 14), l.ph) > 0.93 ? -0.12 : 0);
      const k = (1 - blackout) * fl, r = Math.round((l.r || 62) * 0.7);
      const gr = ctx.createRadialGradient(l.x, l.y + 4, 0, l.x, l.y + 4, r);
      gr.addColorStop(0, `rgba(${look.light},${0.17 * k})`); gr.addColorStop(1, `rgba(${look.light},0)`);
      ctx.fillStyle = gr; ctx.fillRect(l.x - r, l.y + 4 - r, 2 * r, 2 * r);
      const rc = Math.max(4, Math.round(r * 0.28));
      const core = ctx.createRadialGradient(l.x, l.y + 2, 0, l.x, l.y + 2, rc);
      core.addColorStop(0, `rgba(255,236,190,${0.3 * k})`); core.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = core; ctx.fillRect(l.x - rc, l.y + 2 - rc, 2 * rc, 2 * rc);
    }
    // apagão: luzes de emergência vermelhas piscando nas lâmpadas
    if (blackout > 0.4) {
      const on = Math.sin(t * 5) > 0.2;
      for (const [n, l] of lamps.entries()) if (n % 3 === 0 && on) aura(l.x, l.y, '#ff2a2a', 26 * blackout);
    }
    // brilho especular dos tiros (cor da arma; plasma brilha mais)
    for (const [bx, by, gun] of cur) {
      const def = G && G.GUNS[gun];
      if (!def) continue;
      aura(bx, by, def.color, def.name === 'PLASMA' ? 18 : 9);
      if (def.name === 'PLASMA') aura(bx, by, '#ffffff', 6);
    }
    // vaga-lumes / poeira no ar
    for (const m of motes) {
      m.y -= m.sp * dt; m.x += Math.sin(t * 0.7 + m.ph) * dt * 4;
      if (m.y < -2) { m.y = H + 2; m.x = Math.random() * W; }
      const a = 0.25 + 0.25 * Math.sin(t * 2 + m.ph);
      ctx.fillStyle = `rgba(${look.mote},${a})`; ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
    ctx.restore();
    if (caosOn('cafe')) for (const p of info.view.players) if (p.al) {   // hora do café: fumacinha na cabeça
      const me = p.id === info.myId, x = me ? info.me.x : p.x, y = (me ? info.me.y - info.myJz : p.y - p.jz) - 20;
      for (let i = 0; i < 3; i++) {
        const k = (t * 1.4 + i / 3 + p.id * 0.37) % 1;
        ctx.fillStyle = `rgba(245,236,220,${0.9 * (1 - k)})`;
        ctx.fillRect(Math.round(x + Math.sin(k * 6 + i * 2) * 3), Math.round(y - k * 14), 2, 2);
      }
    }

    // vinheta + dano + vida baixa + abate
    ctx.drawImage(vignette, 0, 0);
    const meP = (info.latest.p || []).find(p => p.id === info.myId);
    if (dmg > 0) { dmg -= dt; edge(ctx, `rgba(200,20,20,${Math.max(0, dmg) * 1.1})`); }
    if (meP && meP.al && meP.hp <= 34) {
      beat += dt;
      const pulse = Math.max(0, Math.sin(beat * 6.5)) ** 4;
      edge(ctx, `rgba(160,0,0,${0.15 + pulse * 0.3})`);
      if (beat > 0.97) { beat = 0; if (!(typeof Som !== 'undefined' && Som.play('coracao'))) { tone(70, 50, 0.12, 0.12, 'sine'); tone(65, 45, 0.1, 0.08, 'sine', 0.16); } }
    } else beat = 0;
    drawBalloons(ctx, dt, t, info);   // balões de emote presos ao jogador (escala do mundo)
    if (killFlash > 0) { killFlash -= dt; ctx.fillStyle = `rgba(255,255,255,${Math.max(0, killFlash) * 1.2})`; ctx.fillRect(0, 0, W, H); }
    if (meP && meP.al) killedBy = null;
  }
  function edge(ctx, col) {
    const gr = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.6);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, col);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  }

  // ---------- desenho: tela (depois do HUD) ----------
  function text(ctx, s, x, y, c, size, outline = 3) {
    ctx.font = `bold ${size}px "Courier New", monospace`; ctx.textAlign = 'center';
    ctx.fillStyle = '#000';
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) ctx.fillText(s, x + dx * outline / 2, y + dy * outline / 2);
    ctx.fillStyle = c; ctx.fillText(s, x, y);
  }
  // ---------- aviso de conquista (um por vez, embaixo, acima da barra do HUD) ----------
  const TOAST = 3.6, toasts = [];
  function drawToasts(ctx, dt, t) {
    const q = toasts[0];
    if (!q) return;
    q.life -= dt;
    if (q.life <= 0) { toasts.shift(); return; }
    if (!q.played) {                     // trombetinha quando o aviso aparece: arpejo subindo + brilho
      q.played = true;
      if (!(typeof Som !== 'undefined' && Som.play('conquista'))) {
        [392, 523, 659, 784].forEach((f, i) => tone(f, f * 1.005, 0.11, 0.055, 'square', i * 0.08));
        tone(1568, 2093, 0.35, 0.03, 'triangle', 0.34);
      }
    }
    const age = q.max - q.life, slide = Math.min(1, age / 0.25, q.life / 0.3);
    const w = 236, h = 34, x = Math.round(W / 2 - w / 2), y = Math.round(H - 70 - (h + 8) * slide);   // acima do "PROTEGIDO"
    ctx.save();
    ctx.globalAlpha = Math.max(0, slide);
    const tx = x + 8, ty = y + 7;
    if (window.Hud) {                    // HD-2D: moldura com faixa dourada e o emblema da conquista
      Hud.panel(ctx, x, y, w, h, { accent: '#f1c40f', fill: '#1c2333', alpha: 1 });
      Hud.drawBadge(ctx, q.def.id, 'ouro', x + 15, y + h / 2, 1);
    } else {
      ctx.fillStyle = '#000'; ctx.fillRect(x + 3, y + 3, w, h);
      ctx.fillStyle = '#1d1630'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#f1c40f'; ctx.fillRect(x, y, w, 2); ctx.fillRect(x, y + h - 2, w, 2); ctx.fillRect(x, y, 2, h); ctx.fillRect(x + w - 2, y, 2, h);
      const gold = '#ffd84a', dark = '#b8860b';    // troféu pixelado
      ctx.fillStyle = gold; ctx.fillRect(tx + 2, ty, 12, 8); ctx.fillRect(tx, ty + 1, 2, 4); ctx.fillRect(tx + 14, ty + 1, 2, 4);
      ctx.fillStyle = dark; ctx.fillRect(tx + 6, ty + 8, 4, 4); ctx.fillRect(tx + 3, ty + 12, 10, 3);
      ctx.fillStyle = '#fff6c2'; ctx.fillRect(tx + 4, ty + 1, 2, 4);
    }
    if (Math.sin(t * 9) > 0.3) { ctx.fillStyle = '#fff'; ctx.fillRect(tx + 16, ty - 2, 1, 3); ctx.fillRect(tx + 15, ty - 1, 3, 1); }
    ctx.textAlign = 'left';
    ctx.font = 'bold 7px "Courier New", monospace'; ctx.fillStyle = '#f1c40f'; ctx.fillText('CONQUISTA!', x + 30, y + 10);
    ctx.font = 'bold 11px "Courier New", monospace'; ctx.fillStyle = '#fff'; ctx.fillText(q.def.n, x + 30, y + 21);
    ctx.font = '7px "Courier New", monospace'; ctx.fillStyle = '#c9c2db'; ctx.fillText(q.def.d, x + 30, y + 30);
    ctx.restore();
  }
  function screen(ctx, dt, t, info) {
    if (drawMatchHud(ctx, dt, t, info)) { drawToasts(ctx, dt, t); return; }   // tela de resultado cobre todo o resto
    // marcador de acerto em volta da mira
    if (hitmarker > 0) {
      hitmarker -= dt;
      const mp = info.mouseHud || info.mouse;
      const x = Math.round(mp.x), y = Math.round(mp.y), d = hitmarkerKill ? 6 : 5;
      ctx.fillStyle = hitmarkerKill ? '#ff3b3b' : '#ffffff';
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(x - d - i, y - d - i, 1, 1); ctx.fillRect(x + d + i, y - d - i, 1, 1);
        ctx.fillRect(x - d - i, y + d + i, 1, 1); ctx.fillRect(x + d + i, y + d + i, 1, 1);
      }
    }
    // anúncios grandes
    let by = 64;
    for (let i = banners.length - 1; i >= 0; i--) {
      const b = banners[i]; b.life -= dt;
      if (b.life <= 0) { banners.splice(i, 1); continue; }
      const age = b.max - b.life;
      const pop = age < 0.15 ? 1.6 - age / 0.15 * 0.6 : 1;
      if(b.big && b.key!==b.text && b.key!=='go') {
        ctx.save();ctx.translate(W/2,by-19);ctx.scale(pop,pop);
        ctx.fillStyle='#b44d4f';ctx.fillRect(-4,1,3,8);ctx.fillRect(1,1,3,8);
        ctx.rotate(Math.PI/4);ctx.fillStyle='#ffbc43';ctx.fillRect(-5,-5,10,10);
        ctx.fillStyle='#fff2aa';ctx.fillRect(-3,-3,6,6);ctx.restore();
      }
      const size = Math.round((b.big ? 16 : 11) * pop);
      ctx.globalAlpha = Math.min(1, b.life * 2);
      text(ctx, b.text, W / 2 + (age < 0.15 ? (Math.random() - 0.5) * 3 : 0), by, b.color || '#fff', size);
      ctx.globalAlpha = 1;
      by += b.big ? 22 : 16;
    }
    // quem te abateu
    const meP = (info.latest.p || []).find(p => p.id === info.myId);
    // aviso de proteção por inatividade
    if (meP && meP.al && meP.ip) {
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 4);
      text(ctx, 'PROTEGIDO', W / 2, H - 46, '#9fe8ff', 12, 2);
      text(ctx, 'aperte qualquer tecla ou botão para entrar na luta', W / 2, H - 34, '#e8e3d3', 8, 2);
      ctx.globalAlpha = 1;
    }
    if (meP && !meP.al && killedBy && !info.latest.res && !(window.Killcam && Killcam.active)) text(ctx, `abatido por ${killedBy.name}`, W / 2, H / 2 + 30, killedBy.c || '#fff', 10, 2);
    drawRain(ctx, dt);
    drawWheel(ctx, dt);
    drawToasts(ctx, dt, t);
  }

  // ================== PARTIDA, VOTAÇÃO E EMOTES ==================
  let lastInfo = null, lastTick = -1;
  const balloons = new Map();          // id -> {i, life}
  const notes = [];
  // textos em GAME.EMOTES (shared.js); aqui só cor, som e os ícones pixelados
  const EMOTE_COLS = ['#2ecc71', '#f1c40f', '#ff5a5a', '#c79bff', '#9a93ad', '#ff9a3c', '#7fc8ff', '#ff5ad1', '#5ee0c0',
    '#e8e3d3', '#ff7b2e', '#ff4d6d'];
  const ICON_PAL = { k: '#120e1a', w: '#f4efe4', g: '#b9b2c8', r: '#e8323c', o: '#ff8a2a', y: '#ffd84a', d: '#a3172a', p: '#ff7b8f' };
  const ICONS = {
    CAVEIRA: ['..kkkkk..', '.kwwwwwk.', 'kwwwwwwwk', 'kwkkwkkwk', 'kwkkwkkwk', 'kgwwkwwgk', '.kgwwwgk.', '..kwkwk..', '..kkkkk..'],
    FOGO: ['....r....', '...rr..r.', '..rror.r.', '.rrooorr.', '.rooyoor.', 'rroyyyorr', 'rooyyyoor', '.rooyoor.', '..rrrrr..'],
    'CORAÇÃO PARTIDO': ['.kk...kk.', 'kprk.kddk', 'krrrk.ddk', 'krrk.kddk', '.krrk.dk.', '..krk.k..', '...k.k...', '....k....'],
  };
  function drawIcon(ctx, name, cx, cy, s = 1) {
    const rows = ICONS[name]; if (!rows) return;
    const x0 = Math.round(cx - rows[0].length * s / 2), y0 = Math.round(cy - rows.length * s / 2);
    rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) {
      const c = ICON_PAL[row[x]]; if (!c) continue;
      ctx.fillStyle = c; ctx.fillRect(x0 + x * s, y0 + y * s, s, s);
    } });
  }
  const emoteList = () => (window.GAME && window.GAME.EMOTES) || ['GG!', 'KKKKK', 'VEM!', '♪ ♫'];
  const emoteOf = i => { const text = emoteList()[i] ?? emoteList()[0]; return { text, col: EMOTE_COLS[i] || '#fff', icon: ICONS[text] ? text : null }; };
  // largura de um emote (ícone ou texto) com a fonte já escolhida
  const emoteW = (ctx, e, s = 1) => e.icon ? ICONS[e.icon][0].length * s : Math.ceil(ctx.measureText(e.text).width);
  function emoteSound(i, mine, delay = 0, pitch = 1) {
    const v = mine ? 0.07 : 0.045;
    const t = (a, b, d, vol, type, w = 0) => tone(a * pitch, b * pitch, d, vol, type, delay + w);
    if (i === 0) { t(660, 660, 0.09, v, 'square'); t(990, 990, 0.14, v, 'square', 0.1); }
    else if (i === 1) for (let k = 0; k < 5; k++) t(700 - k * 40, 520 - k * 40, 0.07, v, 'square', k * 0.08);
    else if (i === 2) { t(300, 600, 0.12, v * 1.2, 'sawtooth'); t(600, 900, 0.12, v, 'sawtooth', 0.13); }
    else if (i === 3) [523, 659, 784, 659, 523, 784].forEach((f, k) => t(f, f, 0.1, v, 'triangle', k * 0.12));
    else if (i === 4) { t(392, 392, 0.3, v, 'triangle'); t(294, 294, 0.5, v, 'triangle', 0.3); }       // F: luto
    else if (i === 5) { t(760, 560, 0.12, v, 'square'); t(520, 260, 0.22, v, 'square', 0.15); }         // "ih, vacilou"
    else if (i === 6) t(460, 300, 0.35, v, 'triangle');                                                 // "foi mal..."
    else if (i === 7) [392, 523, 659, 784].forEach((f, k) => t(f, f * 1.02, 0.07, v, 'square', k * 0.05)); // BORA!
    else if (i === 8) { t(520, 470, 0.3, v * 0.9, 'sine'); t(470, 420, 0.4, v * 0.9, 'sine', 0.3); }  // calma
    else if (i === 9) { t(330, 160, 0.4, v, 'sawtooth'); t(320, 150, 0.4, v * 0.6, 'sawtooth', 0.02); } // caveira: assombração
    else if (i === 10) for (let k = 0; k < 7; k++) { const f = 900 + Math.random() * 1400; t(f, f * 0.6, 0.03, v * 0.8, 'square', k * 0.045); } // fogo: estalos
    else { t(660, 620, 0.15, v, 'triangle'); t(560, 300, 0.45, v, 'triangle', 0.16); }                // coração partido
  }
  function posOf(info, id) {
    const p = info.view.players.find(q => q.id === id);
    if (!p || !p.al) return null;
    const me = id === info.myId;
    return { x: me ? info.me.x : p.x, y: (me ? info.me.y : p.y) - (me ? info.myJz : p.jz) };
  }
  function drawBalloons(ctx, dt, t, info) {
    for (const [id, b] of balloons) {
      b.life -= dt;
      if (b.life <= 0) { balloons.delete(id); continue; }
      const pos = posOf(info, id);
      if (!pos) continue;
      const e = b.text ? { text: b.text, col: b.col } : emoteOf(b.i);
      const age = b.max - b.life, pop = age < 0.1 ? 0.5 + age * 6.5 : age < 0.2 ? 1.15 - (age - 0.1) * 1.5 : 1;   // abre passando um pouco do tamanho
      const ri = (b.i === 1 || b.i === 5) && age < 1.8 ? Math.sin(age * 45) * 0.7 : b.i === 9 ? Math.sin(age * 60) * 0.5 : 0;   // risada e medo sacodem o balão
      const x = Math.round((pos.x + ri) * 3) / 3, y = Math.round((pos.y - 34 - Math.sin(age * 10) * 0.6) * 3) / 3;
      ctx.save(); ctx.translate(x, y); ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, b.life * 3);
      ctx.font = 'bold 9px "Courier New", monospace'; ctx.textAlign = 'center';
      const w = emoteW(ctx, e) + 8, top = e.icon ? -12 : -9, hh = e.icon ? 16 : 13;   // ícone: balão um pouco mais alto
      ctx.fillStyle = '#120e1a'; ctx.fillRect(-w / 2 - 1, top, w + 2, hh); ctx.fillRect(-2, 4, 5, 2); ctx.fillRect(-1, 6, 3, 1);
      ctx.fillStyle = '#f4efe4'; ctx.fillRect(-w / 2, top + 1, w, hh - 2); ctx.fillRect(-1, 3, 3, 2); ctx.fillRect(0, 5, 1, 1);
      if (e.icon) drawIcon(ctx, e.icon, 0, -4);
      else { ctx.fillStyle = e.col === '#f1c40f' ? '#b08a00' : e.col; ctx.fillText(e.text, 0, 1); }
      ctx.restore(); ctx.globalAlpha = 1;
      soltaPedacinhos(b, age, dt, pos);
    }
    for (let k = notes.length - 1; k >= 0; k--) {
      const n = notes[k]; n.life -= dt;
      if (n.life <= 0) { notes.splice(k, 1); continue; }
      n.vy += n.g * dt; n.x += (n.vx + Math.sin(n.life * 9) * n.zig) * dt; n.y += n.vy * dt;
      ctx.globalAlpha = Math.min(1, n.life / n.max * 2); desenhaPedacinho(ctx, n); ctx.globalAlpha = 1;
    }
  }
  // ---- pedacinhos que cada emote solta em volta do jogador (alinhados em 1/3 de pixel do mundo)
  // por emote: [tipo, por segundo, espalha x, altura de onde sai, vx, vy, gravidade, ziguezague, vida, no começo de uma vez]
  const PEDACINHOS = {
    0: ['confete', 14, 14, 14, 34, -46, 95, 6, 1, 16], 1: ['ha', 4.5, 20, 12, 16, -16, 0, 0, 0.9, 2], 2: ['vento', 9, 22, 8, -30, 0, 0, 0, 0.4, 2],
    3: ['nota', 5, 20, 9, 6, -17, 0, 12, 1.1, 2], 4: ['petala', 4, 26, 19, 3, 11, 0, 10, 1.5, 3], 5: ['ha', 4, 20, 12, 16, -16, 0, 0, 0.9, 1],
    6: ['suor', 4, 13, 14, 18, -16, 75, 0, 0.6, 1], 7: ['raio', 8, 22, 5, 0, -30, 0, 0, 0.5, 5], 8: ['onda', 1.6, 0, -4, 0, 0, 0, 0, 1, 1],
    9: ['suor', 7, 13, 14, 28, -18, 75, 0, 0.5, 3], 10: ['fogo', 30, 18, 0, 3, -28, -10, 14, 0.65, 8], 11: ['caco', 3, 14, 13, 20, -22, 75, 0, 0.9, 5],
  };
  function soltaPedacinhos(b, age, dt, pos) {
    const d = PEDACINHOS[b.i]; if (!d) return;
    const [tipo, taxa, esp, alt, vx, vy, g, zig, vida, comeco] = d, leve = Painel.prefs.lightFx;
    let n = Math.random() < dt * taxa * (leve ? 0.4 : 1) ? 1 : 0;
    if (!b.solto) { b.solto = true; n += leve ? Math.ceil(comeco / 3) : comeco; }
    if (b.life < 0.4) return;                                   // para de soltar quando o balão está sumindo
    while (n-- > 0) {
      const a = Math.random() - 0.5, lado = tipo === 'fogo' || tipo === 'petala' ? a : a / 2 + Math.sign(a) * 0.25, sinal = lado * 2;                        // sai dos lados: não cobre o rosto nem o nome
      notes.push({ tipo, x: pos.x + lado * esp, y: pos.y + 7 - alt - (tipo === 'fogo' ? 0 : Math.random() * 5), vx: vx * sinal, vy: vy * (0.7 + Math.random() * 0.6), g, zig, life: vida, max: vida, q: Math.floor(Math.random() * 5) });
    }
  }
  const CONFETE = ['#ff4f6a', '#ffd23e', '#3fc8ff', '#5ae07a', '#c86aff'];
  const MAPINHAS = {                                            // x = cor cheia, o = contorno, b = brilho
    nota: ['..xxxx', '..xbbx', '..x..x', '..x..x', 'xxx.xx', 'xxx.xx', '.x....'], ha: ['x.x..x.', 'x.x.x.x', 'xxx.xxx', 'x.x.x.x', 'x.x.x.x'],
    suor: ['.x.', '.x.', 'xbx', 'xxx', '.x.'], petala: ['.xx', 'xbx', 'xx.'], raio: ['..x', '.x.', 'xxx', '.x.', 'x..'], caco: ['x.x.', 'xbx.', 'xxxx', '.xx.', '..x.'],
  };
  const COR_P = { nota: ['#c79bff', '#ffffff'], ha: ['#ffd23e', '#fff'], suor: ['#5ac0ff', '#eafaff'], petala: ['#ff9ab8', '#fff0f5'], raio: ['#ffe14a', '#fff'], caco: ['#ff4f6a', '#ffd0d8'] };
  function desenhaPedacinho(ctx, n) {
    const u = 2 / 3, x = Math.round(n.x * 3) / 3, y = Math.round(n.y * 3) / 3, k = n.life / n.max;
    if (n.tipo === 'confete') { ctx.fillStyle = CONFETE[n.q]; const vira = Math.floor(n.life * 12 + n.q) % 2; ctx.fillRect(x, y, vira ? 5 / 3 : 1, vira ? 1 : 5 / 3); return; }
    if (n.tipo === 'vento') { ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 6 * k + 1, u); return; }
    if (n.tipo === 'fogo') { const r = Math.max(u, Math.round(9 * k) / 3); ctx.fillStyle = k > 0.88 ? '#fff0a0' : k > 0.6 ? '#ffb02e' : k > 0.3 ? '#ff6a2a' : '#a03a3a'; ctx.fillRect(x - r / 2, y - r / 2, r, r); return; }
    if (n.tipo === 'onda') {                                    // anel que se abre no chão
      ctx.strokeStyle = '#8af0d8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(x, y - 4, 5 + (1 - k) * 13, 2 + (1 - k) * 5, 0, 0, Math.PI * 2); ctx.stroke(); return;
    }
    const m = MAPINHAS[n.tipo], [c, b] = COR_P[n.tipo], w = m[0].length;
    ctx.fillStyle = '#2a1430';                                  // contorno escuro: lê em qualquer chão
    for (let j = 0; j < m.length; j++) for (let i = 0; i < w; i++) if (m[j][i] !== '.') ctx.fillRect(x + i * u - 1 / 3, y + j * u - 1 / 3, u + 2 / 3, u + 2 / 3);
    for (let j = 0; j < m.length; j++) for (let i = 0; i < w; i++) if (m[j][i] !== '.') { ctx.fillStyle = m[j][i] === 'b' ? b : c; ctx.fillRect(x + i * u, y + j * u, u, u); }
  }
  // emote em andamento (índice de C.EMOTES) para a pose do corpo em skins.js
  function activeEmote(id) { const b = balloons.get(id); return b && b.i >= 0 ? b.i : undefined; }
  // segundos desde que o emote começou (a sequência de quadros parte daí)
  function emoteT(id) { const b = balloons.get(id); return b ? b.max - b.life : 0; }
  function bobOf(id, t) {
    const b = balloons.get(id), q = b && b.i >= 0 && window.SKINS && SKINS.quadroEmote ? SKINS.quadroEmote(b.i, b.max - b.life) : null;
    if (q && q.pulo) return q.pulo;
    return caosOn('rave') ? Math.abs(Math.sin((t - beatAt) * Math.PI / 0.43)) * 2 : 0;
  }

  // miniatura de cada mapa (1 pixel por tile). Pintar uma leva uns 20 ms: na tela de resultado sai no máximo uma por
  // quadro (todas juntas travavam o jogo quando a partida acabava); enquanto não está pronta, devolve null
  let podePintar = true;
  const thumbs = new Map();
  function thumb(i) {
    if (thumbs.has(i)) return thumbs.get(i);
    if (!podePintar) return null;
    podePintar = false;
    if (window.Objetos && Objetos.adianta(window.GAME.MAPS[i])) return null;   // primeiro os objetos do mapa, também um por quadro
    const def = window.GAME.MAPS[i], c = document.createElement('canvas'); c.width = 40; c.height = 24;
    const g = c.getContext('2d');
    def.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      g.fillStyle = ch === '#' ? '#5e5280' : ch === 'S' ? '#6fb6e0' : (x + y) % 2 ? '#2a3b2c' : '#283829';
      g.fillRect(x, y, 1, 1);
    }));
    if(def.theme){ c.width=320;c.height=192;Ambiente.preview(c,i); }
    thumbs.set(i, c); return c;
  }
  const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const cards = [];                    // retângulos clicáveis dos votos
  // cartão SURPRESA: faixas coloridas correndo e um "?" grande pulando
  function surpriseCard(ctx, x, y, w, h, t) {
    const cores = window.GAME.SURPRESAS.map(s => s.color);
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = cores[Math.floor(i / 4 + t * 6) % cores.length] + '55';
      ctx.fillRect(x + i, y, 4, h);
    }
    ctx.fillStyle = 'rgba(13,11,20,.55)'; ctx.fillRect(x, y, w, h);
    const s = h > 40 ? 40 : 22, jump = Math.round(Math.abs(Math.sin(t * 4)) * (h > 40 ? 5 : 3));
    text(ctx, '?', x + w / 2, y + h / 2 + s / 3 - jump, '#ffe18b', s, 3);
  }

  function drawMatchHud(ctx, dt, t, info) {
    const m = info.latest.match, G2 = window.GAME;
    if (!m) return;
    const [phase, time, limit, next] = m;
    cards.length = 0;
    if (phase === 2 && info.latest.res) { drawResults(ctx, dt, t, info, info.latest.res, next); return true; }
    // painel do topo: tempo, meta e líder
    const ps = info.latest.p || [];
    const md = info.latest.md || {}, def = G2.modeOf(md.id);
    const round = md.rd;                 // eliminação: [rodada, fase 0/1/2, segundos, último vencedor]
    let label;
    const h=info.latest.horde;
    if(h) label='HORDA  •  '+(h.rest?'ONDA '+(h.wave+1)+' EM '+h.rest+'s':'ONDA '+h.wave+'/10   •   '+h.left+' RESTANTES')+(h.boost?'  •  DIFICULDADE +'+h.boost+'%':'')+'  •  '+G2.mapName;
    else if (phase === 1) label = `TREINO • ${G2.mapName} • chame os amigos!`;
    else if (round) label = `RODADA ${round[0]}  •  ${round[1] === 0 ? 'PREPARAR ' + round[2] + 's' : round[1] === 1 ? fmt(round[2]) : 'FIM DA RODADA'}  •  VENCE QUEM FIZER ${limit}  •  ${G2.mapName}`;
    else {
      // líder individual: pela pontuação do modo (arma, pontos) ou por abates
      const by = p => (p.sc !== undefined ? p.sc : p.k);
      const top = ps.filter(p => !String(p.n).startsWith('[BOT]')).reduce((a, p) => (!a || by(p) > by(a) ? p : a), null);
      const lead = md.ts ? '' : top && by(top) > 0 ? `  •  LÍDER ${top.n} ${md.id === 'corrida' ? 'arma ' : ''}${by(top)}` : '';
      label = `${def.short}  •  ${fmt(time)}  •  META ${limit} ${def.unit}  •  ${G2.mapName}${lead}`;
    }
    ctx.font = 'bold 8px "Courier New", monospace';
    const w = Math.ceil(ctx.measureText(label).width) + 14;
    const lineCol = phase === 1 ? '#9a93ad' : time <= 30 ? '#ff5a5a' : '#f1c40f';
    if (window.Hud) Hud.panel(ctx, W / 2 - w / 2, 18, w, 13, { alpha: 0.86 });
    else { ctx.fillStyle = 'rgba(13,11,20,.78)'; ctx.fillRect(W / 2 - w / 2, 18, w, 13); }
    ctx.fillStyle = lineCol; ctx.fillRect(W / 2 - w / 2, 30, w, 1);
    text(ctx, label, W / 2, 27, phase === 1 ? '#c9c2db' : time <= 30 && !round ? '#ff8a8a' : '#fff', 8, 1);
    // placar dos times embaixo do painel
    if (phase === 0 && md.ts) {
      const T = G2.TEAMS, bw = 74, y = 33;
      for (const team of [0, 1]) {
        const x = team ? W / 2 + 2 : W / 2 - bw - 2;
        if (window.Hud) Hud.panel(ctx, x, y, bw, 14, { alpha: 0.88 });
        else { ctx.fillStyle = 'rgba(13,11,20,.82)'; ctx.fillRect(x, y, bw, 14); }
        ctx.fillStyle = T[team].color; ctx.fillRect(team ? x : x + bw - 3, y, 3, 14);
        ctx.fillStyle = T[team].color + '55'; ctx.fillRect(x, y + 12, Math.round(bw * Math.min(1, md.ts[team] / limit)), 2);
        text(ctx, `${team ? '' : T[0].name + ' '}${md.ts[team]}${team ? ' ' + T[1].name : ''}`, x + bw / 2, y + 10, T[team].color, 8, 1);
      }
    }
    // pílulas embaixo do painel: surpresa da partida, evento do caos, chapéu (uma embaixo da outra)
    let pillY = phase === 0 && md.ts ? 50 : 35;
    const pill = (label, color, frac = 1, show = true) => {
      ctx.font = 'bold 8px "Courier New", monospace';
      const cw = Math.ceil(ctx.measureText(label).width) + 12;
      if (window.Hud) Hud.panel(ctx, W / 2 - cw / 2, pillY, cw, 12, { alpha: 0.86 });
      else { ctx.fillStyle = 'rgba(13,11,20,.8)'; ctx.fillRect(W / 2 - cw / 2, pillY, cw, 12); }
      ctx.fillStyle = color; ctx.fillRect(W / 2 - cw / 2, pillY + 11, Math.round(cw * frac), 1);
      if (show) text(ctx, label, W / 2, pillY + 9, color, 8, 1);
      pillY += 15;
    };
    const su = G2.SURPRESAS[info.latest.su];
    if (su && phase !== 2) pill(`SURPRESA: ${su.name}`, su.color);
    const cz = caosOf(info.latest);
    if (cz && phase !== 2)
      pill(cz.on ? `${cz.def.name}  ${cz.left}s` : `CLIMA EM ${cz.left}: ${cz.def.name}`, cz.def.color,
        cz.on ? cz.left / G2.CAOS_TIME : 1, cz.on || Math.floor(t * 4) % 2);
    const hat = info.latest.hat;
    if (hat && hat[2] && phase !== 2) {
      const holder = ps.find(p => p.id === hat[2]);
      pill(hat[2] === info.myId ? `SEU CHAPÉU: +1 PONTO EM ${hat[3]}s` : `CHAPÉU: ${holder ? holder.n : '?'} (+1 em ${hat[3]}s)`,
        '#f1c40f', 1 - hat[3] / G2.HAT.every);
    }
    // contagem final
    if (phase === 0 && !round && def.time && time <= 10 && time > 0) {
      if (time !== lastTick) { lastTick = time; if (!(typeof Som !== 'undefined' && Som.play('contagem', { last: time <= 3 }))) tone(900, 900, 0.06, 0.05, 'square'); }
      const k = (t * 2) % 1;
      ctx.globalAlpha = 0.85 - k * 0.5;
      text(ctx, String(time), W / 2, H / 2 - 40, '#ff5a5a', Math.round(34 + k * 10), 3);
      ctx.globalAlpha = 1;
    }
  }

  // confete caindo devagar no alto da tela de resultado (posições fixas por índice, sem aleatório por quadro)
  const CONF = ['#ff5a5a', '#ffd36b', '#62fdb1', '#6fb6ff', '#c79bff', '#ff9a3c'];
  function confetti(ctx, t) {
    for (let i = 0; i < 46; i++) {
      const sx = (i * 137.5) % W, sp = 6 + (i * 7) % 9, y = ((i * 53) % 120 + t * sp) % 120 - 6;
      const x = sx + Math.sin(t * 1.3 + i) * 5, a = Math.max(0, 1 - y / 110);
      ctx.globalAlpha = 0.85 * a; ctx.fillStyle = CONF[i % CONF.length];
      const flip = Math.sin(t * 4 + i) > 0;
      ctx.fillRect(Math.round(x * 3) / 3, Math.round(y * 3) / 3, flip ? 2 : 1, flip ? 1 : 2);
    }
    ctx.globalAlpha = 1;
  }
  // pedestal de metal (ouro/prata/bronze): tampo largo, corpo com luz à esquerda, placa escura para a colocação
  function pedestal(ctx, cx, base, h, col, first, t) {
    const HD = window.HD2D, c = HD.hex2rgb(col), u = 1 / 3, x = cx - 28, top = base - h;
    const rgb = a => `rgb(${a.map(Math.round).join(',')})`;
    const lite = rgb(HD.mix(c, HD.LIGHT, 0.4)), dark = rgb(HD.mix(HD.mul(c, 0.55), HD.SHADE, 0.35)), mid = rgb(HD.mul(c, 0.82));
    if (first) {                                        // luz atrás do campeão
      const a = 0.035 + 0.012 * Math.sin(t * 3);       // feixe de luz que abre para baixo, em camadas finas
      for (let r = 0; r < 9; r++) { ctx.fillStyle = `rgba(255,220,120,${a})`; ctx.fillRect(cx - 8 - r * 3, top - 78 + r * 3, 16 + r * 6, 78 - r * 3); }
    }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x - 2, base, 60, 2);              // sombra no chão
    ctx.fillStyle = Hud.OUT; ctx.fillRect(x - 1, top + 3, 58, h - 3 + 1 / 3);        // corpo
    ctx.fillStyle = mid; ctx.fillRect(x, top + 4, 56, h - 4);
    ctx.fillStyle = lite; ctx.fillRect(x, top + 4, 3, h - 4);
    ctx.fillStyle = dark; ctx.fillRect(x + 53, top + 4, 3, h - 4); ctx.fillRect(x, base - 2, 56, 2);
    for (let yy = top + 8; yy < base - 4; yy += 6) { ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x + 3, yy, 50, u); }
    ctx.fillStyle = Hud.OUT; ctx.fillRect(x - 3, top - 1, 62, 6);                      // tampo
    ctx.fillStyle = rgb(c); ctx.fillRect(x - 2, top, 60, 4);
    ctx.fillStyle = lite; ctx.fillRect(x - 2, top, 60, 1);
    ctx.fillStyle = rgb(HD.mix(c, [255, 255, 255], 0.7)); ctx.fillRect(x - 1, top, 30, u);
    ctx.fillStyle = dark; ctx.fillRect(x - 2, top + 4 - u, 60, u);
    if (h >= 22) {                                      // placa da colocação
      ctx.fillStyle = Hud.OUT; ctx.fillRect(cx - 12, top + 6, 24, 13);
      ctx.fillStyle = '#1c2333'; ctx.fillRect(cx - 12 + u, top + 6 + u, 24 - 2 * u, 13 - 2 * u);
      ctx.fillStyle = dark; ctx.fillRect(cx - 12 + u, top + 19 - 2 * u, 24 - 2 * u, u);
    }
  }
  // ---------- prêmios do vexame em pódio (até 3 por vez; com mais, alternam a cada 3 s) ----------
  // o primeiro prêmio fica no meio, mais alto, em ouro; os outros em prata (esquerda) e cobre (direita)
  const METAL = ['#d8a838', '#a8b0bc', '#c0703e'];
  function fitText(ctx, s, size, maxW) {
    ctx.font = `bold ${size}px "Courier New", monospace`;
    if (ctx.measureText(s).width <= maxW) return [s, size];
    if (size > 6) return fitText(ctx, s, size - 1, maxW);
    while (s.length > 2 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
    return [s + '…', size];
  }
  function sparkle(ctx, x, y, r, a) {
    ctx.globalAlpha = a; ctx.fillStyle = '#fff6c8';
    ctx.fillRect(x - r, y - 1 / 3, 2 * r, 2 / 3); ctx.fillRect(x - 1 / 3, y - r, 2 / 3, 2 * r);
    ctx.globalAlpha = 1;
  }
  function vexamePodium(ctx, t, awards, x, top, room) {
    const HD = window.HD2D, u = 1 / 3, rgb = a => `rgb(${a.map(Math.round).join(',')})`;
    const sc = room >= 74 ? 2 : 1.5, ms = 14 * sc, desc = room >= 67;
    const pages = Math.ceil(awards.length / 3), page = Math.floor(t / 3) % pages;
    const shown = awards.slice(page * 3, page * 3 + 3);
    const plateH = desc ? 29 : 21, h = ms + plateH + 17;
    Hud.panel(ctx, x, top, 336, h, { fill: '#1e2434', accent: '#ff9a3c' });
    ctx.font = 'bold 7px "Courier New", monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#ff9a3c';
    ctx.fillText('PRÊMIOS DO VEXAME' + (pages > 1 ? `  ${page + 1}/${pages}` : ''), x + 6, top + 10);
    const mid = x + 168, cols = shown.length === 1 ? [mid] : shown.length === 2 ? [mid - 56, mid + 56] : [mid, mid - 112, mid + 112];
    const metal = shown.length === 2 ? [0, 1] : [0, 1, 2];
    const bottom = top + h - 3;
    shown.forEach((a, k) => {
      const cx = cols[k], first = k === 0;
      const medTop = top + (first ? 11 : 15), plateTop = medTop + ms - 1, pw = 104, px = cx - pw / 2;
      const c = HD.hex2rgb(METAL[metal[k]]);
      // placa: faixa de metal com o título e corpo escuro com o nome e o motivo
      ctx.fillStyle = Hud.OUT; ctx.fillRect(px - u, plateTop - u, pw + 2 * u, bottom - plateTop + 2 * u);
      ctx.fillStyle = rgb(HD.mix(HD.mul(c, 0.32), [26, 33, 48], 0.5)); ctx.fillRect(px, plateTop, pw, bottom - plateTop);
      ctx.fillStyle = rgb(c); ctx.fillRect(px, plateTop, pw, 10);
      ctx.fillStyle = rgb(HD.mix(c, HD.LIGHT, 0.5)); ctx.fillRect(px, plateTop, pw, u); ctx.fillRect(px, plateTop, u, 10);
      ctx.fillStyle = rgb(HD.mix(HD.mul(c, 0.55), HD.SHADE, 0.35)); ctx.fillRect(px, plateTop + 10 - u, pw, u); ctx.fillRect(px + pw - u, plateTop, u, 10);
      ctx.fillStyle = Hud.OUT; ctx.fillRect(px, plateTop + 10, pw, u);
      const [title, ts] = fitText(ctx, a.t, 7, pw - 6);
      ctx.font = `bold ${ts}px "Courier New", monospace`; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillText(title, cx, plateTop + 8 + u);
      ctx.fillStyle = '#1a1424'; ctx.fillText(title, cx, plateTop + 8);
      const [name, ns] = fitText(ctx, a.n, 8, pw - 6);
      text(ctx, name, cx, plateTop + 19, a.c || '#fff', ns, 1);
      if (desc) { const [d, ds] = fitText(ctx, a.d, 7, pw - 6); text(ctx, d, cx, plateTop + 27, '#b8b2c8', ds, 1); }
      // medalhão em cima da placa
      if (first) {
        ctx.fillStyle = 'rgba(255,211,107,.10)';
        for (const r of [ms / 2 + 4, ms / 2 + 2]) { ctx.beginPath(); ctx.arc(cx, medTop + ms / 2, r, 0, Math.PI * 2); ctx.fill(); }
      }
      Hud.drawBadge(ctx, a.t, 'vexame', cx, medTop + ms / 2, sc);
      if (first) for (let i = 0; i < 3; i++) {
        const ph = (t * 1.4 + i / 3) % 1, sx = cx + [-ms / 2 - 5, ms / 2 + 5, ms / 2 + 2][i], sy = medTop + [4, 3, ms - 2][i];
        sparkle(ctx, sx, sy, 1 + Math.sin(ph * Math.PI) * 1.5, Math.sin(ph * Math.PI));
      }
    });
    ctx.textAlign = 'left';
  }
  function drawResults(ctx, dt, t, info, res, next) {
    const rows = res.rows || [];
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);            // escurece o monitor inteiro
    ctx.fillStyle = 'rgba(8,6,16,.86)'; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
    const win = res.win || (rows[0] && { n: rows[0].n, c: rows[0].c });
    const T = window.GAME.TEAMS;
    const title = !win ? 'FIM DE PARTIDA' : win.n === 'EMPATE' ? 'EMPATE!' : `${win.n} VENCEU!`;
    if (window.Hud) {
      confetti(ctx, t);
      ctx.font = 'bold 22px "Courier New", monospace';
      Hud.ribbon(ctx, W / 2, 14, Math.min(420, ctx.measureText(title).width + 28), 26);
    }
    text(ctx, title, W / 2, 34, win ? win.c : '#fff', 22, 3);
    const why = res.why || (res.reason === 'limit' ? `chegou a ${(info.latest.match || [])[2]} abates` : 'tempo esgotado');
    const score = res.ts ? `  •  ${T[0].name} ${res.ts[0]} × ${res.ts[1]} ${T[1].name}` : '';
    text(ctx, `${res.mode ? res.mode + '  •  ' : ''}${why}${score}  •  ${res.map}`, W / 2, 48, '#9a93ad', 8, 1);

    // pódio (2º, 1º, 3º)
    const slots = [[1, 95, 38, '#c0c0c8'], [0, 160, 56, '#f1c40f'], [2, 225, 26, '#cd7f32']];
    for (const [rank, cx, h, col] of slots) {
      const r = rows[rank]; if (!r) continue;
      const base = 214;
      if (window.Hud) pedestal(ctx, cx, base, h, col, rank === 0, t);
      else {
        ctx.fillStyle = col; ctx.fillRect(cx - 28, base - h, 56, h);
        ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(cx - 28, base - h + h - 4, 56, 4);
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(cx - 28, base - h, 56, 2);
      }
      text(ctx, `${rank + 1}º`, cx, base - h + 16, window.Hud ? col : '#1a1424', 12, window.Hud ? 1 : 0);
      // personagem grande em cima do bloco (pula de alegria o 1º)
      const hop = rank === 0 ? Math.abs(Math.sin(t * 5)) * 4 : 0;
      ctx.save(); ctx.translate(cx, base - h - 22 - hop); ctx.scale(2.4, 2.4);
      if (window.SKINS) SKINS.draw(ctx, { id: r.id, c: r.c, sk: r.sk }, 0, 0, { moving: false, t, jz: 0, flip: false, flash: 0,
        team: r.tm === 0 || r.tm === 1 ? T[r.tm].color : '' });
      ctx.restore();
      if (rank === 0) { // coroa
        const y = base - h - 66 - hop, x = cx;
        ctx.fillStyle = '#f1c40f'; ctx.fillRect(x - 9, y, 19, 6); ctx.fillRect(x - 9, y - 5, 3, 5); ctx.fillRect(x - 1, y - 7, 3, 7); ctx.fillRect(x + 7, y - 5, 3, 5);
        ctx.fillStyle = '#e74c3c'; ctx.fillRect(x, y + 2, 2, 2);
      }
      text(ctx, r.n, cx, base + 12, r.tm === 0 || r.tm === 1 ? T[r.tm].color : r.c, 9, 1);
      text(ctx, r.sc === undefined ? `${r.k} abates` : res.unit === 'armas' ? `arma ${r.sc}` : `${r.sc} ${res.unit}`, cx, base + 22, '#c9c2db', 7, 1);
    }

    if(rows.length) text(ctx,'★ DESTAQUE  •  '+rows[0].n,160,66,'#ffdb72',10,1);
    // tabela de estatísticas
    const scored = rows.some(r => r.sc !== undefined);
    const tx = 300, cols = [[scored ? (res.unit === 'armas' ? 'ARMA' : String(res.unit).toUpperCase()) : 'ABATES'], ['MORTES'], ['PRECISÃO'], ['SEQUÊNCIA'], [scored ? 'ABATES' : 'GRANADA']];
    const spacing = rows.length > 11 ? 9 : rows.length > 6 ? 10 : 13;   // 7+ jogadores: linhas mais juntas para caber o pódio do vexame
    if (window.Hud) {
      Hud.panel(ctx, tx - 6, 62, 336, 25 + rows.length * spacing, { fill: '#1c2333' });
      ctx.fillStyle = 'rgba(184,134,58,.45)'; ctx.fillRect(tx - 2, 77, 328, 1 / 3);
    } else { ctx.fillStyle = 'rgba(31,26,46,.9)'; ctx.fillRect(tx - 6, 62, 336, 25 + rows.length * spacing); }
    ctx.font = 'bold 7px "Courier New", monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#9a93ad';
    ctx.fillText('JOGADOR', tx, 74);
    cols.forEach(([h], i) => { ctx.textAlign = 'right'; ctx.fillText(h, tx + 150 + i * 44, 74); });
    // destaques
    const bestAcc = Math.max(...rows.map(r => r.acc)), bestStreak = Math.max(...rows.map(r => r.best));
    rows.forEach((r, k) => {
      const y = 87 + k * spacing, mine = r.id === info.myId;
      if (mine) { ctx.fillStyle = 'rgba(241,196,15,.12)'; ctx.fillRect(tx - 6, y - 8, 336, spacing); }
      ctx.fillStyle = r.tm === 0 || r.tm === 1 ? T[r.tm].color : r.c; ctx.fillRect(tx, y - 6, 5, 5);
      ctx.font = 'bold 8px "Courier New", monospace'; ctx.textAlign = 'left';
      ctx.fillStyle = mine ? '#f1c40f' : '#fff'; ctx.fillText(`${k + 1}. ${r.n}`, tx + 9, y);
      const vals = [scored ? r.sc ?? '-' : r.k, r.d, r.acc + '%', r.best, scored ? r.k : r.gk];
      vals.forEach((v, i) => {
        ctx.textAlign = 'right';
        ctx.fillStyle = (i === 2 && r.acc === bestAcc && bestAcc > 0) || (i === 3 && r.best === bestStreak && bestStreak > 1) ? '#62fdb1' : '#e8e3d3';
        ctx.fillText(String(v), tx + 150 + i * 44, y);
      });
    });

    // prêmios do vexame embaixo da tabela; se não couberem, alternam a cada 3 s
    const awards = res.awards || [];
    // começa logo abaixo da última linha da tabela (antes, com 8+ jogadores, cobria as últimas linhas)
    const top = 62 + 25 + rows.length * spacing + 6;
    const room = 240 - top, podium = window.Hud && awards.length && room >= 59;
    if (podium) vexamePodium(ctx, t, awards, tx - 6, top, room);
    else if (awards.length && 240 - top - 14 >= 12) {
      const fit = Math.floor((240 - top - 14) / 12);
      const pages = Math.ceil(awards.length / fit), page = Math.floor(t / 3) % pages;
      const shown = awards.slice(page * fit, page * fit + fit);
      if (window.Hud) Hud.panel(ctx, tx - 6, top, 336, 16 + shown.length * 12, { accent: '#ff9a3c', fill: '#1e2434' });
      else { ctx.fillStyle = 'rgba(31,26,46,.9)'; ctx.fillRect(tx - 6, top, 336, 16 + shown.length * 12); }
      ctx.font = 'bold 7px "Courier New", monospace'; ctx.textAlign = 'left'; ctx.fillStyle = '#ff9a3c';
      ctx.fillText('PRÊMIOS DO VEXAME' + (pages > 1 ? `  ${page + 1}/${pages}` : ''), tx, top + 10);
      shown.forEach((a, k) => {
        const y = top + 22 + k * 12;
        ctx.font = 'bold 8px "Courier New", monospace'; ctx.textAlign = 'left';
        if (window.Hud) Hud.drawBadge(ctx, a.t, 'vexame', tx + 4, y - 3, 2 / 3);
        ctx.fillStyle = '#ffe18b'; ctx.fillText(a.t, tx + (window.Hud ? 11 : 0), y);
        ctx.fillStyle = a.c || '#fff'; ctx.fillText(a.n, tx + 124, y);
        ctx.textAlign = 'right'; ctx.fillStyle = '#9a93ad'; ctx.fillText(a.d, tx + 326, y);
      });
    }

    // votação do próximo mapa
    podePintar = true;
    const choices = res.choices || [], votes = res.votes || [], mine = (res.mine || {})[info.myId];
    // até 3 opções: cartões grandes numa linha; mais que isso: grade compacta de 3 colunas
    const n = Math.min(choices.length, 9), big = n <= 3, perRow = big ? n : n>6?4:3, lines = Math.ceil(n / perRow);
    const keys = n > 1 ? `tecla 1–${n} ou clique` : 'tecla 1 ou clique';
    text(ctx, `VOTE NO PRÓXIMO MAPA  (${keys})`, W / 2, big ? 252 : 248, '#e8e3d3', 9, 1);
    const cw = big ? 150 : 150, ch = big ? 96 : 50, gap = big ? 16 : 10, gapY = 6, y0 = big ? 260 : 255;
    choices.slice(0, n).forEach((mi, k) => {
      const line = Math.floor(k / perRow), inLine = Math.min(perRow, n - line * perRow), col = k % perRow;
      const x = W / 2 - (inLine * cw + (inLine - 1) * gap) / 2 + col * (cw + gap), y = y0 + line * (ch + gapY);
      const chosen = mine === mi;
      const mp = info.mouseHud || info.mouse;
      const hover = mp.x >= x && mp.x <= x + cw && mp.y >= y && mp.y <= y + ch;
      cards.push({ x, y, w: cw, h: ch, map: mi });
      if (window.Hud) {
        if (chosen) {                                   // brilho dourado em volta do voto
          const a = 0.35 + 0.15 * Math.sin(t * 4);
          ctx.fillStyle = `rgba(255,211,107,${a})`; ctx.fillRect(x - 3, y - 3, cw + 6, ch + 6);
          ctx.fillStyle = `rgba(255,211,107,${a / 2})`; ctx.fillRect(x - 5, y - 2, cw + 10, ch + 4); ctx.fillRect(x - 2, y - 5, cw + 4, ch + 10);
        }
        Hud.panel(ctx, x, y, cw, ch, { fill: chosen ? '#3a3220' : hover ? '#283350' : mi < 0 ? '#2a2040' : '#1c2333', accent: chosen ? '#ffd36b' : hover ? '#8fb6ff' : null });
      } else {
        ctx.fillStyle = chosen ? '#3a3018' : hover ? '#2a2440' : '#1f1a2e'; ctx.fillRect(x, y, cw, ch);
        ctx.strokeStyle = chosen ? '#f1c40f' : hover ? '#c9c2db' : '#4a4063'; ctx.lineWidth = chosen ? 2 : 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
      }
      const tx0 = big ? x + 15 : x + 6, ty0 = big ? y + 8 : y + 7, tw = big ? 120 : 60, th = big ? 72 : 36;
      if (window.Hud) {                                 // moldura funda da miniatura
        ctx.fillStyle = Hud.OUT; ctx.fillRect(tx0 - 1, ty0 - 1, tw + 2, th + 2);
        ctx.fillStyle = Hud.GOLD.dk; ctx.fillRect(tx0 - 1, ty0 + th, tw + 2, 1 / 3); ctx.fillRect(tx0 + tw, ty0 - 1, 1 / 3, th + 2);
      }
      const prev = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
      if (mi < 0) surpriseCard(ctx, big ? x + 15 : x + 6, big ? y + 8 : y + 7, big ? 120 : 60, big ? 72 : 36, t);
      else {
        const mini = thumb(mi);
        if (mini) ctx.drawImage(mini, tx0, ty0, tw, th); else { ctx.fillStyle = '#121826'; ctx.fillRect(tx0, ty0, tw, th); }
      }
      ctx.imageSmoothingEnabled = prev;
      const label = `[${k + 1}] ${mi < 0 ? 'SURPRESA!' : window.GAME.MAPS[mi].name}`, color = chosen ? '#f1c40f' : '#fff';
      if (big) text(ctx, label, x + cw / 2, y + 91, color, 8, 1);
      else text(ctx, label, x + 108, y + 22, color, label.length > 17 ? 7 : 8, 1);
      // votos (fichas douradas)
      for (let v = 0; v < (votes[k] || 0); v++) {
        const vx = big ? x + cw - 12 - v * 8 : x + 72 + (v % 9) * 8, vy = big ? y + 4 : y + 32 + Math.floor(v / 9) * 7;
        if (window.Hud) {
          ctx.fillStyle = Hud.OUT; ctx.fillRect(vx - 1 / 3, vy - 1 / 3, 6 + 2 / 3, 6 + 2 / 3);
          ctx.fillStyle = Hud.GOLD.md; ctx.fillRect(vx, vy, 6, 6);
          ctx.fillStyle = '#ffd36b'; ctx.fillRect(vx, vy, 6, 5);
          ctx.fillStyle = Hud.GOLD.hi; ctx.fillRect(vx, vy, 6, 1 / 3); ctx.fillRect(vx, vy, 1 / 3, 5);
          ctx.fillStyle = Hud.GOLD.dk; ctx.fillRect(vx + 2, vy + 2, 2, 2);
        } else { ctx.fillStyle = '#f1c40f'; ctx.fillRect(vx, vy, 6, 6); }
      }
      if (chosen && window.Hud && big) {               // selo VOTADO! em cima do cartão
        Hud.ribbon(ctx, x + cw / 2, y - 6, 44, 11, { fill: '#5a3a10' });
        text(ctx, 'VOTADO!', x + cw / 2, y + 2, '#ffe9a8', 7, 1);
      }
    });
    text(ctx, `próxima partida em ${next}s`, W / 2, 374, '#9a93ad', 8, 1);
  }

  // teclas 1-9: emotes; na tela de resultado, 1-9 votam no mapa (clique nos cartões também vota)
  addEventListener('keydown', e => {
    const m = /^Digit([1-9])$/.exec(e.code) || /^Numpad([1-9])$/.exec(e.code);
    if (!m || !lastInfo || !window.NET || e.repeat) return;
    const game = document.getElementById('game');
    if (!game || game.style.display !== 'block' || document.querySelector('dialog[open]')) return;
    const n = +m[1], res = lastInfo.latest.res;
    if (res && res.choices) { if (n <= Math.min(9, res.choices.length)) NET.send({ t: 'vote', map: res.choices[n - 1] }); }
    else if (n <= emoteList().length) NET.send({ t: 'emote', i: n - 1 });
  });
  addEventListener('mousedown', e => {
    if (!lastInfo || !cards.length || !window.NET || (e.button !== undefined && e.button !== 0)) return;
    // só com o jogo na tela e sem menu aberto (clicar num botão do Esc por cima do cartão não vota)
    const game = document.getElementById('game');
    if (!game || game.style.display !== 'block' || document.querySelector('dialog[open]') || !lastInfo.latest.res) return;
    const { x, y } = lastInfo.mouseHud || lastInfo.mouse;
    const c = cards.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    if (c) NET.send({ t: 'vote', map: c.map });
  });
  // ---------- roda de emotes: segure T, aponte com o mouse e solte (ou clique) ----------
  const wheelR = () => 44 + emoteList().length * 3;   // 12 emotes = raio 80
  let wheel = null;                    // {cx, cy, sel, age}
  const inGameNow = () => {
    const game = document.getElementById('game');
    return lastInfo && window.NET && game && game.style.display === 'block' && !document.querySelector('dialog[open]')
      && !(lastInfo.latest.res && lastInfo.latest.res.choices);
  };
  function wheelPick() {
    if (!wheel || !lastInfo) return -1;
    const mp = lastInfo.mouseHud || lastInfo.mouse, dx = mp.x - wheel.cx, dy = mp.y - wheel.cy;
    if (Math.hypot(dx, dy) < 16) return -1;               // no meio = cancelar
    const n = emoteList().length, a = Math.atan2(dy, dx) + Math.PI / 2;
    return ((Math.round(a / (Math.PI * 2 / n)) % n) + n) % n;
  }
  function wheelClose(send) {
    const i = wheelPick();
    if (send && i >= 0 && window.NET) NET.send({ t: 'emote', i });
    wheel = null;
  }
  addEventListener('keydown', e => {
    if (e.code !== 'KeyT' || e.repeat || wheel || !inGameNow()) return;
    e.preventDefault();
    const mp = lastInfo.mouseHud || lastInfo.mouse, m = wheelR() + 22;
    wheel = { cx: Math.max(m, Math.min(W - m, mp.x)), cy: Math.max(m - 8, Math.min(H - m, mp.y)), age: 0 };
    if (!(typeof Som !== 'undefined' && Som.play('roda'))) tone(500, 700, 0.05, 0.03, 'square');
  });
  addEventListener('keyup', e => { if (e.code === 'KeyT' && wheel) wheelClose(true); });
  addEventListener('blur', () => wheelClose(false));
  // com a roda aberta o clique escolhe (esquerdo) ou cancela (direito) e não chega no jogo (sem tiro nem mira)
  addEventListener('mousedown', e => {
    if (!wheel) return;
    e.stopPropagation(); e.preventDefault();
    wheelClose(e.button === 0);
  }, true);
  function drawWheel(ctx, dt) {
    if (!wheel) return;
    if (!inGameNow()) { wheel = null; return; }
    wheel.age += dt;
    const list = emoteList(), n = list.length, sel = wheelPick();
    const grow = Math.min(1, wheel.age / 0.08), R = wheelR() * (0.7 + 0.3 * grow);
    ctx.save();
    ctx.globalAlpha = 0.78 * grow; ctx.fillStyle = '#0d0a14';
    ctx.beginPath(); ctx.arc(wheel.cx, wheel.cy, R + 20, 0, Math.PI * 2); ctx.fill();
    // aro HD-2D: contorno escuro, luz em cima à esquerda e anel interno
    ctx.globalAlpha = grow; ctx.lineWidth = 1;
    ctx.strokeStyle = '#0a0712'; ctx.beginPath(); ctx.arc(wheel.cx, wheel.cy, R + 20.5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,236,200,.35)'; ctx.beginPath(); ctx.arc(wheel.cx, wheel.cy, R + 19.3, Math.PI * 0.95, Math.PI * 1.75); ctx.stroke();
    ctx.strokeStyle = 'rgba(46,34,78,.9)'; ctx.beginPath(); ctx.arc(wheel.cx, wheel.cy, R + 19.3, -Math.PI * 0.05, Math.PI * 0.75); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.arc(wheel.cx, wheel.cy, 14, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
    // fatia escolhida
    if (sel >= 0) {
      const a0 = sel * Math.PI * 2 / n - Math.PI / 2, half = Math.PI / n;
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      ctx.beginPath(); ctx.moveTo(wheel.cx, wheel.cy); ctx.arc(wheel.cx, wheel.cy, R + 20, a0 - half, a0 + half); ctx.closePath(); ctx.fill();
    }
    ctx.font = 'bold 9px "Courier New", monospace'; ctx.textAlign = 'center';
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n - Math.PI / 2, x = Math.round(wheel.cx + Math.cos(a) * R), y = Math.round(wheel.cy + Math.sin(a) * R);
      const e = emoteOf(i), on = i === sel, is = on ? 3 : 2;   // escala dos ícones
      const w = emoteW(ctx, e, is) + (on ? 12 : 8), h = e.icon ? 9 * is + 4 : on ? 15 : 12;
      if (window.Hud) Hud.panel(ctx, Math.round(x - w / 2), Math.round(y - h / 2), w, h, { accent: on ? e.col : null, fill: on ? '#f4efe4' : '#262033', alpha: 1 });
      else {
        ctx.fillStyle = on ? e.col : '#120e1a'; ctx.fillRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2);
        ctx.fillStyle = on ? '#f4efe4' : '#262033'; ctx.fillRect(x - w / 2, y - h / 2, w, h);
      }
      if (e.icon) drawIcon(ctx, e.icon, x, y, is);
      else { ctx.fillStyle = on ? (e.col === '#f1c40f' ? '#b08a00' : e.col) : e.col; ctx.fillText(e.text, x, y + 3); }
      ctx.fillStyle = '#6f6886'; ctx.font = '7px "Courier New", monospace';
      if (i < 9) ctx.fillText(String(i + 1), Math.round(wheel.cx + Math.cos(a) * (R - 19)), Math.round(wheel.cy + Math.sin(a) * (R - 19)) + 2);
      ctx.font = 'bold 9px "Courier New", monospace';
    }
    ctx.restore();
    text(ctx, sel >= 0 ? 'solte T' : 'aponte', wheel.cx, wheel.cy + 3, sel >= 0 ? '#f4efe4' : '#9a93ad', 8, 2);
  }

  // ---------- coro: a mesma frase de várias pessoas ----------
  const rain = [];
  function chorusFx(e, info) {
    const em = emoteOf(e.i);
    for (let k = 0; k < 26; k++) rain.push({ x: 20 + Math.random() * (W - 40), y: -10 - Math.random() * 120, vy: 70 + Math.random() * 70,
      sway: Math.random() * 6, text: em.text, col: em.col, icon: em.icon, life: 4 });
    if (zoeiraOn()) {
      for (let k = 0; k < Math.min(4, e.ids.length + 1); k++) emoteSound(e.i, false, k * 0.06, 1 + k * 0.12);
      [1200, 1350, 1500].forEach((f, k) => tone(f, f * 1.6, 0.25, 0.03, 'square', 0.1 + k * 0.05));   // gritinho
    }
    const names = e.ids.map(id => ((info && info.latest.p) || []).find(p => p.id === id)).filter(Boolean).map(p => p.n);
    // o anúncio mais novo fica em cima: nomes primeiro, "CORO!" por último
    if (names.length) banner(names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : ''), '#e8e3d3', false, 'coron' + e.i);
    banner(`CORO! ${em.text}`, em.col, true, 'coro' + e.i);
  }
  function drawRain(ctx, dt) {
    ctx.font = 'bold 8px "Courier New", monospace'; ctx.textAlign = 'center';
    for (let k = rain.length - 1; k >= 0; k--) {
      const r = rain[k]; r.life -= dt; r.y += r.vy * dt;
      if (r.life <= 0 || r.y > H + 10) { rain.splice(k, 1); continue; }
      const x = Math.round(r.x + Math.sin(r.y / 20 + r.sway) * 4), y = Math.round(r.y);
      const w = emoteW(ctx, r) + 6, h = r.icon ? 13 : 11;
      ctx.globalAlpha = Math.min(1, r.life);
      ctx.fillStyle = '#120e1a'; ctx.fillRect(x - w / 2 - 1, y - 7, w + 2, h);
      ctx.fillStyle = '#f4efe4'; ctx.fillRect(x - w / 2, y - 6, w, h - 2);
      if (r.icon) drawIcon(ctx, r.icon, x, y - 1);
      else { ctx.fillStyle = r.col === '#f1c40f' ? '#b08a00' : r.col; ctx.fillText(r.text, x, y + 1); }
    }
    ctx.globalAlpha = 1;
  }

  function mapChanged() {
    dg.clearRect(0, 0, W, H);
    casings.length = souls.length = dust.length = ghosts.length = rings.length = trails.length = 0;
    balloons.clear(); prevBullets = [];
    banners.length=0; streak.clear();multi.clear();lastKillAt.clear(); killedBy=null;
  }

  // teto dos efeitos (o game.js chama a cada estado; com a aba escondida nada é desenhado nem gasto)
  function trim() {
    for (const [arr, max] of [[flashes, 120], [casings, 80], [souls, 40], [dust, 200], [ghosts, 120], [rings, 60], [trails, 300], [zs, 60], [notes, 80], [rain, 150]])
      if (arr.length > max) arr.splice(0, arr.length - max);
  }
  window.FX = { poeira, decorateMap, onEvent, under, over, screen, mapChanged, trim, bobOf, activeEmote, emoteT, drawBucket, zoeiraOn, flashOf: id => hitFlash.get(id) || 0 };
})();
