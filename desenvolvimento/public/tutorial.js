// Pixel Pistolas — tutorial da Faísca no treino.
// Passo a passo: andar → atirar → faca → granada → pulo → arrancada → pegar caixa → emote.
// Cada passo termina com o próprio evento do jogador (tiro, golpe...). Enter pula; terminar ou
// pular grava pp_tutorial e ele não volta (o botão "Rever o tutorial" no menu apaga).
// Enquanto ele está aberto, o servidor deixa a Faísca calma (não ataca).
(function () {
  const W = 640, KEY = 'pp_tutorial';
  const fire = () => (typeof Painel !== 'undefined' && Painel.prefs.reverse ? 'esquerdo' : 'direito');
  const aim = () => (fire() === 'direito' ? 'esquerdo' : 'direito');
  const mine = (t, e, myId) => e.t === t && e.id === myId;
  const STEPS = [
    { text: () => 'Ande com W A S D (ou as setas).', moved: 60 },
    { text: () => `Atire com o botão ${fire()} do mouse. Segurando o ${aim()}, a mira fica mais precisa.`, ev: 'shot' },
    { text: () => 'Chegue perto de mim e dê uma facada com F.', ev: 'slash' },
    { text: () => 'Jogue uma granada com G. Ela abre buraco nas paredes!', ev: 'throw' },
    { text: () => 'Pule com Espaço: no ar as balas passam direto.', ev: 'jump' },
    { text: () => 'Arrancada: aperte Shift enquanto anda.', ev: 'dash' },
    { text: () => 'Quando cair uma caixa, chegue perto e aperte E para pegar a arma.', ev: 'equip', boxes: true },
    { text: () => 'Por último: segure T, aponte um emote e solte.', ev: 'emote' },
  ];
  let step = 0, active = false, finished = 0, moved = 0, last = null, flash = 0, latest = null, myId = null, told = null;

  const store = () => { try { return localStorage; } catch { return null; } };
  const seen = () => !!(store() && store().getItem(KEY));
  // só lembra o que foi avisado se a mensagem saiu de fato (desconectado, tenta de novo no próximo estado)
  function send(on) {
    if (told === on || !window.NET) return;
    if (NET.send({ t: 'tutorial', on }) !== false) told = on;
  }
  // partida nova (volta ao lobby, sala recriada) = Faísca nova, que nasce brava: avisar de novo
  function reset() { told = null; }
  function ding(f = 880) {
    try {
      const ac = AudioJogo.context; if (!ac) return;
      if (typeof Som !== 'undefined') { Som.tone(f, f, 0.08, 0.05, 'square'); Som.tone(f * 1.5, f * 1.5, 0.16, 0.05, 'square', 0.07); return; }
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square';
      o.frequency.setValueAtTime(f, ac.currentTime); o.frequency.setValueAtTime(f * 1.5, ac.currentTime + 0.07);
      g.gain.setValueAtTime(0.05, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.2);
      o.connect(g).connect(Painel.output(ac)); o.start(); o.stop(ac.currentTime + 0.22);
    } catch {}
  }
  const noBoxes = () => ((latest && latest.md && latest.md.mods) || []).some(id => id === 'faca' || id === 'semcaixas');
  function advance() {
    step++; flash = 0.8; ding();
    while (STEPS[step] && STEPS[step].boxes && noBoxes()) step++;    // sala sem caixas: pula o passo da caixa
    if (step >= STEPS.length) done();
  }
  function done(skipped = false) {
    active = false; finished = skipped ? 0 : 4;
    if (store()) store().setItem(KEY, skipped ? 'pulado' : 'feito');
    send(false);
    if (!skipped) ding(1320);
  }

  // a cada estado: liga no treino (se ainda não viu), desliga fora dele
  function onState(m, id) {
    latest = m; myId = id;
    const practice = !!m.practice && !m.res;
    if (practice && !active && !finished && !seen()) { active = true; step = 0; moved = 0; last = null; }
    if (active && !practice) { active = false; send(false); return; }   // chegou gente: fica para o próximo treino
    if (!active) return;
    send(true);
    const me = (m.p || []).find(p => p.id === id);
    if (me && me.al) {
      if (last) moved += Math.hypot(me.x - last.x, me.y - last.y);
      last = { x: me.x, y: me.y };
    }
    const s = STEPS[step];
    if (s && s.moved && moved >= s.moved) advance();
  }
  function onEvent(e, id) {
    if (!active) return;
    const s = STEPS[step];
    if (s && s.ev && mine(s.ev, e, id)) advance();
  }

  // quebra o texto em linhas que cabem na largura
  function wrap(ctx, s, width) {
    const out = []; let line = '';
    for (const w of s.split(' ')) {
      const next = line ? line + ' ' + w : w;
      if (ctx.measureText(next).width > width && line) { out.push(line); line = w; } else line = next;
    }
    if (line) out.push(line);
    return out;
  }
  function text(ctx, s, x, y, color, size = 8, align = 'left') {
    ctx.font = `bold ${size}px "Courier New", monospace`; ctx.textAlign = align;
    ctx.fillStyle = '#000'; ctx.fillText(s, x + 1, y + 1);
    ctx.fillStyle = color; ctx.fillText(s, x, y);
    ctx.textAlign = 'left';
  }
  function hud(ctx, dt, t) {
    if (finished > 0) {
      finished -= dt;
      if (finished <= 0) finished = -1;
      box(ctx, t, 'Mandou bem! Agora é treinar. Quando quiser, chame os amigos.', '#67f1c7', false);
      return;
    }
    if (!active || !STEPS[step]) return;
    flash = Math.max(0, flash - dt);
    box(ctx, t, STEPS[step].text(), flash > 0 ? '#67f1c7' : '#fff', true);
  }
  function box(ctx, t, msg, color, progress) {
    const x = 6, y = 20, w = 212;
    ctx.font = 'bold 8px "Courier New", monospace';
    const lines = wrap(ctx, msg, w - 44);
    const h = 26 + lines.length * 10 + (progress ? 12 : 0);
    ctx.save();
    if (window.hudFade) ctx.globalAlpha = window.hudFade(x, y, x + w, y + h);
    ctx.fillStyle = 'rgba(13,11,20,.88)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ff9a3d'; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y, 1, h);
    // rostinho da Faísca (o mesmo visual do bot)
    const bot = latest && (latest.p || []).find(p => String(p.n).startsWith('[BOT]'));
    if (bot && window.SKINS) {
      ctx.save(); ctx.translate(x + 18, y + 20); ctx.scale(2, 2);
      SKINS.draw(ctx, bot, 0, 0, { moving: false, t, jz: 0, flip: false });
      ctx.restore();
    }
    text(ctx, 'FAÍSCA', x + 36, y + 11, '#ff9a3d');
    if (progress) text(ctx, `${step + 1}/${STEPS.length}`, x + w - 6, y + 11, '#9a93ad', 8, 'right');
    lines.forEach((l, i) => text(ctx, l, x + 36, y + 23 + i * 10, color));
    if (progress) {
      for (let i = 0; i < STEPS.length; i++) {
        ctx.fillStyle = i < step ? '#67f1c7' : i === step ? (Math.floor(t * 3) % 2 ? '#ffe18b' : '#9a7a2a') : '#3a3350';
        ctx.fillRect(x + 36 + i * 8, y + h - 10, 6, 4);
      }
      text(ctx, '[Enter] pular', x + w - 6, y + h - 5, '#7d7596', 7, 'right');
    }
    ctx.restore();
  }

  addEventListener('keydown', e => {
    if (active && (e.code === 'Enter' || e.code === 'NumpadEnter') && !document.querySelector('dialog[open]')) done(true);
  });
  function restart() {
    if (store()) store().removeItem(KEY);
    finished = 0; active = false; told = null;
  }
  const again = document.getElementById('tutorialAgain');
  if (again) again.addEventListener('click', restart);

  window.Tutorial = { onState, onEvent, hud, restart, reset, get active() { return active; }, get step() { return step; } };
})();
