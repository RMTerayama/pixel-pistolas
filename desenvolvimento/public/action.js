// Sons curtos de combate, posicionados em relação ao jogador local.
function actionSound(ac, cue, pan = 0, volume = 1) {
  if (!ac || volume <= 0) return;
  // sons novos (som.js); a granada armada continua com o som antigo, de propósito
  if (cue !== 'armed' && typeof Som !== 'undefined' && Som.CUES[cue] && Som.play(cue, { pan, vol: volume }, ac)) return;
  const out = ac.createStereoPanner();
  out.pan.value = Math.max(-0.92, Math.min(0.92, pan));
  out.connect(Painel.output(ac));
  const now = ac.currentTime;
  function pulse(delay, length, pitch, end, gain, type = 'sine') {
    const t = now + delay, env = ac.createGain();
    let source;
    if (type === 'noise') {
      source = ac.createBufferSource();
      const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * length), ac.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      source.buffer = buffer;
      const filter = ac.createBiquadFilter();
      filter.type = 'bandpass'; filter.frequency.value = pitch; filter.Q.value = 0.7;
      source.connect(filter).connect(env);
    } else {
      source = ac.createOscillator(); source.type = type;
      source.frequency.setValueAtTime(pitch, t);
      source.frequency.exponentialRampToValueAtTime(end, t + length);
      source.connect(env);
    }
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain * volume, t + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, t + length);
    env.connect(out); source.start(t); source.stop(t + length);
  }
  switch (cue) {
    case 'reload':
      pulse(0, .08, 3400, 0, .54, 'noise');
      pulse(.075, .14, 760, 205, .17, 'triangle');
      pulse(.08, .19, 1500, 0, .36, 'noise');
      break;
    case 'ready':
      pulse(0, .07, 1250, 0, .6, 'noise');
      pulse(.052, .09, 2800, 0, .55, 'noise');
      pulse(.052, .1, 510, 220, .2, 'triangle');
      break;
    case 'armed':
      pulse(0, .12, 4300, 0, .34, 'noise');
      pulse(.028, .16, 2350, 2090, .1);
      for (const delay of [.22, .62, .86, 1.01])
        pulse(delay, .085, 1150 + 260 * delay, 1280 + 260 * delay, .13);
      break;
    case 'slash':        // lâmina cortando o ar: chiado que sobe de tom
      pulse(0, .05, 1700, 0, .22, 'noise');
      pulse(.02, .07, 3600, 0, .3, 'noise');
      pulse(.05, .07, 6500, 0, .2, 'noise');
      pulse(0, .1, 900, 2400, .035, 'triangle');
      break;
    case 'stab':         // impacto seco na carne + tinido metálico
      pulse(0, .1, 260, 70, .42, 'triangle');
      pulse(0, .06, 700, 0, .5, 'noise');
      pulse(.012, .28, 3150, 3050, .06);
      pulse(.012, .22, 4730, 4650, .035);
      break;
    case 'tong':         // escudo absorvendo tiro: frigideira (parciais inarmônicos)
      pulse(0, .05, 3200, 0, .35, 'noise');
      for (const [ratio, gain, length] of [[1, .22, .55], [2.76, .1, .4], [5.4, .05, .25]])
        pulse(0, length, 470 * ratio, 455 * ratio, gain, 'triangle');
      break;
    case 'trombone':     // sequência perdida: wah wah wah waaah
      [[0, 294], [.32, 277], [.64, 262]].forEach(([d, f]) => pulse(d, .3, f, f * .985, .11, 'sawtooth'));
      for (let i = 0; i < 7; i++) pulse(.96 + i * .1, .12, i % 2 ? 240 : 252, i % 2 ? 236 : 246, .1 - i * .008, 'sawtooth');
      break;
    case 'boo':          // vaia para quem explodiu a própria granada
      for (const [d, f] of [[0, 175], [.04, 150], [.08, 196], [.12, 132]]) pulse(d, .9, f, f * .7, .045, 'sawtooth');
      pulse(0, .8, 380, 0, .12, 'noise');
      break;
    case 'claps':        // palmas quando o líder muda
      for (let i = 0; i < 12; i++) pulse(i * .07 + Math.random() * .04, .045, 1400 + Math.random() * 1400, 0, .32, 'noise');
      break;
    case 'revenge':      // troco dado: soco + caixa registradora
      pulse(0, .09, 160, 55, .5, 'square');
      pulse(.07, .08, 2400, 0, .35, 'noise');
      pulse(.11, .35, 2093, 2093, .1); pulse(.15, .45, 2637, 2637, .09);
      break;
    case 'king':         // derrubou o rei: fanfarra que despenca
      [[0, 523], [.14, 659], [.28, 784]].forEach(([d, f]) => pulse(d, .16, f, f, .09, 'square'));
      pulse(.46, .7, 784, 98, .14, 'sawtooth');
      pulse(1.05, .25, 120, 40, .3, 'triangle'); pulse(1.05, .2, 500, 0, .3, 'noise');
      break;
    case 'boing':        // dash na cara da parede
      pulse(0, .06, 900, 0, .3, 'noise'); pulse(.02, .35, 520, 140, .12);
      break;
    // ---------- armas da zoeira ----------
    case 'whip':         // chicote: assobio subindo e o estalo seco na ponta
      pulse(0, .16, 500, 2600, .05, 'triangle');
      pulse(.03, .12, 900, 0, .14, 'noise');
      pulse(.15, .035, 5200, 0, .75, 'noise'); pulse(.15, .05, 2400, 0, .4, 'noise');
      break;
    case 'saw':          // motosserra: motor roncando (cada golpe é um pedaço do ronco)
      pulse(0, .13, 118, 104, .16, 'sawtooth'); pulse(0, .13, 236, 210, .07, 'square');
      pulse(0, .12, 1700, 0, .18, 'noise');
      break;
    case 'sword':        // espada longa: chiado largo e o "shiiing" do metal
      pulse(0, .14, 900, 0, .3, 'noise'); pulse(.05, .16, 2300, 0, .25, 'noise');
      pulse(.02, .5, 2490, 2470, .05); pulse(.02, .4, 3730, 3700, .03);
      pulse(0, .2, 330, 990, .03, 'triangle');
      break;
    case 'tlec':         // chinelo quicando na parede
      pulse(0, .04, 2000, 0, .45, 'noise'); pulse(0, .06, 700, 300, .12, 'triangle');
      break;
    case 'plaft':        // chinelada na cara
      pulse(0, .09, 1100, 0, .7, 'noise'); pulse(0, .1, 420, 140, .25, 'triangle');
      pulse(.07, .05, 1600, 0, .3, 'noise');
      break;
    case 'bloop':        // lança-granadas disparando
      pulse(0, .16, 340, 110, .3, 'sine'); pulse(0, .07, 900, 0, .3, 'noise');
      break;
    case 'broke':        // lâmina da caixa acabou
      pulse(0, .07, 3000, 0, .4, 'noise'); pulse(.04, .3, 880, 220, .08, 'square');
      break;
    case 'foot':
      pulse(0, .13, 176, 68, .32);
      pulse(.008, .11, 1150, 0, .38, 'noise');
      pulse(.045, .08, 640, 0, .24, 'noise');
      break;
  }
}

