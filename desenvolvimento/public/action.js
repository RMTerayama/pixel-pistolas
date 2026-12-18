// Sons curtos de combate, posicionados em relação ao jogador local.
function actionSound(ac, cue, pan = 0, volume = 1) {
  if (!ac || volume <= 0) return;
  const out = ac.createStereoPanner();
  out.pan.value = Math.max(-0.92, Math.min(0.92, pan));
  out.connect(ac.destination);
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
