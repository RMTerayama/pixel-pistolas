// Pixel Pistolas — emotes: balões, som, pedacinhos em volta do jogador, roda da tecla T e coro.
// Peça de visuals.js, que cria tudo com Emotes({ tone, banner, zoeiraOn, info }) e chama nos ganchos de FX.
//   tone(...)  bipe genérico    banner(...)  anúncio grande    zoeiraOn()  sons de zoeira ligados?
//   info()     último quadro desenhado (view, latest, myId, mouse...)
window.Emotes = function ({ tone, banner, zoeiraOn, info: ultimo }) {
  const W = 640, H = 384, text = Texto.contorno;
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
  // ---------- roda de emotes: segure T, aponte com o mouse e solte (ou clique) ----------
  const wheelR = () => 44 + emoteList().length * 3;   // 12 emotes = raio 80
  let wheel = null;                    // {cx, cy, sel, age}
  const inGameNow = () => {
    const game = document.getElementById('game');
    return ultimo() && window.NET && game && game.style.display === 'block' && !document.querySelector('dialog[open]')
      && !(ultimo().latest.res && ultimo().latest.res.choices);
  };
  function wheelPick() {
    if (!wheel || !ultimo()) return -1;
    const mp = ultimo().mouseHud || ultimo().mouse, dx = mp.x - wheel.cx, dy = mp.y - wheel.cy;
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
    const mp = ultimo().mouseHud || ultimo().mouse, m = wheelR() + 22;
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

  return {
    balloons, notes, rain, list: emoteList, sound: emoteSound, chorus: chorusFx, active: activeEmote, tempo: emoteT,
    drawBalloons, drawWheel, drawRain,
  };
};
