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
    const cw = 240, cx = W / 2 - cw / 2, cy = H / 2 + 22;      // embaixo do "VOCÊ MORREU", longe dos anúncios
    ctx.fillStyle = 'rgba(13,11,20,.9)'; ctx.fillRect(cx, cy, cw, 46);
    ctx.fillStyle = e.kc || '#ff5a5a'; ctx.fillRect(cx, cy, 3, 46); ctx.fillRect(cx, cy + 45, cw, 1);
    const sem = e.kid === 0 && e.killer === '?';          // sem matador identificado
    const title = cam.self ? 'VOCÊ SE ABATEU' : sem ? 'VOCÊ FOI ABATIDO' : 'ABATIDO POR';
    text(ctx, title, W / 2, cy + 11, '#9a93ad', 8);
    if (!cam.self && !sem) text(ctx, e.killer, W / 2, cy + 26, e.kc || '#fff', 13);
    let info = cam.weapon;
    if (!cam.self && cam.killerHp !== null) info += `  •  ficou com ${cam.killerHp} de vida` + (cam.killerShield ? ` + ${cam.killerShield} de escudo` : '');
    if (e.revenge) info += '  •  VINGANÇA';
    text(ctx, info, W / 2, cy + (cam.self || sem ? 28 : 40), cam.killerHp !== null && cam.killerHp <= 20 ? '#ffb36b' : '#e8e3d3', 8);
    if (cam.replay) drawReplay(ctx, t);
    ctx.restore();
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
    ctx.fillStyle = '#000'; ctx.fillRect(bx - 2, by - 2, BOX.w + 4, BOX.h + 4);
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
      if (!p.al) { ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 4, y + 2, 8, 3); continue; }
      const team = (p.tm === 0 || p.tm === 1) && G.TEAMS ? G.TEAMS[p.tm].color : '';
      if (window.SKINS) SKINS.draw(ctx, p, x, y, { moving: p.mv, t, jz, flip: Math.cos(p.a) < 0, team });
      else { ctx.fillStyle = p.c || '#fff'; ctx.fillRect(x - 3, y - 6, 6, 10); }
    }
    ctx.restore();
    // moldura, rótulo e barra de tempo
    ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 1; ctx.strokeRect(bx - 1.5, by - 1.5, BOX.w + 3, BOX.h + 3);
    if (Math.floor(t * 2) % 2) { ctx.fillStyle = '#ff3b3b'; ctx.fillRect(bx + 5, by + 5, 4, 4); }
    text(ctx, 'REPLAY', bx + 12, by + 10, '#fff', 8, 'left');
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx, by + BOX.h - 3, BOX.w, 3);
    ctx.fillStyle = '#ff5a5a'; ctx.fillRect(bx, by + BOX.h - 3, Math.round(BOX.w * rt / REPLAY), 3);
  }

  window.Killcam = { start, stop, world, hud, weaponOf, get active() { return !!cam; } };
})();
