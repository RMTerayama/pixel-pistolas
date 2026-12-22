// Pixel Pistolas — tela de resultado: pódio, tabela, prêmios do vexame e votação do próximo mapa.
// Peça de visuals.js, que chama Resultado.draw() a cada quadro da tela de resultado.
window.Resultado = (() => {
  const W = 640, text = Texto.contorno;
  const cards = [];                    // retângulos clicáveis dos votos
  let ultimo = null;                   // último quadro desenhado (para o clique)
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
  function draw(ctx, t, info, res, next) {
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
    podePintar = true; ultimo = info; cards.length = 0;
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

  addEventListener('mousedown', e => {
    if (!ultimo || !cards.length || !window.NET || (e.button !== undefined && e.button !== 0)) return;
    // só com o jogo na tela e sem menu aberto (clicar num botão do Esc por cima do cartão não vota)
    const game = document.getElementById('game');
    if (!game || game.style.display !== 'block' || document.querySelector('dialog[open]') || !ultimo.latest.res) return;
    const { x, y } = ultimo.mouseHud || ultimo.mouse;
    const c = cards.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    if (c) NET.send({ t: 'vote', map: c.map });
  });

  // fora da tela de resultado não há cartão para clicar: sem isto, um tiro no lugar do cartão mandaria voto
  const fecha = () => { cards.length = 0; ultimo = null; };

  return { draw, fecha };
})();
