// Importa uma folha desenhada (por pessoa ou por IA) para o jogo.
// Uso (em desenvolvimento/):
//   node ferramentas/importar-arte.js <imagem.png> <folha> [--luz] [--camada nome] [--quadro idle0] [--teste]
//
// A imagem é o molde (ferramentas/molde.js) redesenhado: o mesmo layout em qualquer ampliação (8x, 10x, 13,7x...).
// - Cada pixel do jogo vira a cor que mais aparece no miolo do bloco correspondente da imagem.
// - Verde de chroma (o fundo e o boneco de referência do molde) e transparência viram vazio.
// - Cores perto dos marcadores (magenta = roupa, ciano = pele, amarelo = cabelo) viram o marcador:
//   no jogo elas assumem a cor escolhida pelo jogador.
// - Sem --luz a arte é tratada como já sombreada (o jogo só põe o contorno). Com --luz o jogo aplica
//   a luz automática por parte (para arte "chapada", de poucas cores).
// --camada / --quadro: troca só uma linha ou só uma coluna da folha (o resto fica como estava).
// --juntar N: junta tons a menos de N de distância (padrão 14; 0 = mantém todos).
// --teste: mostra o que faria sem gravar nada.
'use strict';
const path = require('path');
const fs = require('fs');
const A = require('./arte-comum');
const HD = require('../public/hd2d');