const strides = new Map();
function hearMovement(ac, prev, state, id) {
  const me = state.p.find(p => p.id === id);
  if (!me?.al || !ac) { strides.clear(); return; }
  const old = new Map(prev.p.map(p => [p.id, p]));
  for (const key of strides.keys()) if (!state.p.some(p => p.id === key)) strides.delete(key);
  for (const p of state.p) {
    const last = old.get(p.id);
    if (!last?.al || !p.al || p.ip) { strides.delete(p.id); continue; }
    const dx = p.x - me.x, distance = Math.hypot(dx, p.y - me.y);
    const local = p.id === id;
    const volume = local ? 1 : 0.65 * Math.max(0, 1 - distance / 155);
    if (last.rl !== p.rl) actionSound(ac, p.rl ? 'reload' : 'ready', dx / 90, volume);
    const travel = Math.hypot(p.x - last.x, p.y - last.y);
    if (p.j || last.j || travel > 10 || distance > 145) { strides.delete(p.id); continue; }
    const stride = (strides.get(p.id) || 0) + travel;
    if (stride >= 23) {
      const power = local ? 0.19 : Math.pow(1 - distance / 145, 1.15);
      actionSound(ac, 'foot', dx / 85, power * (p.m ? 0.55 : 1));
    }
    strides.set(p.id, stride % 23);
  }
}
