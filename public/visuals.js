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

  // ---------- som próprio (não depende do game.js) ----------
  let ac = null;
  const unlock = () => { try { ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch {} };
  addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
  function tone(f0, f1, dur, vol, type = 'square', delay = 0) {
    if (!ac) return;
    const t0 = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
  }
  const fanfare = (n) => [523, 659, 784, 1047, 1319].slice(0, n).forEach((f, i) => tone(f, f * 1.01, 0.12, 0.06, 'square', i * 0.07));

  // ---------- camadas ----------
  const decal = document.createElement('canvas'); decal.width = W; decal.height = H;
  const dg = decal.getContext('2d');
  const LS = 2;                                  // luz em meia resolução -> bordas "pixeladas"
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
  const debris = [];         // bandanas voando na morte
  const souls = [];          // alminha subindo
  const dust = [];           // poeira dos passos
  const ghosts = [];         // rastro do dash
  const rings = [];          // anéis (escudo, pouso)
  const trails = [];         // rastros das balas
  let prevBullets = [];
  const motes = Array.from({ length: 28 }, () => ({ x: Math.random() * W, y: Math.random() * H, ph: Math.random() * 6.28, sp: 3 + Math.random() * 6 }));
  const hitFlash = new Map(); // id -> tempo restante do "piscar branco"
  const lastDust = new Map(), lastJz = new Map();
  const streak = new Map(), multi = new Map(), lastKillAt = new Map();
  const banners = [];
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

  function onEvent(e, myId, latest) {
    if (!G) G = window.GAME;
    const myName = (findP(latest, myId) || {}).n;
    switch (e.t) {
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
        if (e.owner === myId && e.id !== myId) { hitmarker = 0.18; hitmarkerKill = false; tone(1500, 1100, 0.04, 0.05, 'square'); }
        break;
      case 'kill': {
        splat(e.x, e.y, 26, 9);
        souls.push({ x: e.x, y: e.y, life: 1.3 });
        debris.push({ x: e.x, y: e.y - 8, z: 8, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 30, vz: 70, rot: 0, vr: (Math.random() - 0.5) * 20, c: e.vc });
        flashes.push({ x: e.x, y: e.y, r: 50, life: 0.25, max: 0.25, col: '255,80,80' });
        // sequências
        const now = clock;
        streak.set(e.victim, 0); multi.set(e.victim, 0);
        if (e.killer && e.killer !== e.victim) {
          const s = (streak.get(e.killer) || 0) + 1; streak.set(e.killer, s);
          const m = now - (lastKillAt.get(e.killer) ?? -99) < 3.5 ? (multi.get(e.killer) || 1) + 1 : 1;
          multi.set(e.killer, m); lastKillAt.set(e.killer, now);
          const total = (latest.p || []).reduce((a, p) => a + (p.k || 0), 0);
          let txt = null;
          if (m >= 4) txt = 'MASSACRE!'; else if (m === 3) txt = 'ABATE TRIPLO!'; else if (m === 2) txt = 'ABATE DUPLO!';
          else if (s === 7) txt = 'LENDÁRIO!'; else if (s === 5) txt = 'IMPARÁVEL!'; else if (s === 3) txt = 'EM CHAMAS!';
          else if (total === 1) txt = 'PRIMEIRO SANGUE!';
          if (txt) { banner(`${e.killer}  ${txt}`, e.kc, true, e.killer); fanfare(Math.min(5, 2 + Math.max(m, Math.floor(s / 2)))); }
          if (e.killer === myName) { hitmarker = 0.3; hitmarkerKill = true; killFlash = 0.12; }
        } else if (e.blast) {
          banner(`${e.victim} se explodiu!`, '#ff9a3c', false);
        }
        if (e.victim === myName) killedBy = e.killer && e.killer !== e.victim ? { name: e.killer, c: e.kc } : null;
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
        for (let i = 0; i < 6; i++) dust.push({ x: e.x + (Math.random() - 0.5) * 6, y: e.y + 5, life: 0.4, vx: (Math.random() - 0.5) * 20, vy: -8 });
        tone(900, 300, 0.12, 0.05, 'triangle');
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
  function under(ctx, dt, t, info) {
    clock = t;
    decayT += dt;
    if (decayT > 1) { // marcas no chão somem devagar (~30 s)
      decayT = 0;
      dg.globalCompositeOperation = 'destination-out'; dg.fillStyle = 'rgba(0,0,0,.035)'; dg.fillRect(0, 0, W, H);
      dg.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(decal, 0, 0);

    // poeira dos passos e pouso de pulo
    for (const p of info.view.players) {
      if (!p.al) continue;
      const me = p.id === info.myId;
      const x = me ? info.me.x : p.x, y = me ? info.me.y : p.y, jz = me ? info.myJz : p.jz;
      const moving = me ? info.myMoving : p.mv;
      const lj = lastJz.get(p.id) || 0;
      if (lj > 2 && jz <= 0.5) for (let i = 0; i < 8; i++) {
        const a = i / 8 * 6.28; dust.push({ x: x + Math.cos(a) * 3, y: y + 5, life: 0.35, vx: Math.cos(a) * 25, vy: Math.sin(a) * 8 });
      }
      lastJz.set(p.id, jz);
      if (moving && jz < 1 && t - (lastDust.get(p.id) || 0) > 0.13) {
        lastDust.set(p.id, t);
        dust.push({ x: x + (Math.random() - 0.5) * 6, y: y + 6, life: 0.4, vx: (Math.random() - 0.5) * 8, vy: -6 });
      }
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vx *= 0.92;
      if (d.life <= 0) { dust.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(150,150,120,${d.life * 0.8})`; ctx.fillRect(Math.round(d.x), Math.round(d.y), 2, 2);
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
    // bandana voando
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.vz -= 240 * dt; d.z += d.vz * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
      if (d.z <= 0) { dg.fillStyle = shade(d.c, 0.45); dg.fillRect(Math.round(d.x) - 3, Math.round(d.y), 6, 2); debris.splice(i, 1); continue; }
      ctx.save(); ctx.translate(Math.round(d.x), Math.round(d.y - d.z)); ctx.rotate(Math.round(d.rot * 2) / 2);
      ctx.fillStyle = shade(d.c, 0.45); ctx.fillRect(-3, -1, 6, 2); ctx.restore();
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
    // coroa do líder
    const ps = info.latest.p || [];
    const top = ps.reduce((a, p) => (!a || p.k > a.k ? p : a), null);
    if (top && top.k > 0 && ps.filter(p => p.k === top.k).length === 1) {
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
    lg.fillStyle = 'rgba(10,8,28,0.42)'; lg.fillRect(0, 0, light.width, light.height);
    lg.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, a) => {
      const gr = lg.createRadialGradient(x / LS, y / LS, 0, x / LS, y / LS, r / LS);
      gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      lg.fillStyle = gr; lg.fillRect((x - r) / LS, (y - r) / LS, 2 * r / LS, 2 * r / LS);
    };
    for (const l of lamps) hole(l.x, l.y + 6, 62 + Math.sin(t * 7 + l.ph) * 3 + (rnd(Math.floor(t * 12), l.ph) > 0.95 ? -10 : 0), 0.95);
    for (const p of info.view.players) if (p.al) {
      const me = p.id === info.myId;
      hole(me ? info.me.x : p.x, me ? info.me.y : p.y, me ? 70 : 48, me ? 0.9 : 0.75);
    }
    for (const it of info.latest.items || []) if (!it[3]) hole(it[0], it[1], 28, 0.6);
    for (const g of info.latest.g || []) hole(g[0], g[1], 26, 0.7);
    for (const [bx, by] of cur) hole(bx, by, 14, 0.6);
    for (const f of flashes) hole(f.x, f.y, f.r, Math.min(1, f.life / f.max + 0.2));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(light, 0, 0, W, H);
    // brilho colorido aditivo
    ctx.globalCompositeOperation = 'lighter';
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.life -= dt;
      if (f.life <= 0) { flashes.splice(i, 1); continue; }
      const gr = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * 0.7);
      gr.addColorStop(0, `rgba(${f.col},${0.45 * f.life / f.max})`); gr.addColorStop(1, `rgba(${f.col},0)`);
      ctx.fillStyle = gr; ctx.fillRect(f.x - f.r, f.y - f.r, 2 * f.r, 2 * f.r);
    }
    for (const l of lamps) {
      const gr = ctx.createRadialGradient(l.x, l.y + 4, 0, l.x, l.y + 4, 40);
      gr.addColorStop(0, 'rgba(255,190,90,.10)'); gr.addColorStop(1, 'rgba(255,190,90,0)');
      ctx.fillStyle = gr; ctx.fillRect(l.x - 40, l.y - 36, 80, 80);
    }
    // vaga-lumes / poeira no ar
    for (const m of motes) {
      m.y -= m.sp * dt; m.x += Math.sin(t * 0.7 + m.ph) * dt * 4;
      if (m.y < -2) { m.y = H + 2; m.x = Math.random() * W; }
      const a = 0.25 + 0.25 * Math.sin(t * 2 + m.ph);
      ctx.fillStyle = `rgba(200,255,170,${a})`; ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
    }
    ctx.restore();

    // vinheta + dano + vida baixa + abate
    ctx.drawImage(vignette, 0, 0);
    const meP = (info.latest.p || []).find(p => p.id === info.myId);
    if (dmg > 0) { dmg -= dt; edge(ctx, `rgba(200,20,20,${Math.max(0, dmg) * 1.1})`); }
    if (meP && meP.al && meP.hp <= 34) {
      beat += dt;
      const pulse = Math.max(0, Math.sin(beat * 6.5)) ** 4;
      edge(ctx, `rgba(160,0,0,${0.15 + pulse * 0.3})`);
      if (beat > 0.97) { beat = 0; tone(70, 50, 0.12, 0.12, 'sine'); tone(65, 45, 0.1, 0.08, 'sine', 0.16); }
    } else beat = 0;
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
  function screen(ctx, dt, t, info) {
    // marcador de acerto em volta da mira
    if (hitmarker > 0) {
      hitmarker -= dt;
      const x = Math.round(info.mouse.x), y = Math.round(info.mouse.y), d = hitmarkerKill ? 6 : 5;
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
    if (meP && !meP.al && killedBy) text(ctx, `abatido por ${killedBy.name}`, W / 2, H / 2 + 30, killedBy.c || '#fff', 10, 2);
  }

  window.FX = { decorateMap, onEvent, under, over, screen, flashOf: id => hitFlash.get(id) || 0 };
})();
