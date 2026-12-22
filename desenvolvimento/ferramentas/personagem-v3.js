// Pixel Pistolas — personagens no estilo v3: volume pintado em 5 tons, como nos jogos de fliperama dos anos 90.
// Cada parte é uma forma com volume (elipse, cápsula); a luz vem de cima e da esquerda e cai numa rampa de 5 cores
// (sombra puxada para o roxo, luz para o amarelo). A arte já sai sombreada: tudo é gravado como detalhe solto
// (alfa 253), e o jogo só acrescenta o contorno e o risco de contato entre as camadas (skins.js).
// Todo tom é "cor escolhida * a + k", para o exportador trocar pelos marcadores de pele, cabelo e roupa.
// Não é usado pelo jogo: gera as folhas com  node ferramentas/exportar-personagens.js --forcar
'use strict';
const HD = require('../public/hd2d');
const SK = require('../public/skins');
const { GW: W, GH: H, SKIN_TONES, HAIR_COLORS } = SK;

const RGB = h => HD.hex2rgb(h);
const { lin, tons: ramp } = HD;
const { LUZ, clareia, tras, elip, caps, uniao, corta, osso, tela } = require('../public/volume');
const PRETO = '#2a1024', DENTE = '#fffaf0', LATAO = '#ffd45a';
const CALCAS = ['#3f78d8', '#383848', '#c79a5c', '#5f7a3c', '#e9e6ee', '#9a2f4e', '#868da0'];

// ---------- poses (as mesmas de QUADROS, em skins.js)
const passo = q => {                                   // pé na corrida: [dx, altura, giro]
  q = ((q % 1) + 1) % 1;
  if (q < 0.45) { const u = q / 0.45; return [8 - 16 * u, u > 0.8 ? (u - 0.8) * 8 : 0, u < 0.12 ? -0.35 : u > 0.75 ? 0.5 : 0]; }
  const u = (q - 0.45) / 0.55; return [-8 + 16 * u, 1.6 + Math.sin(u * Math.PI) * 8, u < 0.55 ? 0.9 - u : -0.3];
};
const PE = [[4, 0, 0], [-5, 0, 0]];
function posar(k, f) {
  // atraso = quanto o cabelo e a capa ficam para trás do corpo (positivo = para baixo); onda = fase do pano;
  // vento = quanto a capa sopra para trás
  const base = { by: 0, lean: 0, hdy: 0, resp: 0, atraso: 0, onda: 0, vento: 0, pes: PE, mao: [9.5, 39], frente: false, braco: 6.4 };
  const parado = i => {                                  // 6 quadros: enche o peito, solta, e o peso balança
    const w = i / 6 * Math.PI * 2, baixo = 0.5 - 0.5 * Math.cos(w);
    return { by: baixo * 1.1, resp: 1.1 - baixo * 1.1, lean: Math.sin(w) * 0.35, atraso: Math.sin(w - 0.7) * 1.1, onda: w, mao: [9.5, 39 + baixo] };
  };
  const corre = i => {                                   // 8 quadros: dois passos; o corpo quica a cada pé no chão
    const c = i / 8, w = c * Math.PI * 4, giro = Math.cos(c * Math.PI * 2);
    return { by: 0.1 + Math.cos(w) * 0.9, lean: 2 + Math.cos(w) * 0.3, atraso: Math.sin(w - 0.5) * 1.5, onda: c * Math.PI * 2, vento: 1,
      pes: [passo(c), passo(c + 0.5)], mao: [14.5 + giro * 8.5, 38.5 - Math.abs(giro) * 2.5] };
  };
  const q = {
    idle: parado(f), piscar: parado(0), walk: corre(f),
    land: { by: 4, hdy: 1, resp: -0.6, atraso: 2.4, onda: 1, pes: [[6, 0, 0], [-6, 0, 0]], mao: [4, 37] },
    jump: { by: -1, atraso: 2, onda: 2, pes: [[4, 7, -0.25], [-4, 5, 0.6]], mao: [3, 23] },
    fall: { by: -1, atraso: -2, onda: 4, pes: [[6, 2, 0.35], [-6, 3, 0.7]], mao: [2, 21] },
    dash: { by: 2, lean: 4, atraso: -1, onda: 3, vento: 1.6, pes: [[8, 0, -0.35], [-10, 1.5, 0.9]], mao: [4, 35] },
    // ---- emotes (a ordem e a velocidade dos quadros estão em EMOTE_ANIM, skins.js)
    up: [{ by: 3, hdy: 1, atraso: 2, mao: [3, 25], braco: 8, pes: [[5, 0, 0], [-6, 0, 0]] }, { by: -0.5, atraso: 1.4, mao: [4, 11], braco: 10, pes: [[4, 1.5, 0.3], [-5, 1.5, 0.4]] },
      { by: -1, atraso: -2, onda: 2, vento: 0.4, mao: [5, 8], braco: 10, pes: [[6, 5, -0.3], [-5, 6, 0.7]] }, { by: 1.6, hdy: 0.6, atraso: 2, mao: [3, 13], braco: 9, pes: [[5, 0, 0], [-6, 0, 0]] }][f],
    laugh: [{ lean: -2, hdy: -1.5, atraso: -1, mao: [18, 36], frente: true, braco: 7 }, { by: 1.2, lean: -2.4, hdy: -0.6, atraso: 1, mao: [18.5, 37], frente: true, braco: 7 },
      { by: 3.2, lean: 2.6, hdy: 1.8, atraso: 2, mao: [20, 42], frente: true, braco: 8 }, { by: 2, lean: 2.4, hdy: 0.8, atraso: -0.6, mao: [19, 39], frente: true, braco: 7.6 }][f],
    chama: [{ mao: [0.5, 21], braco: 7.6, lean: -0.6 }, { mao: [3, 14], braco: 7.6, by: 0.4, atraso: 0.6 }, { mao: [7, 11], braco: 8, lean: 1.2, by: 0.8, hdy: 0.4, atraso: 1 }][f],
    calma: [{ mao: [0.5, 24], braco: 7 }, { mao: [0.5, 29], braco: 7, by: 0.6, hdy: 0.3 }, { mao: [1, 34], braco: 7, by: 1.2, hdy: 0.6, atraso: 0.6 }][f],
    respeito: { by: 0.4 + f * 0.6, hdy: 1.6 + f, atraso: 0.8 + f * 0.6, mao: [18.5, 31], frente: true, braco: 6.6 },
    marra: { by: 1.4 - f * 0.7, resp: f * 0.7, hdy: -f * 0.2, lean: -0.6, mao: [5 + f * 0.6, 17 - f], braco: 7.2, pes: [[6, 0, 0], [-6, 0, 0]] },
    treme: { by: 2.2, hdy: 1.2, lean: f ? 0.9 : -0.9, atraso: f ? 0.8 : -0.8, mao: [19, 27], frente: true, braco: 7, pes: [[2.5, 0, 0.35], [-2.5, 0, -0.35]] },
    dance: [{ by: 1, lean: -2, atraso: -1, mao: [2, 20], pes: [[8, 4, -0.4], [-5, 0, 0]] }, { by: -0.8, atraso: -1.6, onda: 1, mao: [5, 12], braco: 9, pes: [[4, 1.5, 0.3], [-4, 1.5, 0.3]] },
      { by: 1, lean: 2, atraso: 1, onda: 2, mao: [10, 39], pes: [[5, 0, 0], [-9, 4, 0.7]] }, { by: 2.4, lean: 2.6, atraso: 2, onda: 3, mao: [4, 31], pes: [[8, 0, 0], [-7, 0, 0]] },
      { by: -0.8, atraso: -1.6, onda: 4, mao: [3, 14], braco: 9, pes: [[4, 1.5, 0.3], [-4, 1.5, 0.3]] }, { by: 2.4, lean: -2.6, atraso: 2, onda: 5, mao: [9, 39], pes: [[7, 0, 0], [-8, 0, 0]] }][f],
    // levou tiro; voando para trás ao morrer; e no chão (caido0 = a pancada, caido1 = estirado). Os de morte são
    // desenhados em pé e o jogo deita (queda.js); "deita" = quanto vão girar, para a luz continuar vindo de cima
    dor: { by: 1.4, lean: -3.4, hdy: -1, atraso: -2.4, onda: 2, vento: -0.4, pes: [[7, 2.5, -0.45], [-5, 0, 0]], mao: [6, 23] },
    voo: { lean: -1.5, hdy: 1, atraso: -3, onda: 3, vento: -0.5, deita: 45, pes: f ? [[10, 6, -0.7], [6, 11, -0.2]] : [[9, 11, -0.4], [7, 5, -0.8]], mao: f ? [25, 25] : [23, 19] },
    caido: f ? { hdy: 0.5, atraso: 0.6, onda: 1, vento: -0.6, deita: 90, pes: [[6, 5, -0.1], [-2, -0.5, 0.15]], mao: [7, 38] }
      : { by: 1, hdy: 1.5, atraso: -2, onda: 2, vento: -0.3, deita: 90, pes: [[11, 9, -0.5], [8, 4, -0.3]], mao: [24, 24] },
    sad: { mao: [21.5, 22], frente: true, braco: 7.5, ...[{ hdy: 2, by: 1, atraso: 1 }, { hdy: 2.6, by: 1.4, lean: 1, atraso: 1.4 }, { hdy: 2.6, by: 2.4, lean: -0.6, atraso: 1.8 }, { hdy: 2, by: 0.8, lean: 0.4, atraso: -0.4 }][f] },
  }[k] || {};
  return { ...base, ...q };
}

