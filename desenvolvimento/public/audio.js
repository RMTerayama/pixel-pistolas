const AudioJogo = (() => {
const G = window.GAME;
// ---------- som (WebAudio, sem arquivos) ----------
let ac;
function audioInit() {
  try {
    ac = ac || new AudioContext();
    if (ac.state === 'suspended') ac.resume();
  } catch {}
}
addEventListener('pointerdown', audioInit);
addEventListener('keydown', audioInit);
for (const button of document.querySelectorAll('[data-cue]')) {
  button.onclick = () => {
    audioInit();
    const cue = button.dataset.cue;
    actionSound(ac, cue, cue === 'foot' ? -0.7 : 0);
    if (cue === 'tiro') { sfxShot(1, 0, 0); return; }
    if (cue === 'slash') setTimeout(() => actionSound(ac, 'stab'), 70);
    if (cue === 'reload') setTimeout(() => actionSound(ac, 'ready'), G.RELOAD_TIME * 1000);
    if (cue === 'foot') for (let i = 1; i <= 3; i++)
      setTimeout(() => actionSound(ac, 'foot', -0.7 + i * 0.47, 0.9), i * 255);
  };
}
// tela inicial: volume e "sem som" são os mesmos do menu da partida (Esc); mexer aqui muda lá também
function homeSound() {
  const hv = document.getElementById('homeVolume'), hm = document.getElementById('homeMute');
  const v = document.getElementById('volume'), m = document.getElementById('mute');
  if (!hv || !v || typeof Painel === 'undefined') return;
  const sync = () => { hv.value = Painel.prefs.volume; hm.checked = Painel.prefs.mute; };
  sync();
  hv.oninput = () => { v.value = hv.value; v.oninput(); };
  hm.oninput = () => { m.checked = hm.checked; m.oninput(); };
  hv.closest('.ctrl')?.addEventListener('pointerover', sync);   // mudou no jogo (N ou Esc)? atualiza ao voltar
}
homeSound();
function noise(dur, vol, freq) {
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const s = ac.createBufferSource(); s.buffer = b;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = ac.createGain(); g.gain.value = vol;
  s.connect(f).connect(g).connect(Painel.output(ac)); s.start();
}
function tone(f0, f1, dur, vol, type = 'square') {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(f0, ac.currentTime); o.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur);
  g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g).connect(Painel.output(ac)); o.start(); o.stop(ac.currentTime + dur);
}
function sfxShot(v, gun = 0, pan = 0) {
  if (typeof Som !== 'undefined' && Som.play('tiro', { gun, vol: v >= 1 ? 1 : Math.min(1, v * 1.6), far: v >= 1 ? 0 : 0.55, pan })) return;
  // armas da zoeira têm som próprio (o lança-chamas é um sopro baixo a cada partícula)
  if (gun === 10) { noise(0.08, 0.3 * v, 1800); tone(900, 300, 0.12, 0.07 * v, 'triangle'); return; }      // chinelo voando
  if (gun === 11) { noise(0.09, 0.16 * v, 520 + Math.random() * 200); return; }                               // fwoosh
  if (gun === 12) { actionSound(ac, 'bloop', 0, v); return; }
  if (gun === 13) { tone(260, 520, 0.14, 0.06 * v, 'sine'); noise(0.06, 0.1 * v, 900); return; }               // bexiga: fwup
  const [duration, freq, pitch] = [[0.12,2500,300],[0.31,1200,160],[0.07,3200,380],[0.33,4100,550],[0.12,1800,920],[.1,2500,210],[.23,1650,180],[.14,4900,710],[.115,3440,460],[.24,780,1240]][gun] || [0.12,2500,300];
  noise(duration, 0.35 * v, freq);
  tone(pitch, gun === 4 ? 230 : 60, duration * 0.8, 0.12 * v, gun === 4 || gun === 9 ? 'sine' : 'square');
}
function sfxHit() { if (typeof Som !== 'undefined' && Som.play('dano')) return; tone(200, 80, 0.15, 0.2, 'sawtooth'); }
function sfxKill(mine = true) { if (typeof Som !== 'undefined' && Som.play(mine ? 'abate' : 'abate-longe')) return; tone(500, 900, 0.1, 0.08); setTimeout(() => tone(700, 1200, 0.12, 0.08), 90); }


return {audioInit, noise, tone, sfxShot, sfxHit, sfxKill, get context(){return ac;}};
})();
