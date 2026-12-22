// Pixel Pistolas — câmera de abate.
// Quando você é abatido: a tela escurece com um holofote em quem te abateu, um cartão mostra
// nome, arma e a vida que sobrou para ele, e uma janelinha repete os últimos 2 s (montados com os
// estados que o cliente já guarda para interpolar). Só desenha; o game.js chama os ganchos.
(function () {
  const W = 640, H = 384;
  const REPLAY = 2;                      // segundos repetidos
  const MAX = 5;                         // some sozinha depois disso (eliminação, horda...)
  const BOX = { w: 192, h: 112 };        // janela do replay (canto inferior direito)
  let cam = null;

  function text(ctx, s, x, y, color, size = 8, align = 'center') {
    ctx.font = `bold ${size}px "Courier New", monospace`; ctx.textAlign = align;
    ctx.fillStyle = '#000'; ctx.fillText(s, x + 1, y + 1);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
    ctx.textAlign = 'left';
  }
  // nome da arma do abate (o evento kill traz w = arma de fogo, bl = lâmina, knife, blast)
  function weaponOf(e, G) {
    if (e.kid === 0 && e.killer === 'O CÉU') return 'CHUVA DE GRANADAS';
    if (e.knife) return G.BLADES[e.bl || 0].name;
    if (e.w) return G.GUNS[e.w].name;
    if (e.blast) return 'GRANADA';
    return G.GUNS[0].name;
  }

  // e: evento kill em que você é a vítima; latest: estado em que ele chegou; snaps: [{ts, p: Map, b: Map}]
  function start(e, latest, snaps, mapLayer, myId, G) {
    if (typeof Painel !== 'undefined' && Painel.prefs.killcam === false) return;   // const global: não fica em window
    const killer = (latest.p || []).find(p => p.id === e.kid);
    const endTs = snaps.length ? snaps[snaps.length - 1].ts : 0;
    const frames = snaps.filter(s => s.ts >= endTs - REPLAY * 1000 - 100);
    cam = {
      e, G, myId, mapLayer, endTs, frames, age: 0,
      killerId: killer ? killer.id : null, killerHp: killer ? killer.hp : null, killerShield: killer ? killer.shield : 0,
      self: !!killer && killer.id === myId, weapon: weaponOf(e, G),
      // replay só quando quem abateu é um jogador (monstros da horda não estão nos estados guardados)
      replay: !!killer && killer.id !== myId && frames.length >= 2,
    };
  }
  function stop() { cam = null; }

  // posição de um jogador num instante do replay (interpola entre dois estados guardados)
  function at(ts) {
    const f = cam.frames;
    let i = f.findIndex(s => s.ts >= ts);
    if (i < 0) i = f.length - 1;
    const b = f[i], a = f[Math.max(0, i - 1)];
    const k = b.ts === a.ts ? 1 : Math.max(0, Math.min(1, (ts - a.ts) / (b.ts - a.ts)));
    const players = [];
    for (const [id, p1] of b.p) {
      const p0 = a.p.get(id) || p1;
      if (!p1.al && !p0.al) continue;
      players.push({ ...p1, x: p0.x + (p1.x - p0.x) * k, y: p0.y + (p1.y - p0.y) * k, j: p0.j + (p1.j - p0.j) * k,
        mv: Math.hypot(p1.x - p0.x, p1.y - p0.y) > 0.3, al: k < 0.5 ? p0.al : p1.al });
    }
    const dt = (ts - a.ts) / 1000;
    const bullets = [...a.b.values()].map(([id, x, y, vx, vy, gun]) => [x + vx * dt, y + vy * dt, gun]);
    return { players, bullets };
  }

  // ---------- no mundo: escurece tudo e acende um holofote em quem abateu ----------
  function world(ctx, dt, view, me) {
    if (!cam) return;
    cam.age += dt;
    if (cam.age > MAX || (me && me.al)) { cam = null; return; }
    const fade = Math.min(1, cam.age * 4) * Math.min(1, (MAX - cam.age) * 2);
    const k = cam.killerId !== null && !cam.self && view.players.find(p => p.id === cam.killerId && p.al);
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${0.5 * fade})`;
    ctx.beginPath(); ctx.rect(0, 0, W, H);
    if (k) ctx.arc(k.x, k.y - 4, 30, 0, Math.PI * 2);
    ctx.fill('evenodd');
    if (k) {
      const r = 30 + Math.sin(cam.age * 8) * 2;
      ctx.strokeStyle = `rgba(255,70,70,${0.8 * fade})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(k.x, k.y - 4, r, 0, Math.PI * 2); ctx.stroke();
      text(ctx, '▼', k.x, k.y - 34 + Math.round(Math.abs(Math.sin(cam.age * 5)) * -3), '#ff5a5a', 8);
    }
    ctx.restore();
  }

  // ---------- na tela: cartão e replay ----------
  function hud(ctx, dt, t) {
    if (!cam) return;
    const { e, G } = cam, fade = Math.min(1, cam.age * 4);
    ctx.save();
    ctx.globalAlpha = fade;
    // cartão
    const sem = e.kid === 0 && e.killer === '?';          // sem matador identificado
    const title = cam.self ? 'VOCÊ SE ABATEU' : sem ? 'VOCÊ FOI ABATIDO' : 'ABATIDO POR';
    let info = cam.weapon;
    if (window.Hud) card(ctx, e, G, title, sem, t);
    else {
      const cw = 240, cx = W / 2 - cw / 2, cy = H / 2 + 22;      // embaixo do "VOCÊ MORREU", longe dos anúncios
      ctx.fillStyle = 'rgba(13,11,20,.9)'; ctx.fillRect(cx, cy, cw, 46);
      ctx.fillStyle = e.kc || '#ff5a5a'; ctx.fillRect(cx, cy, 3, 46); ctx.fillRect(cx, cy + 45, cw, 1);
      text(ctx, title, W / 2, cy + 11, '#9a93ad', 8);
      if (!cam.self && !sem) text(ctx, e.killer, W / 2, cy + 26, e.kc || '#fff', 13);
      if (!cam.self && cam.killerHp !== null) info += `  •  ficou com ${cam.killerHp} de vida` + (cam.killerShield ? ` + ${cam.killerShield} de escudo` : '');
      if (e.revenge) info += '  •  VINGANÇA';
      text(ctx, info, W / 2, cy + (cam.self || sem ? 28 : 40), cam.killerHp !== null && cam.killerHp <= 20 ? '#ffb36b' : '#e8e3d3', 8);
    }
    if (cam.replay) drawReplay(ctx, t);
    ctx.restore();
  }

  // cartão no estilo dos mockups: faixa vermelha com o título, arma num nicho à esquerda, nome e vida de quem abateu
  function card(ctx, e, G, title, sem, t) {
    const cw = 228, ch = 56, cx = Math.round(W / 2 - cw / 2) - 4, cy = H / 2 + 20, u = 1 / 3;   // termina antes do replay
    Hud.panel(ctx, cx, cy, cw, ch, { fill: '#1c2333' });
    ctx.fillStyle = '#5a1418'; ctx.fillRect(cx + 1, cy + 1, cw - 2, 12);              // faixa do título
    ctx.fillStyle = '#8e2a2e'; ctx.fillRect(cx + 1, cy + 1, cw - 2, 10);
    ctx.fillStyle = '#c0484a'; ctx.fillRect(cx + 1, cy + 1, cw - 2, u);
    ctx.fillStyle = Hud.OUT; ctx.fillRect(cx + 1, cy + 13, cw - 2, u);
    ctx.font = 'bold 8px "Courier New", monospace';
    const tw = ctx.measureText(title).width;
    warn(ctx, cx + cw / 2 - tw / 2 - 9, cy + 3);
    text(ctx, title, cx + cw / 2 + 2, cy + 10, '#ffe1c8', 8);
    // nicho da arma (caveira para monstros da horda)
    const sx = cx + 7, sy = cy + 18, sw = 46, sh = 32;
    Hud.panel(ctx, sx, sy, sw, sh, { fill: '#121826', alpha: 1 });
    const art = e.kid < 0 ? null : e.blast && e.w !== 12 ? 'granada' : e.bl ? ['faca', 'chicote', 'serra0', 'espada'][e.bl] || 'faca' : e.knife ? 'faca' : (e.w || 0);
    if (art !== null && window.Arsenal) {
      const sc = Math.min(3, 36 / Math.max(1, Arsenal.widthOf(art, 1)));
      Arsenal.drawIcon(ctx, art, sx + sw / 2, sy + sh / 2, Math.max(1, Math.floor(sc)));
    } else Hud.icon(ctx, 'caveira', sx + sw / 2, sy + sh / 2, 2);
    // nome, vida e arma
    const x0 = sx + sw + 8, x1 = cx + cw - 8;
    let info = cam.weapon + (e.revenge ? '  •  VINGANÇA' : '');
    if (!cam.self && !sem) text(ctx, e.killer, x0, cy + 26, e.kc || '#fff', 11, 'left');
    if (!cam.self && !sem && cam.killerHp !== null) {
      const max = G.MAX_HP || 100, frac = cam.killerHp / max;
      text(ctx, `ficou com ${cam.killerHp} de vida` + (cam.killerShield ? ` + ${cam.killerShield} de escudo` : ''), x0, cy + 36, '#c9d3e8', 7, 'left');
      Hud.bar(ctx, x0, cy + 39, x1 - x0, 4, frac, Hud.hpColor(frac, t), { ghost: Math.min(1, frac + (cam.killerShield || 0) / max) });
      text(ctx, info, x0, cy + 51, cam.killerHp <= 20 ? '#ffb36b' : '#e8e3d3', 8, 'left');
    } else text(ctx, info, x0, cy + (cam.self || sem ? 37 : 44), '#e8e3d3', 8, 'left');
  }
  // triângulo de aviso (8 x 7)
  function warn(ctx, x, y) {
    const u = 1 / 3;
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = Hud.OUT; ctx.fillRect(x + 4 - i * 0.6 - u, y + i, i * 1.2 + 2 * u, 1);
      ctx.fillStyle = '#ffd36b'; ctx.fillRect(x + 4 - i * 0.6, y + i + u, Math.max(u, i * 1.2), 1 - u);
    }
    ctx.fillStyle = Hud.OUT; ctx.fillRect(x + 4 - u, y + 2.5, 2 * u, 2.5); ctx.fillRect(x + 4 - u, y + 5.5, 2 * u, 2 * u);
  }
  function drawReplay(ctx, t) {
    const { G, mapLayer } = cam;
    const rt = Math.min(REPLAY, cam.age), ts = cam.endTs - REPLAY * 1000 + rt * 1000;
    const { players, bullets } = at(ts);
    // enquadra quem abateu e você no fim do replay
    const last = at(cam.endTs).players;
    const k = last.find(p => p.id === cam.killerId), me = last.find(p => p.id === cam.myId) || { x: cam.e.x, y: cam.e.y };
    const cxw = k ? (k.x + me.x) / 2 : me.x, cyw = k ? (k.y + me.y) / 2 : me.y;
    const span = Math.max(110, Math.min(300, (k ? Math.hypot(k.x - me.x, k.y - me.y) : 0) * 1.7));
    const spanH = span * BOX.h / BOX.w;
    const sx = Math.max(0, Math.min(W - span, cxw - span / 2)), sy = Math.max(0, Math.min(H - spanH, cyw - spanH / 2));
    const bx = W - BOX.w - 8, by = H - BOX.h - 24, z = BOX.w / span;
    if (window.Hud) Hud.panel(ctx, bx - 4, by - 4, BOX.w + 8, BOX.h + 8, { fill: '#000000', accent: '#ff5a5a', alpha: 1 });
    else { ctx.fillStyle = '#000'; ctx.fillRect(bx - 2, by - 2, BOX.w + 4, BOX.h + 4); }
    ctx.save();
    ctx.beginPath(); ctx.rect(bx, by, BOX.w, BOX.h); ctx.clip();
    const R = mapLayer.width / W || 1;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(mapLayer, sx * R, sy * R, span * R, spanH * R, bx, by, BOX.w, BOX.h);
    ctx.translate(bx - sx * z, by - sy * z); ctx.scale(z, z);
    for (const [x, y, gun] of bullets) {
      ctx.fillStyle = gun ? (G.GUNS[gun] || G.GUNS[0]).color : '#fff6a8';
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2);
    }
    players.sort((a, b) => a.y - b.y);
    for (const p of players) {
      const jz = G.jumpHeight(p.j || 0), x = Math.round(p.x), y = Math.round(p.y - jz);
      if (p.id === cam.killerId || p.id === cam.myId) {
        ctx.strokeStyle = p.id === cam.killerId ? '#ff5a5a' : '#f1c40f'; ctx.lineWidth = 1 / z * 1.5;
        ctx.beginPath(); ctx.ellipse(x, Math.round(p.y) + 6, 7, 3, 0, 0, Math.PI * 2); ctx.stroke();
      }
      const team = (p.tm === 0 || p.tm === 1) && G.TEAMS ? G.TEAMS[p.tm].color : '';
      if (!p.al) {
        const caidos = cam.caidos ||= new Map();
        if (!caidos.has(p.id)) caidos.set(p.id, rt < 0.1 ? -9 : rt);    // já estava caído quando o replay começou
        if (!(window.Queda && Queda.replay(ctx, p, x, y, rt - caidos.get(p.id), team))) { ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 4, y + 2, 8, 3); }
        continue;
      }
      if (window.SKINS) SKINS.draw(ctx, p, x, y, { moving: p.mv, t, jz, flip: Math.cos(p.a) < 0, team, fio: typeof Temas !== 'undefined' ? Temas.fio(window.GAME.MAPS[window.GAME.mapIndex].theme) : 0 });
      else { ctx.fillStyle = p.c || '#fff'; ctx.fillRect(x - 3, y - 6, 6, 10); }
    }
    ctx.restore();
    // moldura, rótulo e barra de tempo
    if (!window.Hud) { ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 1; ctx.strokeRect(bx - 1.5, by - 1.5, BOX.w + 3, BOX.h + 3); }
    else { ctx.fillStyle = 'rgba(10,7,18,.7)'; ctx.fillRect(bx + 2, by + 2, 44, 11); ctx.fillStyle = 'rgba(255,255,255,.5)';      // selo REC
      for (const [px, py] of [[bx + 1, by + 1], [bx + 43, by + 1], [bx + 1, by + 12], [bx + 43, by + 12]]) ctx.fillRect(px, py, 3, 1 / 3); }
    if (Math.floor(t * 2) % 2) { ctx.fillStyle = '#ff3b3b'; ctx.fillRect(bx + 5, by + 5, 4, 4); }
    text(ctx, 'REPLAY', bx + 12, by + 10, '#fff', 8, 'left');
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx, by + BOX.h - 3, BOX.w, 3);
    ctx.fillStyle = '#ff5a5a'; ctx.fillRect(bx, by + BOX.h - 3, Math.round(BOX.w * rt / REPLAY), 3);
  }

  window.Killcam = { start, stop, world, hud, weaponOf, get active() { return !!cam; } };
})();