const crespo = (x, y) => Math.sin(x * 1.9 + Math.sin(y * 1.3) * 1.4) * Math.sin(y * 1.8 + x * 0.5) * 0.3;
const fios = (px, f = 0.2) => (x, y) => Math.sin((x - px) * 2.1 + y * 0.35) > 0.55 ? -f : 0;     // mechas quase verticais
const TC = [-0.1, 0.32, 0.72, 0.98];                                                              // cabelo: brilho só no alto

function buildSlots(sk, cores, pose) {
  const [, hair, , beard, outfit, pants, acc, hat, shoes, back] = sk, k = pose.k, f = pose.f | 0;
  const ergue = ['up', 'jump', 'fall', 'chama', 'calma', 'marra', 'dance'].includes(k);
  const Q = posar(k, f), at = Q.atraso, gira = (Q.deita || 0) * Math.PI / 180;
  const luz = gira ? [LUZ[0] * Math.cos(gira) - LUZ[1] * Math.sin(gira), LUZ[0] * Math.sin(gira) + LUZ[1] * Math.cos(gira), LUZ[2]] : LUZ;
  const { slots, slot, part, p, sobre, fila } = tela(W, H, pose.camadas, luz);
  const pele = ramp(cores.pele), cab = ramp(cores.cabelo, { l: 0.2, h: 0.42 }), roupa = ramp(cores.roupa);
  const branco = [RGB('#6f5f8e'), RGB('#b3a6c6'), RGB('#ece6ea'), RGB('#fffaf0'), RGB('#ffffff')];
  const couro = ramp('#8e5630'), metal = ramp('#98a2b8'), aco = ramp('#4c5068'), ouro = ramp('#f5b820');
  const calca = ramp(CALCAS[pants]);
  const bacia = [16 + Q.lean * 0.2, 38.5 + Q.by], peito = [16 + Q.lean * 0.7, 30 + Q.by - Q.resp * 0.5];
  const cx = 17 + Q.lean, cy = 15.5 + Q.by + Q.hdy - Q.resp * 0.3, [px, py] = peito, [bx, by] = bacia;
  const X = Math.round(cx), Y = Math.round(cy);
  const longa = outfit === 2 || outfit === 4 || outfit === 5, regata = outfit === 1;

  // ================= costas
  slot('costas');
  if (back === 1) {                                                    // capa: abre para trás e balança
    const fim = 49 - Q.vento * 4.5 + (at < 0 ? at * 0.8 : 0), abre = 7 + Q.vento * 2.2 + (k === 'jump' ? 1 : k === 'fall' ? 5 : 0), y0 = py - 6;
    const capa = [roupa[0], roupa[0], roupa[1], roupa[2], roupa[3]];
    part((x, y) => {
      const u = (y - y0) / (fim - y0); if (u < 0 || u > 1) return null;
      const e = px - 6.5 - abre * u ** 0.55 - Math.sin(u * 4 - Q.onda) * u * (0.7 + Q.vento * 0.9), d = px + 2;
      if (x < e || x > d || y > fim - ((x + 60) % 4 < 1.5 ? 1 : 0)) return null;
      const n = Math.sin((x - e) * 1.05 + u * 1.5 - Q.onda); return [n * 0.7, -0.15, 0.7];
    }, capa, { th: [-0.1, 0.2, 0.62, 0.95] });
  }
  if (back === 2) {                                                    // mochila com cobertor enrolado
    const mx = px - 9.5, my = py + 1 + at, m = ramp('#2fb27a');
    part(elip(mx, my - 6.6, 3.4, 2.2, 2.4), ramp('#ff5a4a')); p(mx, my - 7, '#ffd0a0');
    part(elip(mx, my, 5.6, 7.2, 3), m, { dobras: [[mx - 4, my - 2, mx + 3, my - 2, 0.3]] });
    part(elip(mx - 1.4, my + 3, 3.4, 2.9, 3), m, { d: 0.1 }); p(mx - 2, my + 1, '#ffe89a'); p(mx - 1, my + 1, '#d89a2a');
  }
  if (back === 3) {                                                    // asas: três fileiras de penas
    const bate = k === 'jump' ? -4 : k === 'fall' ? -6 : at, pena = [RGB('#8078b4'), RGB('#b8b6e0'), RGB('#e8e8fa'), RGB('#ffffff'), RGB('#ffffff')];
    for (let i = 4; i >= 0; i--) part(caps(px - 5, py - 2 + i, 2.6, px - [11, 13.4, 14, 12.4, 9.6][i], py - 10 + i * 5.2 + bate * (1 - i * 0.15), 1.5), pena);
    part(caps(px - 5, py - 3, 3, px - 9, py - 7 + bate * 0.8, 2.6), pena, { d: 0.12 });
  }
  if (back === 4) {                                                    // jetpack: dois tanques, bico e fogo no ar
    const mx = px - 8.6, my = py + at * 0.4, verm = ramp('#e8402e');
    if (k === 'jump' || k === 'fall' || k === 'dash') {
      part(caps(mx, my + 10, 2.6, mx - 1, my + 16, 0.9), [RGB('#c8301c'), RGB('#ff6a1e'), RGB('#ff9a2a'), RGB('#ffd23e'), RGB('#fff6c8')], { th: [-0.4, 0, 0.35, 0.7] });
      part(caps(mx, my + 9, 1.4, mx, my + 13, 0.7), [RGB('#ffd23e'), RGB('#ffe88a'), RGB('#fff6c8'), RGB('#ffffff'), RGB('#ffffff')], { linha: false });
    }
    part(caps(mx, my + 7, 2.1, mx, my + 9, 2.6), aco);
    part(caps(mx + 2, my - 3, 3, mx + 2, my + 4, 3), tras(metal));
    part(caps(mx - 1.4, my - 3.4, 3.4, mx - 1.4, my + 4, 3.4), metal);
    part(corta(caps(mx - 1.4, my - 3.4, 3.4, mx - 1.4, my + 4, 3.4), (x, y) => y < my - 3), verm, { linha: false });
    fila(mx - 4, mx + 1, my + 2, metal[0], sobre); p(mx - 2, my, '#ffe066'); p(mx - 2, my + 1, '#e8402e');
  }

  // ================= cabelo de trás
  slot('cabeloTras');
  const gomos = r => { const l = []; for (let i = 0; i < 9; i++) { const a = 1.9 + i * 0.5; l.push(elip(cx - 1.4 + Math.cos(a) * 9.4, cy - 2 + at * 0.4 + Math.sin(a) * 7.6, r, r)); } return l; };
  const afro = uniao(...gomos(3.9).map(g => (x, y) => { const n = g(x, y); return n && [n[0], n[1], n[2] * 0.7]; }), elip(cx - 1.4, cy - 2 + at * 0.4, 11, 9.4));
  const cachos = uniao(...gomos(3.7).map(g => (x, y) => { const n = g(x, y); return n && [n[0], n[1], n[2] * 0.95]; }));
  if (hair === 3) part(afro, cab, { textura: crespo, th: TC });
  if (hair === 8) part(uniao(cachos, elip(cx - 8, cy + 7 + at, 3.4, 3.4), elip(cx - 5, cy + 10 + at, 3, 2.8)), cab, { th: TC });
  if (hair === 4) part(uniao(elip(cx - 5, cy + 1, 7, 9, 2.4), caps(cx - 5.5, cy + 5, 5.4, cx - 7 - Q.lean * 0.6, cy + 16 + at, 3.4)), cab, { textura: fios(cx, 0.3), th: TC });
  if (hair === 5) {                                                    // rabo de cavalo solto no movimento
    const vx = Q.lean * 0.9 + (k === 'fall' ? 1 : 0), vy = k === 'fall' ? -6 : 0;
    part(uniao(caps(cx - 9, cy - 3, 2.6, cx - 11.4 - vx * 0.4, cy + 3 + at + vy * 0.5, 3.1), caps(cx - 11.4 - vx * 0.4, cy + 3 + at + vy * 0.5, 3.1, cx - 10.6 - vx, cy + 11 + at + vy, 1.2)), cab, { textura: fios(cx, 0.25), th: TC });
    part(elip(cx - 8.6, cy - 3.4, 1.7, 2.2), ramp('#ff4a5e'));
  }
  slot('capuz');
  if (outfit === 4) part(uniao(elip(px - 5, py - 6.4, 6, 3.8), elip(px - 8, py - 4, 3.4, 3.4)), tras(roupa), { d: 0.16, dobras: [[px - 9, py - 5, px - 3, py - 4, 0.3]] });

  // ================= pernas e pés
  const perna = (i, ehTras, camada, camadaPe) => {
    const [dx, alt, giro] = Q.pes[i], t = r => ehTras ? tras(r) : r;
    const hx = bx + (ehTras ? 2 : -1.5), hy = by + 0.5, [kx, ky, fx, fy] = osso(hx, hy, bx + dx, 48.4 - alt, 6.8, 6.6, 1);
    slot(camada);
    const vinco = pants === 4 || pants === 1;
    part(uniao(caps(hx, hy, 4.4, kx, ky, 3.7), caps(kx, ky, 3.7, fx, fy - 0.5, 3)), t(calca), {
      d: ehTras ? 0 : 0.14, dobras: vinco ? [[kx + 0.6, ky - 2, fx + 0.6, fy - 1, 0.22]] : [[kx - 3, ky + 0.5, kx + 1, ky + 1.5, 0.35], [hx - 2, hy + 3, hx + 2, hy + 2, 0.22]] });
    if (pants === 0) part(caps(fx - 2.3, fy - 1, 1.6, fx + 2.3, fy - 1, 1.6), clareia(t(calca), ehTras ? 0.2 : 0.5));       // barra virada
    if ((pants === 2 || pants === 3) && !ehTras) part(elip((hx + kx) / 2 - 1.6, (hy + ky) / 2 + 1.6, 2.4, 2.5, 3), calca, { d: 0.12 });   // bolso
    if (pants === 3) for (const [a, b, c] of [[-2, 3, 0], [1, 4, 1], [2, 2, 0], [-1, 7, 1], [1, 8, 0], [0, 5, 1]]) {                       // camuflado
      sobre(hx + a, hy + b, c ? '#3c4a28' : '#8a7a48'); sobre(hx + a + 1, hy + b, c ? '#3c4a28' : '#8a7a48'); }
    if (pants === 6) fila(fx - 2.5, fx + 2.5, fy - 1, t(calca)[1], sobre);

    slot(camadaPe);
    const c = Math.cos(giro), s = Math.sin(giro), q = (x, y) => [fx + x * c - y * s, fy + x * s + y * c];
    const g = (a, b, r, d, e, r2) => caps(...q(a, b), r, ...q(d, e), r2), pt = (a, b, cor) => { const [x, y] = q(a, b); p(x, y, cor); };
    const sola = (r, x0 = -2.6, x1 = 6.4) => part(g(x0, 4, 1.35, x1, 4, 1.35), t(r), { th: [-0.5, 0, 0.4, 0.8] });
    const corpo = r => part(uniao(g(-1.2, 0.8, 2.6, 1.6, 1.6, 2.7), g(1.6, 1.9, 2.3, 4.6, 2.3, 2)), t(r));
    if (shoes === 1 || shoes === 5) {                                   // tênis: branco com faixa, ou colorido
      const r = shoes === 5 ? roupa : branco, b = t(branco);
      sola(shoes === 5 ? branco : ramp('#ff5a4a')); corpo(r); part(g(5.4, 2.4, 1.6, 5.8, 2.6, 1.5), b, { th: [-0.5, 0, 0.3, 0.8] });
      for (const [a, d] of [[1.6, -0.4], [3, 0.6]]) pt(a, d, shoes === 5 ? b[3] : t(roupa)[1]);
      if (shoes === 1) { pt(-1, 2, t(roupa)[2]); pt(0, 2, t(roupa)[2]); pt(1, 3, t(roupa)[2]); }
    } else if (shoes === 0) {                                           // sapato social de bico brilhante
      const r = ramp('#7a3a22', { h: 0.8 }); sola(aco, -2.4, 6); corpo(r); part(g(4.6, 2.4, 1.8, 6, 2.8, 1.3), t(r), { d: 0.14, linha: false }); pt(1.6, 0, t(r)[0]); pt(2.6, 0.6, t(r)[0]);
    } else if (shoes === 3) {                                           // chinelo: pé de fora, tira e sola azul
      part(uniao(g(-1, 1, 2, -0.6, 2, 2.1), g(-0.4, 2.2, 1.9, 5.2, 2.7, 1.4)), t(pele)); sola(ramp('#2f8af0'), -2.6, 6.2);
      pt(4, 1.2, t(ramp('#2f8af0'))[3]); pt(3, 1, t(ramp('#2f8af0'))[2]); pt(2, 1.6, t(ramp('#2f8af0'))[2]); pt(1, 2.4, t(ramp('#2f8af0'))[1]); pt(6, 2, t(pele)[1]);
    } else {                                                            // bota de couro (2) e coturno (4)
      const r = shoes === 2 ? ramp('#b5682e') : ramp('#4a4a60', { l: 0.24 });
      sola(shoes === 2 ? couro : aco); part(g(-0.4, -3, 3.1, -0.2, 1, 2.9), t(r)); corpo(r);
      part(g(-2.6, -4.6, 1.3, 2.2, -4.6, 1.3), t(shoes === 2 ? ramp('#e0a060') : r), { d: 0.1 });
      if (shoes === 4) for (const [a, d] of [[1.6, -2.6], [2, -1], [2.8, 0.4]]) pt(a, d, t(branco)[1]); else { pt(1, -1, t(ouro)[3]); pt(2, -1, t(ouro)[2]); }
    }
  };
  perna(1, true, 'pernaTras', 'peTras');

  // ================= braço de trás (vai para a frente de tudo na risada e na mão no rosto)
  {
    const sx = px - (Q.frente || ergue && Q.mao[1] < 36 ? 5.4 : 3.4), sy = py - 2.6, [ex, ey, mx, my] = osso(sx, sy, Q.mao[0] + Q.lean * 0.6, Q.mao[1], Q.braco, Q.braco, Q.frente || k === 'up' && f || k === 'dance' && Q.braco > 8 || k === 'marra' || k === 'chama' ? 1 : -1);
    const t = r => Q.frente ? r : tras(r), d = Q.frente ? 0 : 0.14;
    slot('mao');
    if (!longa) part(caps(ex, ey, 2.5, mx, my, 2.1), t(pele), { d }); if (regata) part(caps(sx, sy, 3, ex, ey, 2.6), t(pele), { d });
    part(elip(mx, my, 3, 2.8), t(pele), { d }); p(mx + 1, my + 1, t(pele)[0]); p(mx + 1, my - 1, t(pele)[1]);
    slot('manga');
    const li = outfit === 6 ? [clareia(t(roupa), 0.72), (x, y) => Math.floor((y + 1) / 2.5) % 2 === 0] : null;
    if (longa) {
      part(uniao(caps(sx, sy, 3.7, ex, ey, 3.2), caps(ex, ey, 3.2, ex + (mx - ex) * 0.8, ey + (my - ey) * 0.8, 2.7)), t(roupa), { d, dobras: [[ex - 2, ey, ex + 2, ey + 1, 0.3]] });
      const u = 0.86; part(elip(ex + (mx - ex) * u, ey + (my - ey) * u, 2.7, 1.5), outfit === 5 ? t(branco) : t(roupa), { d: d - (outfit === 5 ? 0 : 0.35) });
    } else if (!regata) part(caps(sx, sy, 3.8, sx + (ex - sx) * 0.75, sy + (ey - sy) * 0.75, 3.4), t(roupa), { d, outra: li });
  }
  perna(0, false, 'pernaFrente', 'peFrente');

  slot('quadril');
  part(elip(bx + 0.2, by + 0.6, 6.7, 3.6, 2.6), calca);
  part(corta(elip(bx + 0.2, by + 0.4, 6.9, 3.4, 3), (x, y) => y < by - 0.4), couro); p(bx + 4, by - 1, '#ffe89a'); p(bx + 5, by - 1, LATAO); p(bx + 4, by - 2, LATAO);

  // ================= tronco
  slot('tronco');
  const solta = outfit === 7 || outfit === 4 ? 1 : 0, curto = regata || outfit === 5 ? 0.6 : 0;
  const corpo = uniao(elip(px, py, 8 + Q.resp * 0.3, 7.6 + Q.resp * 0.3, 2.6), elip(bx + 0.3, by - 3 - curto, 7.2 + solta * 0.5, 4.8 + solta, 2.6));
  const dobras = [[bx + 6, by - 6, bx + 1, by - 3, 0.3], [bx - 5, by - 4, bx - 1, by - 1.5, 0.26]];
  const gola = (r = 2.6, a = 1.6) => { part(corta(elip(px + 2.4, py - 7, r + 0.9, a + 1), (x, y) => corpo(x, y)), [roupa[0], roupa[0], roupa[1], roupa[1], roupa[2]], { linha: false }); part(corta(elip(px + 2.6, py - 7.4, r, a), (x, y) => corpo(x, y)), tras(pele), { linha: false }); };
  switch (outfit) {
    case 1:                                                                        // regata: ombros e peito de fora
      part(corpo, pele);
      part(corta(corpo, (x, y) => y > py - 2.6 || (x > px - 3.4 && x < px - 0.8) || (x > px + 4.4 && x < px + 6.6 && y > py - 6)), roupa, { dobras });
      part(corta(elip(px + 1.9, py - 3.4, 2.7, 2.8), (x, y) => y > py - 5), pele, { linha: false }); p(px + 2, py - 1, roupa[0]); p(px + 1, py - 1, roupa[1]); p(px + 3, py - 1, roupa[1]);
      break;
    case 2: {                                                                      // jaqueta aberta: gola, zíper e camiseta clara
      part(corpo, branco, { dobras });
      part(corta(corpo, (x, y) => x < px + 1.6 + (y - py) * 0.05 || x > px + 6.2), roupa, { dobras: [...dobras, [px - 5, py + 2, px - 2, py + 2.4, 0.4]] });
      for (let y = Math.round(py - 5); y < by; y += 2) sobre(px + 1.4, y, '#fff0b8');
      part(uniao(caps(px - 1.6, py - 7, 1.8, px + 1.4, py - 3.4, 1.3), caps(px + 6.6, py - 6, 1.2, px + 6, py - 3.6, 1)), roupa, { d: 0.2 });
      part(corta(corpo, (x, y) => y > by - 0.8 && x < px + 2), tras(roupa));
      break;
    }
    case 3: {                                                                      // colete tático sobre a camiseta
      const v = ramp('#6f8046', { l: 0.24 });
      part(corpo, roupa, { dobras }); gola();
      part(corta(uniao(elip(px + 0.4, py + 0.8, 7.8, 7, 3.4)), (x, y) => y > py - 5 && !(y < py - 2 && x > px + 0.6 && x < px + 4.6)), v, { dobras: [[px - 7, py - 1, px + 7, py - 1, 0.25]] });
      for (const dx of [-4, 0.6, 5]) { part(elip(px + dx, py + 3.6, 2.2, 2.7, 3.4), v, { d: 0.12 }); p(px + dx, py + 2, v[0]); p(px + dx, py + 3, LATAO); }
      part(caps(px - 4.4, py - 3.6, 1.2, px - 4.4, py - 1.6, 1.2), aco); p(px - 5, py - 6, '#383848'); p(px - 5, py - 7, '#ff5a3a');       // rádio
      break;
    }
    case 4:                                                                        // moletom: bolso canguru, cordão e punho na barra
      part(corpo, roupa, { dobras }); part(caps(px - 1, py - 6.4, 1.7, px + 5, py - 5.6, 1.6), tras(roupa), { d: 0.25 });
      part(elip(px + 1.6, py + 4.4, 4.8, 2.7, 3), roupa, { d: -0.06 }); part(corta(corpo, (x, y) => y > by - 0.2), tras(roupa), { textura: x => x % 2 ? 0.25 : 0 });
      for (const [a, b] of [[1, -4], [1, -3], [1, -2], [4, -4], [4, -3]]) p(px + a, py + b, DENTE); p(px + 1, py - 1, LATAO); p(px + 4, py - 2, LATAO);
      break;
    case 5: {                                                                      // terno: lapelas, camisa, gravata e lenço
      part(corpo, branco); const g = ramp('#e0303e');
      part(uniao(elip(px + 2.8, py - 5, 1.6, 1.4), caps(px + 2.8, py - 4, 0.9, px + 3, py + 0.6, 1.6)), g);
      part(corta(corpo, (x, y) => x < px + 2.4 + (y - py - 1) * 0.42 || x > px + 3.6 - (y - py - 1) * 0.42 || y > py + 2.6), roupa, { dobras: [...dobras, [px + 3, py + 3, px + 2, by, 0.45]] });
      part(caps(px - 0.6, py - 6, 1.5, px + 1.6, py - 0.6, 1.1), roupa, { d: 0.22 }); part(caps(px + 6.4, py - 5, 1.1, px + 4.8, py - 0.4, 0.9), roupa, { d: 0.12 });
      p(px + 3, py + 4, LATAO); p(px + 2, py + 6, LATAO); p(px - 4, py - 2, DENTE); p(px - 3, py - 3, DENTE); p(px - 3, py - 2, DENTE);
      break;
    }
    case 6:                                                                        // listrada
      part(corpo, roupa, { dobras, outra: [clareia(roupa, 0.72), (x, y) => (Math.round(y - py + 0.05 * (x - px) ** 2 + 40) % 5) < 2] }); gola();
      break;
    case 7:                                                                        // havaiana: flores e gola aberta
      part(corpo, roupa, { dobras });
      for (const [a, b, c] of [[-4, -3, 0], [5, 0, 0], [-1, 1, 1], [-5, 4, 1], [3, 5, 0], [-2, 6, 0], [6, -4, 1]]) {
        const m = c ? '#fff6e0' : '#ff5a8a'; for (const [u, v] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) sobre(px + a + u, py + b + v, m); sobre(px + a, py + b, '#ffd23e'); sobre(px + a + 1, py + b + 1, '#2f9a5a'); }
      part(corta(corpo, (x, y) => y < py - 1 && Math.abs(x - px - 2.6) < (py - 1 - y) * 0.55), pele);
      part(caps(px - 1.6, py - 6.4, 1.3, px + 1.4, py - 2.6, 0.9), roupa, { d: 0.25 }); part(caps(px + 6.4, py - 5.6, 1, px + 4.2, py - 2.6, 0.8), roupa, { d: 0.1 });
      break;
    default:                                                                       // camiseta
      part(corpo, roupa, { dobras }); gola();
  }
  const ombro = [Math.round(px + 1), Math.round(py - 3)];

  slot('alca');
  if (back === 2 || back === 4) { part(caps(px - 4.6, py - 6, 1.2, px - 5, py + 3, 1.2), back === 2 ? ramp('#2fb27a') : aco, { d: 0.15 }); p(px - 5, py, LATAO); }
  if (back === 1) { part(caps(px - 5, py - 6.2, 1.6, px + 4, py - 5.4, 1.3), roupa, { d: -0.1 }); p(px + 4, py - 5, '#ffe89a'); p(px + 4, py - 4, LATAO); }

  // ================= cabeça
  const rosto = uniao(elip(cx + 1.6, cy + 0.6, 7.6, 7.2, 2.3), elip(cx + 2.4, cy + 4, 6.2, 4.6, 2.2)), cranio = elip(cx - 0.6, cy - 1, 9, 8.6, 2.1);
  const cabeca = uniao(rosto, cranio);
  slot('barbaPeito');
  if (beard === 5) { part(uniao(caps(cx + 2, cy + 7, 5.6, cx + 2.6, cy + 13 + at * 0.5, 2.4)), cab, { textura: fios(cx, 0.3), th: TC }); part(elip(cx + 2.6, cy + 13.6 + at * 0.5, 1.6, 1), ramp('#ff5a4a')); }
  slot('cabeca');
  part(caps(cx, cy + 6, 3, px + 0.5, py - 6, 3.2), pele, { d: -0.35 });
  part((x, y) => { const n = cabeca(x, y); if (!n) return null; const a = (x - cx - 0.6) / 10, b = (y - cy) / 9.4, m = Math.min(1, Math.hypot(a, b)); return [a * m, b * m, Math.sqrt(Math.max(0, 1 - m ** 4))]; }, pele, { th: [-0.2, 0.12, 0.7, 0.95] });
  for (const [a, b] of [[0, 4], [1, 4], [8, 4]]) sobre(X + a, Y + b, lin(pele[2], 0.7, [255, 80, 80], 0.3));                               // bochecha
  part(elip(X + 6.2, Y + 3, 1.9, 1.6), pele, { d: 0.18, linha: false }); p(X + 6, Y + 5, pele[1]); p(X + 7, Y + 5, pele[0]);              // nariz
  const boca = () => {
    if (k === 'laugh' && f % 2) { fila(X + 2, X + 7, Y + 5, DENTE); fila(X + 3, X + 6, Y + 6, '#5a1020'); fila(X + 4, X + 6, Y + 7, '#ff6a78'); }
    else if (k === 'laugh') { fila(X + 2, X + 7, Y + 5, DENTE); for (const j of [6, 7]) fila(X + 2, X + 7, Y + j, '#5a1020'); fila(X + 3, X + 6, Y + 8, '#ff6a78'); }
    else if (k === 'sad') { fila(X + 4, X + 6, Y + 6, '#5a1020'); p(X + 3, Y + 7, '#5a1020'); p(X + 7, Y + 7, '#5a1020'); }
    else if (k === 'respeito') fila(X + 3, X + 7, Y + 6, '#5a1020');
    else if (k === 'treme') for (let a = 2; a <= 8; a++) { p(X + a, Y + 6 + (a + f) % 2, '#5a1020'); p(X + a, Y + 7 - (a + f) % 2, DENTE); }                       // batendo os dentes
    else if (k === 'dor' || (k === 'caido' && !f)) {                                  // dentes cerrados
      for (const j of [5, 6, 7, 8]) fila(X + 2, X + 8, Y + j, j === 5 || j === 8 ? '#5a1020' : DENTE); for (const a of [2, 8]) { p(X + a, Y + 6, '#5a1020'); p(X + a, Y + 7, '#5a1020'); } for (const a of [4, 6]) p(X + a, Y + 7, '#c9b0b8');
    } else if (k === 'voo') { fila(X + 3, X + 7, Y + 5, '#5a1020'); fila(X + 2, X + 7, Y + 6, '#5a1020'); fila(X + 2, X + 7, Y + 7, '#5a1020'); fila(X + 3, X + 7, Y + 8, '#ff6a78'); fila(X + 4, X + 6, Y + 9, '#5a1020'); fila(X + 4, X + 6, Y + 5, DENTE); }
    else if (k === 'caido') { fila(X + 3, X + 8, Y + 6, '#5a1020'); fila(X + 6, X + 8, Y + 7, '#ff6a78'); fila(X + 6, X + 9, Y + 8, '#ff6a78'); fila(X + 7, X + 8, Y + 9, '#d8405a'); }   // língua de fora
    else if (k === 'jump' || k === 'fall' || k === 'dash' || k === 'up' && f && f < 3 || k === 'chama' && f === 1 || k === 'dance' && f % 3 === 1 || k === 'marra' && f === 2) { fila(X + 3, X + 7, Y + 6, DENTE); fila(X + 3, X + 7, Y + 7, '#5a1020'); fila(X + 4, X + 6, Y + 8, '#c83a4c'); }
    else { p(X + 2, Y + 5, pele[0]); p(X + 8, Y + 5, pele[0]); fila(X + 3, X + 7, Y + 6, DENTE); fila(X + 4, X + 6, Y + 7, '#7a1c2c'); p(X + 3, Y + 7, pele[0]); p(X + 7, Y + 7, pele[0]); }
  };
  boca();

  slot('olhos');
  const ey = Y + (pose.look | 0);
  if (k === 'laugh') for (const a of [2, 7]) { p(X + a, ey + 1, PRETO); p(X + a + 1, ey, PRETO); if (a === 2) { p(X + 3, ey, PRETO); p(X + 4, ey + 1, PRETO); } }
  else if (k === 'sad') { fila(X + 2, X + 4, ey + 1, PRETO); fila(X + 7, X + 8, ey + 1, PRETO); const g = f % 2 ? 2 : 0; p(X + 2, ey + 3 + g, '#8ae0ff'); p(X + 2, ey + 4 + g, '#4fb4ff'); if (f > 1) { p(X + 8, ey + 4 - g, '#8ae0ff'); p(X + 8, ey + 5 - g, '#4fb4ff'); } }
  else if (k === 'piscar' || k === 'respeito' || k === 'calma') { fila(X + 2, X + 4, ey + 1, PRETO); fila(X + 7, X + 8, ey + 1, PRETO); }
  else if (k === 'dor' || (k === 'caido' && !f)) for (const [a, b] of [[1, -1], [2, 0], [3, 0], [4, 1], [3, 2], [2, 2], [1, 3], [9, -1], [8, 0], [7, 1], [8, 2], [9, 3]]) p(X + a, ey + b, PRETO);   // > <
  else if (k === 'caido') for (const a of [1, 6]) for (let j = 0; j < 3; j++) { p(X + a + j, ey + j, PRETO); p(X + a + 2 - j, ey + j, PRETO); }   // X X
  else if (k === 'voo' || k === 'treme') for (const [a, l] of [[1, 4], [7, 3]]) {                      // olhos arregalados
    fila(X + a, X + a + l - 1, ey - 2, PRETO); for (let j = -1; j < 4; j++) fila(X + a, X + a + l - 1, ey + j, '#fffdf6'); p(X + a + (l >> 1), ey + 1, PRETO); p(X + a + (l >> 1), ey + 2, PRETO); }
  else for (const [a, l] of [[2, 3], [7, 2]]) {
    fila(X + a, X + a + l - 1, ey - 1, PRETO); for (let j = 0; j < 3; j++) { fila(X + a, X + a + l - 1, ey + j, '#fffdf6'); p(X + a + l - 1, ey + j, PRETO); }
    if (l > 2) { p(X + a + 1, ey + 1, PRETO); p(X + a + 1, ey + 2, PRETO); p(X + a + 1, ey, '#7ad0ff'); }
  }
  for (const [a, b] of k === 'sad' ? [[1, -2], [2, -3], [3, -3], [4, -4], [7, -4], [8, -3]] : k === 'dor' ? [[1, -4], [2, -4], [3, -3], [4, -2], [7, -2], [8, -3], [9, -4]]
    : k === 'voo' || k === 'treme' ? [[1, -5], [2, -5], [3, -5], [4, -4], [7, -5], [8, -4]] : k === 'dash' || k === 'marra' ? [[1, -4], [2, -3], [3, -3], [4, -2], [7, -2], [8, -3]] : [[1, -3], [2, -4], [3, -4], [4, -3], [7, -4], [8, -3]]) p(X + a, ey + b, cab[0]);

  // ================= barba
  slot('barba');
  const baixo = (y0, x0 = -6) => corta(uniao(elip(cx + 2, cy + 4.4, 7.4, 5.4, 2.2)), (x, y) => y > cy + y0 + Math.max(0, 1.6 - Math.abs(x - cx - 0.5) * 0.4) * 0 && x > cx + x0 && !(y < cy + 5 && x > cx - 1.5 && x < cx + 9));
  switch (beard) {
    case 1: part(uniao(caps(cx + 3, cy + 5.4, 1.2, cx + 7.4, cy + 5.4, 1.1)), cab, { d: 0.1 }); break;                                  // bigode
    case 2: part(caps(cx + 3.4, cy + 5.2, 0.8, cx + 7, cy + 5.2, 0.8), cab); part(elip(cx + 5, cy + 9, 2.6, 1.7), cab, { d: 0.1 }); break; // cavanhaque
    case 3: for (let y = Y + 3; y <= Y + 9; y++) for (let x = X - 5; x <= X + 9; x++)                                                    // por fazer
      if ((x + y) % 2 === 0 && rosto(x, y) && !(y < Y + 5 && x > X - 2) && !(y >= Y + 5 && y <= Y + 7 && x >= X + 2 && x <= X + 8)) p(x, y, pele[1]);
      break;
    case 4: case 5:                                                                                                                    // cheia e lenhador
      part(baixo(1.5), cab, { textura: fios(cx, 0.25), th: TC }); part(caps(cx + 2.4, cy + 5, 1.3, cx + 7.6, cy + 5, 1.2), cab, { d: 0.15 });
      if (k === 'laugh' || k === 'voo' || k === 'dor') { fila(X + 3, X + 7, Y + 7, DENTE); fila(X + 3, X + 6, Y + 8, '#5a1020'); } else fila(X + 4, X + 7, Y + 7, k === 'sad' ? '#5a1020' : DENTE);
      break;
    case 6:                                                                                                                            // bigodão de pontas viradas
      part(uniao(caps(cx + 5, cy + 5.2, 1.7, cx + 0.6, cy + 6.4, 1.4), caps(cx + 0.6, cy + 6.4, 1.4, cx - 1.6, cy + 4.4, 0.7), caps(cx + 6, cy + 5.2, 1.6, cx + 9, cy + 6, 1.2), caps(cx + 9, cy + 6, 1.1, cx + 10.6, cy + 4, 0.6)), cab, { d: 0.12 });
      break;
    case 7: part(corta(caps(cx - 3.6, cy - 2, 2, cx - 1.6, cy + 6, 2.6), (x, y) => !!cabeca(x, y)), cab, { textura: fios(cx, 0.25), th: TC }); break;   // costeletas
  }

  // ================= cabelo da frente: a forma toda menos o rosto (linha do cabelo e lateral)
  slot('cabelo');
  const testa = (alt, lado = -2.6) => (x, y) => !(y > cy + alt + Math.max(0, (cx + lado + 3 - x)) * 0.9 && x > cx + lado) && !(y > cy + 5 && x > cx - 6);
  const calota = (e = 0.9) => elip(cx - 0.6, cy - 1.2, 9 + e, 8.7 + e, 2.1);
  const liso = { textura: fios(cx - 2, 0.22), th: TC };
  switch (hair) {
    case 1:                                                                                                                              // curto, arrepiado na frente
      part(corta(uniao(calota(0.6), caps(cx + 3, cy - 8, 2.6, cx + 9, cy - 6.6, 1.2)), testa(-4.4)), cab, liso); break;
    case 2:                                                                                                                              // moicano em pontas
      part(corta(calota(-0.2), testa(-4.6)), [pele[0], pele[1], pele[1], pele[2], pele[2]], { th: [-0.3, 0.3, 0.6, 0.95] });
      part(uniao(...[[-9, -4, 2.2], [-7, -8, 2.6], [-3, -11, 2.8], [2, -12.4, 2.8], [6.4, -11, 2.3]].map(([a, b, r]) => caps(cx + a * 0.62, cy + b * 0.62 - 1, r + 0.5, cx + a - 0.6, cy + b - 1.2 + Math.abs(at) * 0.3, 0.9))), cab, { th: TC, d: 0.06 }); break;
    case 3:
      part(corta(afro, testa(-3)), cab, { textura: crespo, th: TC });
      part(uniao(elip(cx - 1, cy - 5 + at * 0.3, 5, 3.2), elip(cx + 4, cy - 5.8 + at * 0.3, 4.6, 2.9), elip(cx + 8, cy - 5 + at * 0.3, 2.5, 2.3)), cab, { textura: crespo, th: TC }); break;
    case 4:                                                                                                                              // longo: mecha caindo do lado do rosto
      part(corta(calota(1.1), testa(-4)), cab, liso);
      part(uniao(caps(cx + 2, cy - 7.4, 2.8, cx - 3.6, cy - 2, 2.8), caps(cx - 3.6, cy - 2, 2.8, cx - 4.4, cy + 10 + at, 2)), cab, liso);
      part(caps(cx + 3, cy - 7.6, 2.4, cx + 8.6, cy - 4.4, 1.6), cab, liso); break;
    case 5:                                                                                                                              // rabo de cavalo: puxado para trás
      part(corta(calota(0.5), testa(-4.6)), cab, { textura: (x, y) => Math.sin((y - cy) * 1.8 - (x - cx) * 0.5) > 0.6 ? -0.24 : 0, th: TC });
      part(caps(cx + 5, cy - 7, 1.7, cx + 8.8, cy - 2.4, 0.8), cab); break;
    case 6:                                                                                                                              // topete alto
      part(corta(calota(0.5), testa(-4.4)), tras(cab), { d: 0.2, th: TC });
      part(uniao(caps(cx - 4, cy - 8.4, 3, cx + 5, cy - 10.2, 4.2), caps(cx + 5, cy - 10.2, 4.2, cx + 9.4, cy - 8.4, 2.6)), cab, { th: TC, dobras: [[cx - 4, cy - 8, cx + 8, cy - 7.4, 0.35], [cx - 1, cy - 11, cx + 7, cy - 10.4, 0.2]] }); break;
    case 7:                                                                                                                              // franja reta
      part(corta(calota(1), testa(-3)), cab, liso);
      part(corta(elip(cx + 1.4, cy - 4.4, 9, 5), (x, y) => y > cy - 7 && y < cy - 1.6 - (Math.round(x - cx + 30) % 3 === 0 ? 1 : 0)), cab, { textura: fios(cx, 0.3), th: TC }); break;
    case 8:                                                                                                                              // cacheado
      part(corta(cachos, testa(-3)), cab, { th: TC }); part(corta(calota(0), testa(-3)), cab, { textura: crespo, th: TC, linha: false });
      for (const [a, b, r] of [[-6, -3, 3], [-1.6, -7, 3.2], [3, -7.6, 3.1], [7, -5.6, 2.6], [-7, 1.4, 2.7], [1, -4.6, 2.3], [4.8, -4.6, 2]]) part(elip(cx + a, cy + b + at * 0.3, r, r), cab, { th: TC }); break;
  }
  slot('orelha');
  part(elip(cx - 4.6, cy + 2, 1.9, 2.4), pele, { d: 0.2 }); p(cx - 4, cy + 2, pele[1]); p(cx - 4, cy + 3, pele[0]); p(cx - 5, cy + 4, pele[1]);

  // ================= chapéu
  slot('chapeu');
  const copa = (y1, e = 1.6, a = 0) => corta(elip(cx - 0.6, cy - 2 - a, 9 + e, 8.4 + e, 2.2), (x, y) => y < cy + y1);
  switch (hat) {
    case 1:                                                                        // boné com frente clara e aba curva
      part(copa(-3.4), roupa, { dobras: [[cx + 1, cy - 11, cx + 2.6, cy - 4, 0.28]] });
      part(corta(copa(-4), (x) => x > cx + 2.6), clareia(roupa, 0.78), { linha: false }); p(cx + 5, cy - 7, roupa[1]); p(cx + 6, cy - 7, roupa[1]); p(cx + 5, cy - 6, roupa[1]); p(cx + 6, cy - 8, roupa[1]);
      part(uniao(caps(cx + 4, cy - 4.2, 1.7, cx + 13, cy - 3, 1.3)), roupa, { d: 0.05 }); part(elip(cx - 0.4, cy - 11.6, 1.7, 1), roupa, { d: 0.2 }); break;
    case 2:                                                                        // gorro de lã com pompom
      part(copa(-2.8, 1.8), roupa, { textura: (x, y) => ((x + (y >> 1)) % 3 === 0 ? -0.32 : 0) });
      part(caps(cx - 9.4, cy - 3, 2.3, cx + 8.4, cy - 3.6, 2.3), clareia(roupa, 0.7), { textura: x => x % 2 ? -0.34 : 0 });
      part(elip(cx - 1, cy - 12.6 + at * 0.3, 3, 2.7), branco, { textura: crespo }); break;
    case 3: {                                                                      // bandana amarrada atrás
      const v = roupa, sopra = Q.lean + (k === 'fall' ? 4 : 0);
      part(uniao(caps(cx - 9, cy - 3.6, 1.6, cx - 14 - sopra * 0.4, cy - 1 + at - sopra * 0.8, 1.2), caps(cx - 9, cy - 3, 1.5, cx - 12.6 - sopra * 0.5, cy + 3 + at - sopra * 0.6, 1.1)), tras(v), { d: 0.2 });
      part(corta(elip(cx - 0.4, cy - 1.4, 10, 9.4, 2.1), (x, y) => y < cy - 3 + (x - cx) * -0.05), v, { dobras: [[cx - 8, cy - 6, cx - 1, cy - 8, 0.3], [cx - 8, cy - 5, cx + 4, cy - 5.6, 0.25]] });
      for (const [a, b] of [[-3, -8], [2, -9], [6, -7], [-6, -6], [0, -6], [4, -5]]) { sobre(cx + a, cy + b, DENTE); }
      part(elip(cx - 9.4, cy - 3.4, 2, 2), v, { d: 0.1 }); break;
    }
    case 4:                                                                        // coroa com pedras
      part(corta(elip(cx - 0.4, cy - 9.4, 9, 6.4, 5), (x, y) => { const u = ((x - cx + 9.4) % 6 + 6) % 6; return y < cy - 5 && y > cy - 14.4 + Math.abs(u - 3) * 2; }), ouro, { th: [-0.2, 0.15, 0.5, 0.8] });
      part(caps(cx - 8.4, cy - 5.6, 1.3, cx + 7.6, cy - 5.6, 1.3), ouro, { d: 0.05 });
      for (const [a, c, l] of [[-6, '#3aa0ff', '#c8f0ff'], [0, '#ff3a4e', '#ffc8c8'], [6, '#35d07a', '#d0ffd8']]) { for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) p(cx + a + u - 0.5, cy - 9 + v, c); p(cx + a - 0.5, cy - 9, l); }
      break;
    case 5: {                                                                      // capacete com rede e jugular
      const v = ramp('#7a8c48', { l: 0.26 });
      part(copa(-1.2, 2.2), v, { textura: (x, y) => ((x + y) % 4 === 0 || (x - y + 80) % 4 === 0 ? -0.24 : 0) });
      part(caps(cx - 10.6, cy - 1.6, 1.4, cx + 10.6, cy - 2.6, 1.4), v, { d: 0.06 }); part(caps(cx - 5, cy, 0.9, cx - 1, cy + 7.6, 0.9), couro);
      p(cx + 5, cy - 7, DENTE); p(cx + 6, cy - 7, DENTE); p(cx + 5, cy - 6, DENTE); p(cx + 6, cy - 6, DENTE); break;
    }
    case 6: {                                                                      // cartola com fita
      const v = ramp('#3e3a58', { l: 0.26, h: 0.5 }), y0 = Math.max(3.5, cy - 13);
      part((x, y) => { const u = (x - cx + 0.4) / (6.6 + (cy - 6 - y) * 0.09); return y < y0 - 2.8 || y > cy - 5 || Math.abs(u) > 1 ? null : [u, y < y0 - 1.6 ? -0.7 : 0, Math.sqrt(1 - u * u)]; }, v);
      part(corta(elip(cx - 0.4, cy - 7.4, 7, 2.2, 6), () => true), roupa); part(caps(cx - 10, cy - 4.8, 1.4, cx + 9.4, cy - 4.8, 1.4), v, { d: 0.08 }); break;
    }
    case 7: {                                                                      // caubói de aba larga virada
      const v = ramp('#c07a34');
      part(uniao(elip(cx - 3.6, cy - 9, 4.8, 5.4), elip(cx + 2.8, cy - 9.2, 4.8, 5.6), elip(cx - 0.4, cy - 7, 7.6, 4)), v, { dobras: [[cx - 0.6, cy - 13, cx + 0.4, cy - 9, 0.4]] });
      part(corta(elip(cx - 0.4, cy - 6.6, 8, 1.8, 5), () => true), ramp('#7a2f2a')); p(cx + 4, cy - 7, LATAO); p(cx + 5, cy - 7, '#ffe89a');
      part(uniao(caps(cx - 13.4, cy - 7, 1, cx - 8, cy - 4.4, 1.6), caps(cx - 8, cy - 4.4, 1.6, cx + 8, cy - 4.2, 1.7), caps(cx + 8, cy - 4.2, 1.6, cx + 13.6, cy - 6.4, 1)), v, { d: 0.06 }); break;
    }
  }

  // ================= acessório
  slot('acessorio');
  switch (acc) {
    case 1: {                                                                      // óculos escuros com reflexo
      const v = [RGB('#120a1c'), RGB('#1c1430'), RGB('#2a2348'), RGB('#4a4a86'), RGB('#8a9ae0')];
      fila(X - 5, X + 2, ey - 1, '#1c1430'); part(elip(X + 2.6, ey + 0.6, 3.1, 2.5, 3), v); part(elip(X + 8, ey + 0.6, 2.1, 2.4, 3), v); p(X + 5, ey - 1, '#1c1430'); p(X + 6, ey - 1, '#1c1430');
      p(X + 1, ey, '#d8f0ff'); p(X + 2, ey, '#a8d0ff'); p(X + 1, ey + 1, '#a8d0ff'); p(X + 7, ey, '#d8f0ff'); break;
    }
    case 2: {                                                                      // tapa-olho
      fila(X - 6, X + 1, ey - 1, PRETO); fila(X + 5, X + 8, ey - 1, PRETO);
      part(elip(X + 3, ey + 0.6, 2.8, 2.6, 2.6), ramp('#4a3a5e', { l: 0.2, h: 0.4 })); break;
    }
    case 3:                                                                        // óculos redondos: aro dourado, lente clara
      fila(X - 5, X, ey, ouro[1]);
      for (const [c, r] of [[X + 3, 2.9], [X + 8, 2.2]]) for (let a = 0; a < 6.3; a += 0.2) p(c + Math.cos(a) * r, ey + 0.7 + Math.sin(a) * 2.7, a > 3.2 ? ouro[3] : ouro[2]);
      p(X + 5, ey, ouro[2]); p(X + 6, ey, ouro[2]); p(X + 2, ey, '#ffffff'); break;
    case 4: for (const [a, b] of [[2, -2], [1, -1], [1, 0], [1, 1], [0, 2], [0, 3], [-1, 4], [-1, 5]]) { p(X + a, ey + b, '#b83248'); p(X + a - 1, ey + b, '#ffb0a0'); }   // cicatriz
      break;
    case 5: {                                                                      // fone de ouvido grande
      const v = ramp('#ffd42e');
      for (let a = 3.25; a < 5.3; a += 0.05) { const u = cx - 1 + Math.cos(a) * 9.6, w = cy + 0.6 + Math.sin(a) * 12.4; p(u, w, a < 4.4 ? v[3] : v[2]); p(u, w + 1, v[1]); }
      part(elip(cx - 5, cy + 1.6, 3.6, 4.2, 2.3), v); part(elip(cx - 4.8, cy + 1.8, 1.9, 2.4), roupa); break;
    }
    case 6:                                                                        // máscara (lenço) na cor da roupa
      part(corta(uniao(elip(cx + 2, cy + 4.6, 7.8, 5.4, 2.2)), (x, y) => y > cy + 2.8 - Math.max(0, x - cx - 4) * 0.2), roupa, { dobras: [[cx - 3, cy + 5, cx + 5, cy + 6, 0.3], [cx - 1, cy + 8, cx + 6, cy + 8, 0.25]] });
      part(caps(cx - 5, cy + 3.4, 0.9, cx - 8.4, cy + 2, 0.9), tras(roupa)); break;
    case 7: p(cx - 5, cy + 5, '#ffe89a'); p(cx - 6, cy + 6, LATAO); p(cx - 4, cy + 6, '#d8901a'); p(cx - 5, cy + 7, LATAO); break;           // argola
  }
  return { slots, ombro };
}

// camadas que riscam uma linha escura no que está embaixo delas (skins.js); olhos, barba e detalhes do rosto não
const CONTATO = ['cabeloTras', 'capuz', 'pernaTras', 'peTras', 'manga', 'mao', 'pernaFrente', 'peFrente', 'quadril', 'tronco', 'alca', 'barbaPeito', 'cabeca', 'cabelo', 'chapeu'];
module.exports = { buildSlots, SKIN_TONES, HAIR_COLORS, PANTS: CALCAS, CONTATO };