const args = process.argv.slice(2);
const opt = nome => { const i = args.indexOf(nome); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
const camada = opt('--camada'), quadro = opt('--quadro');
const PERTO = Math.max(0, parseInt(opt('--juntar') ?? '14', 10));      // distância para juntar tons (0 = não junta)

const luz = args.includes('--luz'), teste = args.includes('--teste');
const [entrada, nome] = args.filter(a => !a.startsWith('--'));
if (!entrada || !nome) { console.log('uso: node ferramentas/importar-arte.js <imagem.png> <folha> [--luz] [--camada nome] [--quadro idle0] [--teste]'); process.exit(1); }

const f = A.folhaDe(nome);
const { GW, GH, QUADROS } = A.SK;
const SW = GW * QUADROS.length, SH = GH * f.camadas.length;
const img = A.lerPNG(entrada);
const sx = img.width / SW, sy = img.height / SH;
if (Math.abs(sx / sy - 1) > 0.04) throw Error(`a imagem (${img.width}x${img.height}) não tem a proporção da folha (${SW}x${SH}): use o molde inteiro, sem cortar`);
if (sx < 1) throw Error('a imagem é menor que a folha');
const linhas = camada ? [f.camadas.indexOf(camada)] : f.camadas.map((_, i) => i);
if (linhas[0] < 0) throw Error(`camada "${camada}" não existe em ${f.cat} (tem: ${f.camadas.join(', ')})`);
const qidx = quadro ? QUADROS.findIndex(([k, q]) => k + q === quadro) : -1;
if (quadro && qidx < 0) throw Error(`quadro "${quadro}" não existe (tem: ${QUADROS.map(([k, q]) => k + q).join(', ')})`);

const manifesto = A.lerManifesto();
const marcadores = manifesto.marcadores.filter(m => m.canal !== 'fixo').map(m => ({ ...m, rgb: HD.hex2rgb(m.cor) }));
const fundo = (r, g, b) => g > 90 && g > r * 1.6 + 20 && g > b * 1.6 + 20;         // verde de chroma (qualquer tom)
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// cor com cara de marcador: saturada no padrão magenta (R e B altos), ciano (G e B) ou amarelo (R e G)
function marcador(c) {
  const [r, g, b] = c, alto = v => v > 150, baixo = v => v < 90;
  const familia = alto(r) && baixo(g) && alto(b) ? 'roupa' : baixo(r) && alto(g) && alto(b) ? 'pele' : alto(r) && alto(g) && baixo(b) ? 'cabelo' : null;
  if (!familia) return null;
  let melhor = null;
  for (const m of marcadores) if (m.canal === familia && (!melhor || dist(c, m.rgb) < dist(c, melhor.rgb))) melhor = m;
  return melhor && dist(c, melhor.rgb) <= 80 ? melhor : null;          // dourado, laranja etc. continuam como estão
}

const atual = fs.existsSync(path.join(A.PASTA, f.arquivo)) ? A.lerPNG(path.join(A.PASTA, f.arquivo)) : null;
const out = new Uint8Array(SW * SH * 4);
if (atual && atual.width === SW && atual.height === SH) out.set(atual.data);
let cheios = 0, viraramMarcador = 0;
const pixels = [];
const contagem = new Map();
for (const row of linhas) for (let col = 0; col < QUADROS.length; col++) {
  if (qidx >= 0 && col !== qidx) continue;
  for (let y = row * GH; y < (row + 1) * GH; y++) for (let x = col * GW; x < (col + 1) * GW; x++) {
    // miolo do bloco (60%): evita a borda, onde a IA borra e onde ficam as divisões do molde
    const x0 = Math.floor((x + 0.2) * sx), x1 = Math.max(x0 + 1, Math.ceil((x + 0.8) * sx));
    const y0 = Math.floor((y + 0.2) * sy), y1 = Math.max(y0 + 1, Math.ceil((y + 0.8) * sy));
    const votos = new Map();
    let vazio = 0, total = 0;
    for (let yy = y0; yy < y1 && yy < img.height; yy++) for (let xx = x0; xx < x1 && xx < img.width; xx++) {
      const s = (yy * img.width + xx) * 4, r = img.data[s], g = img.data[s + 1], b = img.data[s + 2];
      total++;
      if (img.data[s + 3] < 128 || fundo(r, g, b)) { vazio++; continue; }
      const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);          // agrupa tons quase iguais
      const v = votos.get(k) || { n: 0, r: 0, g: 0, b: 0 };
      v.n++; v.r += r; v.g += g; v.b += b; votos.set(k, v);
    }
    const o = (y * SW + x) * 4;
    if (!total || vazio * 2 >= total) { out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0; continue; }
    let top = null;
    for (const v of votos.values()) if (!top || v.n > top.n) top = v;
    const c = [Math.round(top.r / top.n), Math.round(top.g / top.n), Math.round(top.b / top.n)];
    pixels.push({ o, c });
  }
}
// paleta: tons quase iguais (ruído, compressão, degradê leve da IA) viram o tom mais frequente do grupo
const freq = new Map();
for (const p of pixels) { const k = A.hex(p.c); const v = freq.get(k) || { c: p.c, n: 0 }; v.n++; freq.set(k, v); }
const reps = [], mapa = new Map();
for (const v of [...freq.values()].sort((a, b) => b.n - a.n)) {
  const perto = reps.find(r => dist(r, v.c) <= PERTO);
  if (perto) mapa.set(A.hex(v.c), perto); else { reps.push(v.c); mapa.set(A.hex(v.c), v.c); }
}
for (const p of pixels) {
  let c = mapa.get(A.hex(p.c));
  const m = marcador(c);
  if (m) { c = m.rgb; viraramMarcador++; }
  else if (manifesto.marcadores.some(mm => A.hex(c) === mm.cor)) c = [c[0], c[1], c[2] ^ 1];   // nunca vira marcador por acaso
  out.set([c[0], c[1], c[2], 255], p.o);
  cheios++;
  contagem.set(A.hex(c), (contagem.get(A.hex(c)) || 0) + 1);
}
console.log(`${f.arquivo}: escala ${sx.toFixed(2)}, ${cheios} pixels desenhados, ${contagem.size} cores, ${viraramMarcador} em cor de marcador (pele/cabelo/roupa)`);
if (contagem.size > 48) console.log('aviso: muitas cores. Arte em pixel costuma ter poucas; confira se a IA não suavizou as bordas.');
if (teste) { console.log('--teste: nada gravado'); process.exit(0); }

A.gravarPNG(path.join(A.PASTA, f.arquivo), { width: SW, height: SH, data: out });
manifesto.opcoes = manifesto.opcoes || {};
const info = { ...(manifesto.opcoes[f.arquivo] || {}) };
if (luz) delete info.luz; else info.luz = false;
if (Object.keys(info).length) manifesto.opcoes[f.arquivo] = info; else delete manifesto.opcoes[f.arquivo];
A.gravarManifesto(manifesto);
console.log(`gravado: public/arte/personagens/${f.arquivo}${luz ? ' (com luz automática)' : ' (arte já sombreada: sem luz automática)'}`);
console.log('veja o resultado: node ferramentas/ver-personagens.js');
