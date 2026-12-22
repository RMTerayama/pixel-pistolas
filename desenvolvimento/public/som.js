// Pixel Pistolas — motor de som (WebAudio, sem arquivos): todos os sons são sintetizados na hora.
//
// Por que soa melhor que ondas cruas:
//   • envelopes com ataque curto (sem estalo) e queda exponencial; filtros que acompanham a nota;
//   • instrumentos: "lead" (pulso 25% + quadrada desafinada, filtrada), corda dedilhada (Karplus-Strong), sino FM;
//   • ruído rosa/branco pré-gerado (barato) com filtros que varrem, e distorção suave nos tiros;
//   • ambiente: um eco curto (reverb sintetizado) e um compressor no fim, para muitos sons juntos não estourarem;
//   • distância: quem está longe soa mais baixo e abafado, e cada som vem do lado certo (pan).
// play(nome, {pan, vol, far, delay, ...}, ac?) toca um som da tabela CUES; tone() é o "bip" genérico melhorado.
// A granada (pino + bipes e a explosão) continua com o som antigo, de propósito (action.js 'armed' e game.js).
const Som = (() => {
  const chains = new Map();          // AudioContext -> {comp, verb}
  const cacheOf = new Map();         // AudioContext -> {white, pink, curve, pulse, ir, plucks}
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ctxNow = () => (typeof AudioJogo !== 'undefined' && AudioJogo.context) || null;

  // ---------- recursos por contexto ----------
  function res(ac) {
    let r = cacheOf.get(ac);
    if (r) return r;
    const sr = ac.sampleRate, len = Math.floor(sr * 2);
    const white = ac.createBuffer(1, len, sr), pink = ac.createBuffer(1, len, sr);
    const w = white.getChannelData(0), p = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const x = Math.random() * 2 - 1; w[i] = x;
      b0 = 0.99765 * b0 + x * 0.099046; b1 = 0.963 * b1 + x * 0.2965164; b2 = 0.57 * b2 + x * 1.0526913;
      p[i] = (b0 + b1 + b2 + x * 0.1848) * 0.18;
    }
    const curve = new Float32Array(1024);                 // saturação suave (tanh)
    for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); }
    const pulse = {};
    for (const d of [0.125, 0.25]) {
      const N = 32, re = new Float32Array(N), im = new Float32Array(N);
      for (let n = 1; n < N; n++) re[n] = 2 / (n * Math.PI) * Math.sin(n * Math.PI * d);
      pulse[d] = ac.createPeriodicWave(re, im);
    }
    // reverb curto: ruído estéreo caindo (sala pequena), com as primeiras reflexões
    const irLen = Math.floor(sr * 1.1), ir = ac.createBuffer(2, irLen, sr);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2) * (i < sr * 0.012 ? 0.3 : 1);
    }
    r = { white, pink, curve, pulse, ir, plucks: new Map() };
    cacheOf.set(ac, r);
    return r;
  }
  function bus(ac) {
    let b = chains.get(ac);
    if (b) return b;
    const out = typeof Painel !== 'undefined' ? Painel.output(ac) : ac.destination;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -9; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.003; comp.release.value = 0.18;
    comp.connect(out);
    const verb = ac.createConvolver(); verb.buffer = res(ac).ir;
    const wet = ac.createGain(); wet.gain.value = 0.9;
    verb.connect(wet).connect(comp);
    b = { comp, verb };
    chains.set(ac, b);
    return b;
  }
  // canal de um som: filtro de distância -> volume -> pan -> compressor (+ envio para o eco)
  function chan(ac, { pan = 0, vol = 1, far = 0, verb = 0.12 } = {}) {
    const b = bus(ac);
    const g = ac.createGain(); g.gain.value = Math.max(0, vol);
    let input = g;
    if (far > 0) {
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(700, 9000 - far * 7500); f.Q.value = 0.5;
      f.connect(g); input = f;
    }
    let tail = g;
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-0.92, Math.min(0.92, pan || 0)); g.connect(p); tail = p; }
    tail.connect(b.comp);
    const send = ac.createGain(); send.gain.value = verb * (1 + far * 0.8); tail.connect(send).connect(b.verb);
    return input;
  }

  // ---------- vozes ----------
  function envelope(ac, t, a, peak, dur, hold = 0) {
    const g = ac.createGain(), pk = Math.max(1e-4, peak);
    g.gain.setValueAtTime(1e-4, t);
    g.gain.linearRampToValueAtTime(pk, t + a);
    if (hold) g.gain.setValueAtTime(pk, t + a + hold);
    g.gain.exponentialRampToValueAtTime(1e-4, t + Math.max(a + hold + 0.005, dur));
    return g;
  }
  function voices(ac, out, t0) {
    const R = res(ac);
    // tremolo em série, antes do envelope: o ganho oscila entre 1-am e 1 e o envelope continua mandando no fim
    function trem(head, am, rate, t, dur, stop) {
      const g = ac.createGain(), l = ac.createOscillator(), d = ac.createGain();
      g.gain.value = 1 - am / 2; d.gain.value = am / 2; l.frequency.value = rate;
      l.connect(d).connect(g.gain); stop.push(l);
      head.connect(g); return g;
    }
    // oscilador: tipo ('sine', 'triangle', 'sawtooth', 'square', 'pulse25', 'pulse12'), glissando f0 -> f1,
    // lp = filtro passa-baixa (fixo ou varrendo lp -> lp1), vib = vibrato (Hz de desvio), am = tremolo
    function osc(dt, { type = 'sine', f0, f1 = f0, dur, vol, a = 0.004, hold = 0, lp = 0, lp1 = 0, q = 0.7, vib = 0, vibRate = 6, vibDelay = 0, detune = 0, am = 0, amRate = 20 }) {
      const t = t0 + dt, o = ac.createOscillator();
      if (type.startsWith('pulse')) o.setPeriodicWave(R.pulse[type === 'pulse12' ? 0.125 : 0.25]); else o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      if (detune) o.detune.value = detune;
      const env = envelope(ac, t, a, vol, dur, hold);
      let head = o;
      if (lp) {
        const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = q;
        f.frequency.setValueAtTime(lp, t);
        if (lp1) f.frequency.exponentialRampToValueAtTime(lp1, t + dur);
        head.connect(f); head = f;
      }
      const stop = [o];
      if (am) head = trem(head, am, amRate, t, dur, stop);
      head.connect(env).connect(out);
      if (vib) {
        const l = ac.createOscillator(), d = ac.createGain(); l.frequency.value = vibRate;
        d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(vib, t + vibDelay + 0.05);
        l.connect(d).connect(o.frequency); stop.push(l);
      }
      for (const s of stop) { s.start(t); s.stop(t + dur + 0.05); }
    }
    // ruído filtrado: color 'white'/'pink'; type do filtro e varredura f0 -> f1; drive = saturação
    function nz(dt, { dur, vol, a = 0.002, hold = 0, color = 'white', type = 'bandpass', f0 = 1000, f1 = f0, q = 0.8, drive = 0, am = 0, amRate = 30 }) {
      const t = t0 + dt, s = ac.createBufferSource();
      s.buffer = color === 'pink' ? R.pink : R.white;
      const f = ac.createBiquadFilter(); f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const env = envelope(ac, t, a, vol, dur, hold);
      s.connect(f);
      let head = f;
      if (drive) {
        const pre = ac.createGain(); pre.gain.value = drive;
        const sh = ac.createWaveShaper(); sh.curve = R.curve;
        head.connect(pre).connect(sh); head = sh;
      }
      const lfo = [];
      if (am) head = trem(head, am, amRate, t, dur, lfo);
      head.connect(env).connect(out);
      const off = Math.random() * 1.2;
      s.start(t, off, dur + 0.05);
      for (const l of lfo) { l.start(t); l.stop(t + dur + 0.05); }
    }
    // corda dedilhada (Karplus-Strong): besta, notas de "violão"
    function pluck(dt, { f, dur, vol, bright = 0.5 }) {
      const key = Math.round(f) + '|' + bright + '|' + dur;
      let buf = R.plucks.get(key);
      if (!buf) {
        const sr = ac.sampleRate, n = Math.floor(sr * dur), P = Math.max(2, Math.round(sr / f));
        buf = ac.createBuffer(1, n, sr);
        const y = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < Math.min(P, n); i++) { const x = Math.random() * 2 - 1; last = last + (x - last) * (0.25 + bright * 0.7); y[i] = last; }
        for (let i = P; i < n; i++) y[i] = 0.4985 * (y[i - P] + y[i - P - 1 >= 0 ? i - P - 1 : i - P]);
        R.plucks.set(key, buf);
      }
      const s = ac.createBufferSource(); s.buffer = buf;
      const g = ac.createGain(); g.gain.value = vol;
      s.connect(g).connect(out); s.start(t0 + dt);
    }
    // sino (parciais inarmônicos): moeda, conquista, escudo
    function bell(dt, f, dur, vol, partials = [[1, 1], [2.76, 0.35], [5.4, 0.12], [8.93, 0.05]]) {
      for (const [r, k] of partials) osc(dt, { type: 'sine', f0: f * r, dur: dur * (1.1 - Math.min(0.6, r / 15)), vol: vol * k, a: 0.002 });
    }
    // nota do "lead" de 8 bits suavizado: pulso 25% + quadrada levemente desafinada, filtro acompanhando a nota
    function lead(dt, f, dur, vol, { vib = 0, glide = 0 } = {}) {
      const lp = Math.min(4200, f * 5);
      osc(dt, { type: 'pulse25', f0: f, f1: glide || f, dur, vol: vol * 0.7, a: 0.006, lp, vib: vib * f / 100, vibDelay: dur * 0.4 });
      osc(dt, { type: 'square', f0: f, f1: glide || f, dur, vol: vol * 0.3, a: 0.006, lp: lp * 0.7, detune: 8 });
    }
    return { osc, nz, pluck, bell, lead, ac, t0 };
  }

  // ---------- camadas de tiro ----------
  const crack = (v, dt, dur, vol, hp = 2800) => v.nz(dt, { dur, vol, type: 'highpass', f0: hp, a: 0.0008 });
  const body = (v, dt, dur, vol, f0, f1, drive = 2) => v.nz(dt, { dur, vol, type: 'lowpass', f0, f1, q: 0.9, drive, color: 'pink', a: 0.0015 });
  const thump = (v, dt, dur, vol, f0, f1) => v.osc(dt, { type: 'sine', f0, f1, dur, vol, a: 0.002 });
  const click = (v, dt, vol, f = 2800, dur = 0.018) => v.nz(dt, { dur, vol, type: 'bandpass', f0: f, q: 6, a: 0.0005 });
  const SHOT = [
    v => { crack(v, 0, 0.025, 0.5, 3000); body(v, 0, 0.14, 0.7, 2600, 420, 2.2); thump(v, 0, 0.1, 0.5, 160, 55); click(v, 0.06, 0.18, 3200); },   // pistola
    v => { crack(v, 0, 0.035, 0.6, 2000); body(v, 0, 0.42, 1, 1700, 200, 3.5); thump(v, 0, 0.28, 0.85, 110, 36);                                // escopeta + pump
      click(v, 0.36, 0.3, 1600, 0.03); body(v, 0.37, 0.06, 0.12, 900, 500, 1); click(v, 0.46, 0.35, 1100, 0.03); },
    v => { crack(v, 0, 0.015, 0.38, 3600); body(v, 0, 0.075, 0.5, 3200, 900, 2); thump(v, 0, 0.05, 0.32, 190, 80); },                           // SMG
    v => { crack(v, 0, 0.02, 0.85, 3800); body(v, 0, 0.34, 0.8, 2800, 280, 4); thump(v, 0, 0.22, 0.7, 130, 38);                                 // precisão + ferrolho
      click(v, 0.42, 0.22, 2400, 0.025); click(v, 0.52, 0.26, 1800, 0.03); },
    v => { crack(v, 0, 0.02, 0.42, 3200); body(v, 0, 0.1, 0.5, 2400, 600, 2); thump(v, 0, 0.07, 0.35, 170, 70);                                  // ricochete + zunido
      v.osc(0.03, { type: 'sine', f0: 2700, f1: 1500, dur: 0.3, vol: 0.07, vib: 60, vibRate: 22 }); },
    v => { crack(v, 0, 0.02, 0.6, 3000); body(v, 0, 0.16, 0.75, 2200, 380, 3); thump(v, 0, 0.11, 0.55, 140, 48); },                             // fuzil
    v => { crack(v, 0, 0.03, 0.65, 2600); body(v, 0, 0.3, 0.9, 1900, 280, 3); thump(v, 0, 0.2, 0.78, 120, 40);                                  // revólver + tinido do tambor
      v.osc(0.01, { type: 'sine', f0: 1730, dur: 0.35, vol: 0.025 }); v.osc(0.01, { type: 'sine', f0: 2610, dur: 0.25, vol: 0.014 }); },
    v => { v.pluck(0, { f: 165, dur: 0.5, vol: 0.55, bright: 0.6 }); v.nz(0, { dur: 0.02, vol: 0.32, type: 'highpass', f0: 1800 });           // besta: corda + virote
      v.nz(0.01, { dur: 0.2, vol: 0.18, type: 'bandpass', f0: 900, f1: 3200, q: 1.2, a: 0.01 }); },
    v => { for (const [dt, k] of [[0, 1], [0.045, 0.9]]) {                                                                                    // gêmeas: dois tiros
      crack(v, dt, 0.02, 0.4, 3200); body(v, dt, 0.09, 0.45, 2800 * k, 600, 2); thump(v, dt, 0.07, 0.35, 175 * k, 65); } },
    v => { v.osc(0, { type: 'sawtooth', f0: 1600, f1: 160, dur: 0.22, vol: 0.15, lp: 5000, lp1: 500, q: 9 });                                 // plasma: zap ressonante
      v.osc(0, { type: 'sine', f0: 880, f1: 110, dur: 0.2, vol: 0.28 }); v.nz(0, { dur: 0.04, vol: 0.2, type: 'highpass', f0: 4000 });
      v.osc(0, { type: 'square', f0: 3200, f1: 2400, dur: 0.05, vol: 0.035, lp: 6000 }); },
    v => { v.nz(0, { dur: 0.15, vol: 0.35, type: 'bandpass', f0: 500, f1: 2200, q: 1.4, a: 0.01 });                                           // chinelo voando
      v.osc(0, { type: 'triangle', f0: 320, f1: 170, dur: 0.07, vol: 0.2 }); },
    v => { v.nz(0, { dur: 0.2, vol: 0.38, type: 'lowpass', f0: rnd(550, 800), f1: 300, color: 'pink', drive: 1.5, a: 0.02, am: 0.4, amRate: rnd(18, 30) });   // labareda
      v.nz(rnd(0, 0.08), { dur: 0.04, vol: 0.08, type: 'bandpass', f0: rnd(1500, 2600), q: 3 }); },
    v => { v.osc(0, { type: 'sine', f0: 230, f1: 70, dur: 0.2, vol: 0.6 }); v.nz(0, { dur: 0.1, vol: 0.35, type: 'lowpass', f0: 700, f1: 200, color: 'pink' });   // lança-granadas: "tunk"
      v.nz(0, { dur: 0.05, vol: 0.4, type: 'bandpass', f0: 380, q: 5 }); click(v, 0.16, 0.2, 2200); },
    v => { v.osc(0, { type: 'sine', f0: 520, f1: 980, dur: 0.11, vol: 0.18, vib: 25, vibRate: 30 });                                          // bexiga: borracha + sopro
      v.nz(0, { dur: 0.12, vol: 0.15, type: 'bandpass', f0: 700, f1: 1500, q: 1 }); },
  ];
  const SURFACE = { west: 'terra', farm: 'terra', beach: 'areia', city: 'pedra', station: 'pedra', port: 'pedra', park: 'grama', cemetery: 'grama' };
  const surfaceNow = () => { const G = typeof window !== 'undefined' && window.GAME; const m = G && G.MAPS && G.MAPS[G.mapIndex]; return SURFACE[m && m.theme] || 'terra'; };
  const notes = (v, list, step, dur, vol, opt) => list.forEach((f, i) => v.lead(i * step, f, dur, vol, opt));

  // ---------- tabela de sons: nome -> [função, eco] ----------
  const CUES = {
    tiro: [(v, o) => (SHOT[o.gun] || SHOT[0])(v), 0.14],
    // combate
    dano: [v => { thump(v, 0, 0.16, 0.7, 150, 55); v.nz(0, { dur: 0.1, vol: 0.45, type: 'lowpass', f0: 700, f1: 200, color: 'pink' });
      v.osc(0, { type: 'triangle', f0: 220, f1: 110, dur: 0.12, vol: 0.12 }); }, 0.04],
    acerto: [(v, o) => { v.osc(0, { type: 'sine', f0: o.kill ? 1800 : 2200, f1: o.kill ? 1500 : 1900, dur: 0.06, vol: 0.2 });
      v.osc(0, { type: 'triangle', f0: 3300, dur: 0.035, vol: 0.06 }); v.nz(0, { dur: 0.012, vol: 0.12, type: 'highpass', f0: 6000 }); }, 0.03],
    abate: [v => { v.bell(0, 1568, 0.5, 0.2); v.bell(0.06, 2093, 0.4, 0.12); thump(v, 0, 0.12, 0.4, 120, 50);
      v.nz(0.02, { dur: 0.08, vol: 0.06, type: 'highpass', f0: 5000 }); }, 0.25],
    'abate-longe': [v => v.osc(0, { type: 'triangle', f0: 880, f1: 860, dur: 0.12, vol: 0.06 }), 0.2],
    morte: [v => { v.osc(0, { type: 'sawtooth', f0: 330, f1: 80, dur: 0.75, vol: 0.12, lp: 900, lp1: 300 }); thump(v, 0, 0.4, 0.6, 90, 35);
      v.nz(0, { dur: 0.5, vol: 0.2, type: 'lowpass', f0: 400, color: 'pink' }); }, 0.4],
    parede: [v => { v.nz(0, { dur: 0.03, vol: 0.32, type: 'bandpass', f0: rnd(2300, 4500), q: 5 });
      if (Math.random() < 0.15) v.osc(0.01, { type: 'sine', f0: rnd(2800, 3600), f1: 1700, dur: 0.18, vol: 0.05 }); }, 0.15],
    // movimento
    pulo: [v => { v.nz(0, { dur: 0.12, vol: 0.3, type: 'bandpass', f0: 400, f1: 1400, q: 1, color: 'pink', a: 0.01 });
      v.osc(0, { type: 'sine', f0: 200, f1: 300, dur: 0.08, vol: 0.14 }); }, 0.05],
    dash: [v => { v.nz(0, { dur: 0.22, vol: 0.45, type: 'bandpass', f0: 300, f1: 3200, q: 1.2, a: 0.015 });
      v.osc(0, { type: 'sine', f0: 120, f1: 60, dur: 0.15, vol: 0.2 }); }, 0.1],
    foot: [(v, o) => {
      const s = o.surface || surfaceNow(), k = rnd(0.92, 1.08);
      if (s === 'areia') { v.nz(0, { dur: 0.12, vol: 0.35, type: 'bandpass', f0: 2200 * k, q: 0.7, a: 0.012 }); thump(v, 0, 0.05, 0.12, 100 * k, 60); }
      else if (s === 'pedra') { click(v, 0, 0.32, 2200 * k, 0.02); v.nz(0, { dur: 0.05, vol: 0.28, type: 'lowpass', f0: 900 * k }); thump(v, 0, 0.05, 0.3, 150 * k, 70); }
      else if (s === 'grama') { v.nz(0, { dur: 0.1, vol: 0.3, type: 'highpass', f0: 1800 * k, a: 0.012 }); thump(v, 0, 0.05, 0.15, 110 * k, 60); }
      else { v.nz(0, { dur: 0.09, vol: 0.5, type: 'lowpass', f0: 1200 * k, f1: 400, color: 'pink', a: 0.004 }); thump(v, 0, 0.06, 0.25, 120 * k, 60); }
    }, 0.03],
    // armas e lâminas
    reload: [v => { click(v, 0, 0.4, 2400); v.nz(0.02, { dur: 0.09, vol: 0.28, type: 'bandpass', f0: 1300, q: 2 });
      click(v, 0.16, 0.45, 1700, 0.025); thump(v, 0.16, 0.05, 0.3, 300, 160); }, 0.06],
    ready: [v => { click(v, 0, 0.45, 3000); v.nz(0.01, { dur: 0.06, vol: 0.3, type: 'bandpass', f0: 2000, q: 1.5 }); click(v, 0.07, 0.5, 2200, 0.025);
      v.osc(0.07, { type: 'sine', f0: 2600, dur: 0.15, vol: 0.03 }); }, 0.06],
    slash: [v => { v.nz(0, { dur: 0.14, vol: 0.5, type: 'bandpass', f0: 700, f1: 4200, q: 1.6, a: 0.01 });
      v.nz(0.05, { dur: 0.06, vol: 0.12, type: 'highpass', f0: 5000 }); }, 0.08],
    stab: [v => { thump(v, 0, 0.1, 0.55, 200, 70); v.nz(0, { dur: 0.08, vol: 0.5, type: 'lowpass', f0: 900, f1: 250, color: 'pink' });
      v.osc(0.01, { type: 'sine', f0: 3150, dur: 0.25, vol: 0.04 }); v.osc(0.01, { type: 'sine', f0: 4730, dur: 0.2, vol: 0.025 }); }, 0.1],
    tong: [v => { v.nz(0, { dur: 0.03, vol: 0.4, type: 'highpass', f0: 3000 });
      for (const [r, g, d] of [[1, 0.25, 0.7], [2.76, 0.12, 0.5], [5.4, 0.06, 0.3], [8.9, 0.03, 0.2]]) {
        v.osc(0, { type: 'sine', f0: 470 * r, f1: 462 * r, dur: d, vol: g }); v.osc(0, { type: 'sine', f0: 470 * r * 1.004, dur: d * 0.8, vol: g * 0.5 }); } }, 0.25],
    whip: [v => { v.nz(0, { dur: 0.15, vol: 0.35, type: 'bandpass', f0: 500, f1: 2800, q: 1.5, a: 0.02 });
      v.nz(0.14, { dur: 0.012, vol: 1, type: 'highpass', f0: 3500, drive: 3 }); v.nz(0.14, { dur: 0.04, vol: 0.4, type: 'bandpass', f0: 2400 }); }, 0.2],
    saw: [v => { v.osc(0, { type: 'sawtooth', f0: 100, f1: 92, dur: 0.14, vol: 0.28, lp: 1400, am: 0.5, amRate: 28, a: 0.01 });
      v.osc(0, { type: 'square', f0: 200, f1: 186, dur: 0.14, vol: 0.08, lp: 900 }); v.nz(0, { dur: 0.13, vol: 0.22, type: 'bandpass', f0: 3200, q: 2 }); }, 0.05],
    sword: [v => { v.nz(0, { dur: 0.2, vol: 0.5, type: 'bandpass', f0: 500, f1: 3000, q: 1.3, a: 0.015 });
      v.osc(0.03, { type: 'sine', f0: 2490, dur: 0.7, vol: 0.06 }); v.osc(0.03, { type: 'sine', f0: 3730, dur: 0.55, vol: 0.035 });
      v.osc(0.03, { type: 'sine', f0: 5320, dur: 0.4, vol: 0.02 }); v.nz(0.03, { dur: 0.15, vol: 0.1, type: 'highpass', f0: 6000 }); }, 0.35],
    broke: [v => { v.nz(0, { dur: 0.04, vol: 0.6, type: 'highpass', f0: 3500, drive: 2 }); v.osc(0, { type: 'sine', f0: 2900, f1: 2400, dur: 0.35, vol: 0.06 });
      v.osc(0, { type: 'sine', f0: 4100, f1: 3500, dur: 0.25, vol: 0.03 }); v.osc(0.05, { type: 'triangle', f0: 600, f1: 150, dur: 0.25, vol: 0.08 }); }, 0.2],
    tlec: [v => { v.osc(0, { type: 'sine', f0: 420, f1: 260, dur: 0.06, vol: 0.3 }); v.nz(0, { dur: 0.03, vol: 0.35, type: 'bandpass', f0: 1800, q: 2 }); }, 0.1],
    plaft: [v => { v.nz(0, { dur: 0.025, vol: 0.9, type: 'highpass', f0: 2000, drive: 2 }); v.nz(0, { dur: 0.1, vol: 0.6, type: 'lowpass', f0: 1400, f1: 300, color: 'pink' });
      thump(v, 0, 0.08, 0.45, 160, 70); }, 0.2],
    bloop: [v => SHOT[12](v), 0.14],
    // itens e caixas
    'aviso-caixa': [v => v.osc(0, { type: 'sine', f0: 1500, f1: 900, dur: 0.6, vol: 0.08, vib: 15, vibRate: 7, a: 0.05 }), 0.3],
    'caixa-pousa': [v => { thump(v, 0, 0.25, 0.8, 110, 45); v.nz(0, { dur: 0.2, vol: 0.5, type: 'lowpass', f0: 900, f1: 200, color: 'pink' });
      v.nz(0, { dur: 0.08, vol: 0.35, type: 'bandpass', f0: 520, q: 4 }); v.nz(0.02, { dur: 0.3, vol: 0.08, type: 'bandpass', f0: 2000, a: 0.05 }); }, 0.2],
    equipar: [v => { click(v, 0, 0.35, 2600); click(v, 0.07, 0.4, 1700, 0.025);
      v.osc(0.1, { type: 'triangle', f0: 880, dur: 0.2, vol: 0.08 }); v.osc(0.16, { type: 'triangle', f0: 1320, dur: 0.3, vol: 0.07 }); }, 0.2],
    cura: [v => { [523, 659, 784, 1047].forEach((f, i) => { v.osc(i * 0.055, { type: 'triangle', f0: f, dur: 0.3, vol: 0.09 }); v.osc(i * 0.055, { type: 'sine', f0: f * 2, dur: 0.2, vol: 0.03 }); });
      v.nz(0.1, { dur: 0.3, vol: 0.05, type: 'highpass', f0: 6000, a: 0.05 }); }, 0.35],
    raio: [v => { v.osc(0, { type: 'sawtooth', f0: 180, f1: 1400, dur: 0.25, vol: 0.1, lp: 2500, q: 6 });
      v.nz(0, { dur: 0.22, vol: 0.14, type: 'bandpass', f0: 3000, q: 2, am: 0.8, amRate: 45 }); v.osc(0.15, { type: 'sine', f0: 1760, dur: 0.3, vol: 0.05 }); }, 0.3],
    escudo: [v => { v.osc(0, { type: 'sine', f0: 1046, dur: 0.5, vol: 0.09, am: 0.3, amRate: 12 }); v.osc(0.04, { type: 'sine', f0: 1568, dur: 0.45, vol: 0.07 });
      v.osc(0.08, { type: 'sine', f0: 2093, dur: 0.4, vol: 0.05 }); v.nz(0, { dur: 0.25, vol: 0.06, type: 'highpass', f0: 7000, a: 0.03 }); }, 0.4],
    // fogo apagado pela água: tsss que vai fechando
    apagou: [v => { v.nz(0, { dur: 0.5, vol: 0.35, type: 'bandpass', f0: 5200, f1: 1800, q: 0.7, a: 0.01 }); v.nz(0.04, { dur: 0.7, vol: 0.14, type: 'highpass', f0: 3000, a: 0.05 }); }],
    splash: [v => { v.nz(0, { dur: 0.28, vol: 0.5, type: 'bandpass', f0: 900, f1: 500, q: 0.8 }); v.osc(0, { type: 'sine', f0: 700, f1: 180, dur: 0.12, vol: 0.25 });
      v.osc(0.12, { type: 'sine', f0: 1300, f1: 2000, dur: 0.05, vol: 0.08 }); v.osc(0.2, { type: 'sine', f0: 1500, f1: 2300, dur: 0.04, vol: 0.06 }); }, 0.2],
    // bandeira, rodada, anúncios
    'bandeira-pega': [v => notes(v, [784, 1047], 0.09, 0.14, 0.1), 0.2],
    'bandeira-captura': [v => { notes(v, [523, 659, 784, 1047], 0.095, 0.18, 0.1); v.bell(0.38, 2093, 0.6, 0.08); }, 0.3],
    'bandeira-volta': [v => notes(v, [1047, 784], 0.1, 0.16, 0.08), 0.2],
    'bandeira-cai': [v => { thump(v, 0, 0.12, 0.35, 140, 70); v.nz(0, { dur: 0.15, vol: 0.2, type: 'bandpass', f0: 900, a: 0.02 }); }, 0.1],
    'rodada-go': [v => { v.lead(0, 659, 0.12, 0.1); v.lead(0.12, 1319, 0.3, 0.11, { vib: 1.2 }); thump(v, 0, 0.15, 0.4, 120, 50); }, 0.3],
    'rodada-fim': [(v, o) => notes(v, o.empate ? [392, 330] : [523, 784, 1047], 0.11, 0.22, 0.09), 0.3],
    fanfarra: [(v, o) => { const list = [523, 659, 784, 1047, 1319].slice(0, o.n || 3);
      list.forEach((f, i) => v.lead(i * 0.07, f, i === list.length - 1 ? 0.32 : 0.13, 0.09, { vib: i === list.length - 1 ? 1 : 0 })); }, 0.3],
    vitoria: [v => { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => v.lead(i * 0.11, f, i === 6 ? 0.6 : 0.16, 0.09, { vib: i === 6 ? 1.2 : 0 }));
      [131, 165, 196, 262].forEach((f, i) => v.osc(i * 0.22, { type: 'triangle', f0: f, dur: 0.24, vol: 0.12 })); }, 0.35],
    conquista: [v => { notes(v, [392, 523, 659, 784], 0.08, 0.13, 0.08); v.bell(0.34, 1568, 0.6, 0.07); v.bell(0.4, 2093, 0.5, 0.05); }, 0.35],
    contagem: [(v, o) => { const f = o.last ? 1600 : 1250; v.osc(0, { type: 'sine', f0: f, dur: 0.05, vol: 0.22 }); v.nz(0, { dur: 0.03, vol: 0.2, type: 'bandpass', f0: f, q: 8 }); }, 0.1],
    roda: [v => v.osc(0, { type: 'triangle', f0: 600, f1: 720, dur: 0.04, vol: 0.08 }), 0.05],
    batida: [(v, o) => { thump(v, 0, 0.2, 0.7, 150, 40); v.nz(0, { dur: 0.006, vol: 0.2, type: 'highpass', f0: 3000 });
      if (o.hat) v.nz(o.hat, { dur: 0.03, vol: 0.08, type: 'highpass', f0: 8000 }); }, 0.05],
    coracao: [v => { thump(v, 0, 0.12, 0.5, 70, 50); thump(v, 0.16, 0.1, 0.35, 65, 45); }, 0],
    // zoeira
    trombone: [v => { [[0, 294], [0.32, 277], [0.64, 262]].forEach(([d, f]) => v.osc(d, { type: 'sawtooth', f0: f, f1: f * 0.985, dur: 0.3, vol: 0.12, a: 0.02, lp: 1800, lp1: 600, q: 2 }));
      v.osc(0.96, { type: 'sawtooth', f0: 247, f1: 233, dur: 0.95, vol: 0.12, a: 0.02, lp: 1600, lp1: 400, q: 2, vib: 7, vibRate: 6, vibDelay: 0.15 }); }, 0.25],
    boo: [v => { for (let i = 0; i < 6; i++) { const f = rnd(135, 205); v.osc(rnd(0, 0.12), { type: 'sawtooth', f0: f, f1: f * 0.72, dur: 0.9, vol: 0.04, a: 0.08, lp: 700, vib: rnd(3, 6), vibRate: rnd(4, 7) }); }
      v.nz(0, { dur: 0.8, vol: 0.12, type: 'bandpass', f0: 400, color: 'pink', a: 0.08 }); }, 0.3],
    claps: [v => { for (let i = 0; i < 12; i++) { const dt = i * 0.07 + Math.random() * 0.04; v.nz(dt, { dur: 0.05, vol: 0.45, type: 'bandpass', f0: rnd(1100, 2000), q: 1.2 });
      v.nz(dt, { dur: 0.02, vol: 0.15, type: 'highpass', f0: 3000 }); } }, 0.35],
    revenge: [v => { thump(v, 0, 0.12, 0.8, 140, 45); v.nz(0, { dur: 0.08, vol: 0.5, type: 'lowpass', f0: 1200, color: 'pink' }); click(v, 0.1, 0.4, 3000);
      v.bell(0.12, 2093, 0.4, 0.12); v.bell(0.17, 2637, 0.5, 0.1); }, 0.3],
    king: [v => { notes(v, [523, 659, 784], 0.14, 0.15, 0.09);
      v.osc(0.46, { type: 'sawtooth', f0: 784, f1: 98, dur: 0.7, vol: 0.12, lp: 2500, lp1: 400 }); thump(v, 1.05, 0.25, 0.6, 120, 40); v.nz(1.05, { dur: 0.25, vol: 0.3, type: 'lowpass', f0: 600, color: 'pink' }); }, 0.3],
    boing: [v => { v.nz(0, { dur: 0.05, vol: 0.3, type: 'bandpass', f0: 900 }); v.osc(0.02, { type: 'sine', f0: 520, f1: 140, dur: 0.38, vol: 0.15, vib: 60, vibRate: 18 }); }, 0.15],
  };

  // ganho de cada som, calibrado pelo volume médio (RMS) renderizado: tiros perto da explosão antiga,
  // passos discretos, avisos de interface acima do "bip" antigo. Tiros: um valor por arma.
  const GAIN = { dano: 1.2, acerto: 2.2, abate: 1.4, 'abate-longe': 3, parede: 4, pulo: 2, dash: 2, foot: 2, ready: 3, slash: 2.2, stab: 2,
    sword: 2, broke: 1.8, plaft: 2.2, equipar: 1.7, raio: 1.7, splash: 2.2, apagou: 2, cura: 1.4, escudo: 1.3, roda: 2, contagem: 1.5,
    'bandeira-pega': 1.5, 'bandeira-volta': 1.5, 'bandeira-captura': 1.3, 'rodada-go': 1.3, 'rodada-fim': 1.4, fanfarra: 1.4, conquista: 1.3, vitoria: 1.2, boing: 1.4, bloop: 1.5 };
  const GUN_GAIN = [2, 1.1, 2.6, 1.3, 2, 1.8, 1, 0.75, 1.35, 2.1, 3, 1, 1.5, 2.2];
  // limitador de vozes: com 8 jogadores de SMG ou lança-chamas o áudio sozinho pesaria quase um núcleo.
  // Sons de longe (far > 0) do mesmo tipo tocam no máximo a cada FAR_GAP s, e há teto de vozes ao mesmo tempo
  // (quem está longe perde primeiro). Som cortado devolve true: foi tratado, não precisa do som antigo.
  const FAR_GAP = 0.06, MAX_FAR = 20, MAX_ALL = 36, VOICE_LEN = 0.35;
  const busy = new WeakMap();
  function admit(ac, name, o) {
    let st = busy.get(ac);
    if (!st) busy.set(ac, st = { ends: [], last: new Map() });
    const at = ac.currentTime + (o.delay || 0);
    st.ends = st.ends.filter(e => e > at);
    if ((o.far || 0) > 0) {
      const key = name === 'tiro' ? 'tiro' + o.gun : name;
      if (Math.abs(at - (st.last.get(key) ?? -9)) < FAR_GAP || st.ends.length >= MAX_FAR) return false;
      st.last.set(key, at);
    } else if (st.ends.length >= MAX_ALL) return false;
    st.ends.push(at + VOICE_LEN);
    return true;
  }
  function play(name, o = {}, acIn) {
    const cue = CUES[name], ac = acIn || ctxNow();
    if (!cue || !ac) return false;
    if (!admit(ac, name, o)) return true;
    try {
      const k = (GAIN[name] || 1) * (name === 'tiro' ? GUN_GAIN[o.gun] || 1 : 1);
      const out = chan(ac, { pan: o.pan || 0, vol: (o.vol === undefined ? 1 : o.vol) * k, far: o.far || 0, verb: cue[1] });
      cue[0](voices(ac, out, ac.currentTime + (o.delay || 0)), o);
      return true;
    } catch (e) { return false; }
  }
  // "bip" genérico melhorado (anúncios, chapéu, caos, emotes): a forma de onda vira um instrumento suave
  function tone(f0, f1, dur, vol, type = 'square', delay = 0, acIn) {
    const ac = acIn || ctxNow();
    if (!ac) return;
    try {
      const out = chan(ac, { verb: 0.18 }), v = voices(ac, out, ac.currentTime + delay);
      const k = 4.5;                                        // os timbres filtrados soam mais baixos que a onda crua
      if (type === 'square') { v.osc(0, { type: 'pulse25', f0, f1, dur, vol: vol * k * 0.75, a: 0.005, lp: Math.min(4200, Math.max(f0, f1) * 5) });
        v.osc(0, { type: 'square', f0, f1, dur, vol: vol * k * 0.25, a: 0.005, lp: Math.min(3000, Math.max(f0, f1) * 3), detune: 7 }); }
      else if (type === 'sawtooth') v.osc(0, { type: 'sawtooth', f0, f1, dur, vol: vol * k, a: 0.008, lp: Math.min(3500, Math.max(f0, f1) * 4), q: 1.2 });
      else if (type === 'triangle') { v.osc(0, { type: 'triangle', f0, f1, dur, vol: vol * 1.8, a: 0.005 }); v.osc(0, { type: 'sine', f0: f0 * 2, f1: f1 * 2, dur: dur * 0.6, vol: vol * 0.15 }); }
      else v.osc(0, { type: 'sine', f0, f1, dur, vol: vol * 1.5, a: 0.005 });
    } catch {}
  }

  const api = { play, tone, CUES, SHOT, SURFACE, surfaceNow };
  if (typeof window !== 'undefined') window.Som = api;
  return api;
})();
if (typeof module !== 'undefined' && module.exports) module.exports = Som;
