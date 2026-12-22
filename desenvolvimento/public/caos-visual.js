// Pixel Pistolas — desenho e som dos eventos do caos (gelo, queda de energia, rave, café, anúncios).
// Peça de visuals.js, que cria com CaosVisual({ tone, banner }). As regras ficam em caos.js, no servidor.
window.CaosVisual = function ({ tone, banner }) {
  const W = 640, H = 384, rnd = HD2D.ruido;
  // latest.cx = [evento, 0 aviso / 1 valendo, segundos]; G.CAOS tem nome, cor e clima
  let agora = null, beatAt = 0, beatN = 0, escuro = 0;
  function ler(latest) {
    const cx = latest && latest.cx, def = cx && window.GAME.CAOS[cx[0]];
    return def ? { def, id: def.id, on: cx[1] === 1, left: cx[2] } : null;
  }
  const on = id => !!(agora && agora.on && agora.id === id);
  const SOM = {
    apagao: () => { tone(420, 50, 0.7, 0.1, 'sawtooth'); tone(120, 40, 0.5, 0.08, 'square', 0.15); },
    rave: () => [0, 0.12, 0.24].forEach(d => tone(660, 640, 0.1, 0.07, 'sawtooth', d)),
    granadas: () => tone(2200, 500, 1.1, 0.05, 'sine'),
    gelo: () => [0, 0.06, 0.12, 0.18].forEach((d, i) => tone(1800 + i * 400, 2400 + i * 400, 0.08, 0.03, 'triangle', d)),
    mola: () => tone(160, 900, 0.3, 0.07, 'sine'),
    cafe: () => { tone(300, 900, 0.25, 0.04, 'triangle'); tone(900, 300, 0.2, 0.03, 'triangle', 0.25); },
  };
  function evento(e) {
    const def = window.GAME.CAOS[e.i];
    if (!def) return;
    if (e.act === 'warn') {
      banner(`CLIMA: ${def.name}`, def.color, true, 'caos');
      tone(700, 950, 0.25, 0.05, 'square'); tone(700, 950, 0.25, 0.05, 'square', 0.35);
    } else if (e.act === 'go') {
      banner(`${def.name}!`, def.color, true, 'caos');
      banner(def.desc, def.color, false, 'caos-desc');
      (SOM[def.id] || (() => {}))();
    } else if (e.act === 'end') banner(`fim: ${def.name.toLowerCase()}`, '#c9c2db', false, 'caos');
  }

  // piso escorregadio: brilho de gelo no chão
  function gelo(ctx, t) {
    if (!on('gelo')) return;
    ctx.fillStyle = 'rgba(150,215,255,0.32)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';            // reflexos diagonais
    for (let i = 0; i < 9; i++) { const x = Math.floor(rnd(i, 1) * W); for (let k = 0; k < 60; k++) ctx.fillRect(x + k, Math.floor(rnd(i, 2) * H) + k, 3, 1); }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 70; i++) {
      const x = Math.floor(rnd(i, 3) * W), y = Math.floor(rnd(i, 7) * H);
      if ((t * 2 + rnd(i, 9)) % 1 < 0.25) { ctx.fillRect(x, y, 1, 1); ctx.fillRect(x - 1, y + 1, 3, 1); ctx.fillRect(x, y + 2, 1, 1); }
    }
  }

  // queda de energia: devolve quanto já escureceu (0 a 1); a camada de luz de visuals.js usa esse número
  const apagao = dt => (escuro += ((on('apagao') ? 1 : 0) - escuro) * Math.min(1, dt * 3));

  // festa rave: canhões de luz coloridos no ritmo da batida; aura(x, y, cor, raio) pinta um clarão
  function rave(ctx, aura, t) {
    if (!on('rave')) return;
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
  // na rave os bonecos balançam na batida (altura em pixels)
  const danca = t => (on('rave') ? Math.abs(Math.sin((t - beatAt) * Math.PI / 0.43)) * 2 : 0);

  function cafe(ctx, t, info) {
    if (on('cafe')) for (const p of info.view.players) if (p.al) {   // hora do café: fumacinha na cabeça
      const me = p.id === info.myId, x = me ? info.me.x : p.x, y = (me ? info.me.y - info.myJz : p.y - p.jz) - 20;
      for (let i = 0; i < 3; i++) {
        const k = (t * 1.4 + i / 3 + p.id * 0.37) % 1;
        ctx.fillStyle = `rgba(245,236,220,${0.9 * (1 - k)})`;
        ctx.fillRect(Math.round(x + Math.sin(k * 6 + i * 2) * 3), Math.round(y - k * 14), 2, 2);
      }
    }
  }

  return { atualiza: latest => { agora = ler(latest); }, agora: ler, on, evento, gelo, apagao, rave, danca, cafe };
};
