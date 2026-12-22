// Pixel Pistolas — a morte e o tranco do tiro (só visual; quem manda na partida é o servidor).
//   jogador: voa para longe do tiro, quica, fica estirado com a roupa certa; o chapéu sai rolando
//   zumbi: desmonta (a cabeça pula, o tronco cai de costas e as pernas ainda dão uns passos sozinhas)
//   tranco e careta: por um instante, quem leva tiro é empurrado para longe dele
// As trajetórias são funções puras do tempo desde a morte: o replay da killcam usa as mesmas.
const Queda = (() => {
  const RAD = Math.PI / 180, passo15 = g => Math.round(g / 15) * 15;
  const arco = u => 4 * u * (1 - u), prende = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

  // ---------- trajetórias
  // corpo: d = fração da distância, z = altura, giro em graus (90 = deitado de costas), k e f = quadro de skins.js
  function corpo(idade, explodiu = false) {
    const T1 = explodiu ? 0.5 : 0.36, T2 = 0.2;
    if (idade < T1) {
      const u = Math.max(0, idade / T1);
      return { d: 0.78 * u, z: arco(u) * (explodiu ? 22 : 9), giro: passo15(prende(u * 1.15) * (explodiu ? 450 : 90)), k: 'voo', f: Math.floor(idade * 14) % 2, chao: false };
    }
    if (idade < T1 + T2) { const u = (idade - T1) / T2; return { d: 0.78 + 0.22 * u, z: arco(u) * 3, giro: 90, k: 'caido', f: 0, chao: true }; }
    return { d: 1, z: 0, giro: 90, k: 'caido', f: 1, chao: true };
  }
  // coisa que pula, quica cada vez menos e rola até parar em pé: pulos = [[altura, duração], ...]
  function quica(idade, pulos, voltas) {
    const total = pulos.reduce((s, p) => s + p[1], 0);
    let t = Math.max(0, idade), z = 0;
    for (const [alto, dura] of pulos) { if (t < dura) { z = arco(t / dura) * alto; break; } t -= dura; }
    const u = prende(idade / (total * 1.25)), d = 1 - (1 - u) ** 2;
    return { d, z, giro: passo15(d * 360 * voltas) % 360 };
  }
  const chapeu = idade => quica(idade, [[20, 0.55], [6, 0.3], [2, 0.18]], 3);
  const SOME = 1.5, FIM = 2.1;           // o zumbi desmontado começa a sumir e some (segundos)
  function desmonte(idade, explodiu = false) {
    const cabeca = quica(idade, [[explodiu ? 34 : 24, explodiu ? 0.72 : 0.6], [8, 0.34], [3, 0.2]], 2);
    const u = prende(idade / 0.3), v = prende((idade - 0.3) / 0.16);
    const tronco = { d: u * 0.8 + v * 0.2, queda: u * u, z: arco(v) * 2, giro: passo15(-80 * u) };
    const anda = prende(idade, 0, 0.55), tomba = prende((idade - 0.55) / 0.2);
    const pernas = { anda, quadro: tomba ? 3 : 1 + Math.floor(anda * 18) % 8, giro: passo15(90 * tomba * tomba), tomba };
    return { cabeca, tronco, pernas, alfa: idade < SOME ? 1 : prende(1 - (idade - SOME) / (FIM - SOME)) };
  }

  // ---------- estado
  const golpes = new Map();              // id -> último golpe {a (para onde empurra), t, dor, blast, knife}
  const mortos = new Map();              // id do jogador -> {t0 (null = ainda não apareceu morto), a, lado, dist, ...}
  const zumbis = [];
  const MAX_ZUMBIS = 24;
  const agora = () => performance.now() / 1000;
  const leve = () => typeof Painel !== 'undefined' && Painel.prefs.lightFx;
  const parede = (x, y) => { const G = window.GAME; return !!(G && G.isWall && G.isWall(x, y)); };
  // até onde dá para ir sem entrar na parede
  function livre(x, y, a, dist) {
    let d = 0;
    while (d < dist && !parede(x + Math.cos(a) * (d + 5), y + Math.sin(a) * (d + 5) + 3)) d++;
    return Math.min(d, dist);
  }

  function onEvent(e) {
    if (e.t === 'matchstart') { limpa(); return; }
    if (e.t === 'hit') {
      if (e.bn) return;                  // queimadura não empurra ninguém
      const g = golpes.get(e.id) || { dor: -9 }, t = agora();
      if (golpes.size > 200) golpes.clear();
      g.a = Number.isFinite(e.angle) ? e.angle + Math.PI : null; g.t = t; g.blast = !!e.blast; g.knife = !!e.knife;
      if (t - g.dor > 0.4) g.dor = t;    // fogo contínuo não congela a careta
      golpes.set(e.id, g);
      return;
    }
    if (e.t !== 'kill') return;
    const g = golpes.get(e.vid), a = g && g.a !== null && agora() - g.t < 0.5 ? g.a : null, blast = !!e.blast;
    golpes.delete(e.vid);
    if (e.vid > 0) { mortos.set(e.vid, { t0: null, a, blast, dist: blast ? 26 : e.knife ? 9 : 15 }); return; }
    const z = typeof Painel !== 'undefined' && Painel.zumbi ? Painel.zumbi(e.vid) : null, flip = z ? z.flip : a !== null && Math.cos(a) > 0;
    const ang = a === null ? (flip ? 0 : Math.PI) : a, x = z ? z.x : e.x, y = z ? z.y : e.y;
    if (zumbis.length >= (leve() ? 8 : MAX_ZUMBIS)) zumbis.shift();
    zumbis.push({ x, y, kind: z ? z.kind : 0, v: Math.abs(e.vid) % 4, flip, a: ang, blast, t0: agora(), dist: livre(x, y, ang, blast ? 30 : 18), frente: livre(x, y, flip ? Math.PI : 0, 9) });
  }
  function limpa() { golpes.clear(); mortos.clear(); zumbis.length = 0; }

  // empurrão do tiro (pixels do mundo) e careta
  function tranco(id, t) {
    const g = golpes.get(id), u = g ? (t - g.t) / 0.12 : 1;
    if (!g || g.a === null || u >= 1 || u < 0 || leve()) return [0, 0];
    const k = (g.blast ? 2.4 : 1.5) * (1 - u);
    return [Math.cos(g.a) * k, Math.sin(g.a) * k * 0.6];
  }
  const dor = (id, t) => { const g = golpes.get(id); return !!g && t - g.dor < 0.16; };

  // ---------- jogador
  // m = {a, blast, dist, lado, alcance, voaChapeu}; (x, y) = onde morreu; idade = segundos desde a morte
  function desenhaCorpo(c, p, x, y, idade, m, team = '') {
    if (!window.SKINS || !SKINS.pronto || !SKINS.pronto()) return false;
    const q = corpo(idade, m.blast), sk = SKINS.visual(p), chap = sk[7], cx = x + Math.cos(m.a) * m.alcance * q.d, cy = y + Math.sin(m.a) * m.alcance * q.d;
    const deita = Math.abs(Math.sin(Math.min(q.giro, 90) * RAD)), semChapeu = { id: p.id, c: p.c, sk: chap ? sk.map((v, i) => i === 7 ? 0 : v) : sk };
    const ga = c.globalAlpha;
    if (window.HD2D) HD2D.shadow(c, cx + m.lado * 1.5 * deita, cy + 6.5, 5.5 + 3 * deita, q.z);
    if (chap) {                          // o chapéu pousa mais longe do que o corpo
      const h = chapeu(idade), hx = x + Math.cos(m.a) * m.alcanceChapeu * h.d, hy = y + Math.sin(m.a) * m.alcanceChapeu * h.d + 2 * h.d;
      if (window.HD2D) HD2D.shadow(c, hx, hy + 6, 3.5, h.z);
      c.save(); c.translate(hx, hy + 4 - h.z - 9 * (1 - Math.min(1, idade / 0.5))); c.scale(-m.lado, 1); c.rotate(-h.giro * RAD);
      SKINS.chapeu(c, p, team); c.restore();
    }
    c.save();
    c.translate(Math.round((cx + 2 * m.lado * -deita) * 3) / 3, Math.round((cy + 3 * deita - q.z) * 3) / 3);
    c.scale(-m.lado, 1); c.rotate(-q.giro * RAD);         // desenhado de frente para o tiro: cai de costas
    SKINS.draw(c, semChapeu, 0, 0, { morto: q.k, f: q.f, flip: false, team });
    c.rotate(q.chao ? (q.f ? 2 : -0.9) : -0.5 + Math.sin(idade * 30) * 0.4);
    SKINS.arm(c, team || p.c || '#888888', SKINS.tone(p), false, p);
    c.restore();
    c.globalAlpha = ga;
    return true;
  }
  // direção e alcance de quem morreu; sem o evento (entrou no meio da rodada) já aparece caído
  function prepara(p, x, y, m) {
    if (m.a === null || m.a === undefined) m.a = Math.cos(p.a || 0) < 0 ? 0 : Math.PI;       // de costas para onde mirava
    const c = Math.cos(m.a);
    m.lado = Math.abs(c) > 0.15 ? Math.sign(c) : Math.cos(p.a || 0) < 0 ? 1 : -1;
    m.alcance = livre(x, y, m.a, m.dist); m.alcanceChapeu = livre(x, y, m.a, m.dist * 1.4 + 9);
    return m;
  }
  function jogador(c, p, x, y, t, team) {
    let m = mortos.get(p.id);
    if (!m) mortos.set(p.id, m = { t0: -99, a: null, blast: false, dist: 0, pousou: true });
    if (m.t0 === null) m.t0 = leve() ? t - 99 : t;
    if (m.lado === undefined) prepara(p, x, y, m);
    const idade = t - m.t0;
    if (!m.pousou && corpo(idade, m.blast).chao) {       // a pancada levanta poeira
      m.pousou = true;
      if (idade < 1 && window.FX && FX.poeira) FX.poeira(x + Math.cos(m.a) * m.alcance * 0.78, y + Math.sin(m.a) * m.alcance * 0.78 + 6, 6);
    }
    return desenhaCorpo(c, p, x, y, idade, m, team);
  }
  // voltou à vida (o evento da morte pode chegar um pouco antes de o jogador aparecer morto)
  function vivo(id) { const m = mortos.get(id); if (m && m.t0 !== null) mortos.delete(id); }
  // replay: idade contada por quem chama, na mesma direção da morte de verdade
  function replay(c, p, x, y, idade, team) {
    const m = mortos.get(p.id), r = prepara(p, x, y, { a: m ? m.a : null, blast: !!(m && m.blast), dist: m ? m.dist : 12 });
    return desenhaCorpo(c, p, x, y, idade, r, team);
  }

  // ---------- zumbis
  // centro de cada pedaço na grade (subpixels): cabeça, tronco, pernas
  const CENTRO = [[[16, 17], [14, 32], [14, 45]], [[20, 19], [15, 33], [13, 45]], [[28, 19], [22, 33], [22, 55]]];
  function pecas(c, t) {
    for (let i = zumbis.length - 1; i >= 0; i--) if (t - zumbis[i].t0 >= (leve() ? 0.9 : FIM)) zumbis.splice(i, 1);
    if (!window.SKINS || !SKINS.pedaco) return;
    const ga = c.globalAlpha;
    for (const z of zumbis) {
      const q = desmonte(t - z.t0, z.blast), [cab, tro, per] = CENTRO[z.kind], alto = z.kind === 2 ? 66 : 54, lado = z.flip ? -1 : 1, ux = Math.cos(z.a), uy = Math.sin(z.a);
      const casa = ([a, b], w) => [(a - w / 2) / 3 * lado, 7 - (alto - b) / 3], w = z.kind === 2 ? 45 : 33;    // posição do pedaço no zumbi em pé
      c.globalAlpha = ga * q.alfa;
      const pec = (nome, centro, quadro, x, y, chao, alt, giro) => {
        if (window.HD2D) HD2D.shadow(c, x, chao, nome === 'cabeca' ? 3 : 4.5, alt);
        SKINS.pedaco(c, z.kind, z.v, quadro, nome, centro, x, y, giro * RAD, z.flip);
      };
      { const [hx, hy] = casa(per, w), a = q.pernas.anda / 0.55 * z.frente * lado, g = q.pernas.tomba; pec('pernas', per, q.pernas.quadro, z.x + hx + a, z.y + hy + 1.5 * g, z.y + 6.5, 0, q.pernas.giro); }
      { const [hx, hy] = casa(tro, w), d = z.dist * 0.6 * q.tronco.d; pec('tronco', tro, 9, z.x + hx + ux * d, z.y + hy + (3.5 - hy) * q.tronco.queda - q.tronco.z + uy * d, z.y + 6.5 + uy * d, 2, q.tronco.giro); }
      { const [hx, hy] = casa(cab, w), d = z.dist * 1.4 * q.cabeca.d, f = Math.min(1, (t - z.t0) / 0.55); pec('cabeca', cab, 10, z.x + hx + ux * d, z.y + hy + (4 - hy) * f - q.cabeca.z + uy * d, z.y + 6.5 + uy * d, q.cabeca.z, q.cabeca.giro * (ux * lado < 0 ? -1 : 1)); }
    }
    c.globalAlpha = ga;
  }

  return { onEvent, limpa, tranco, dor, jogador, vivo, replay, pecas, corpo, chapeu, desmonte, FIM, estado: () => ({ golpes: golpes.size, mortos: mortos.size, zumbis: zumbis.length }) };
})();
if (typeof window !== 'undefined') window.Queda = Queda;
if (typeof module !== 'undefined' && module.exports) module.exports = Queda;
