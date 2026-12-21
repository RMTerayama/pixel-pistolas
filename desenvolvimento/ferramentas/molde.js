// Molde para desenhar (ou pedir a uma IA) uma folha de personagem.
// Uso (em desenvolvimento/):  node ferramentas/molde.js <folha> [saida.png] [--escala 8] [--sem-corpo]
//   <folha>: "corpo", "cabelo/4", "roupa 5", "chapeu/7-caubói.png"...
// Gera a folha ampliada sobre fundo verde (#00FF00), com as divisões dos quadros e, em verde-escuro, o
// boneco de referência (para a peça ficar no lugar certo). Tudo que for verde some ao importar.
// Depois de desenhar por cima: node ferramentas/importar-arte.js <imagem> <folha>
'use strict';
const path = require('path');
const HD = require('../public/hd2d');
const A = require('./arte-comum');

const args = process.argv.slice(2);
const opt = (nome, padrao) => { const i = args.indexOf(nome); if (i < 0) return padrao; const v = args[i + 1]; args.splice(i, 2); return v; };
const escala = Math.max(1, Math.min(32, parseInt(opt('--escala', '8'), 10) || 8));
const semCorpo = args.includes('--sem-corpo');
const [nome, saidaArg] = args.filter(a => !a.startsWith('--'));
if (!nome) { console.log('uso: node ferramentas/molde.js <folha> [saida.png] [--escala 8] [--sem-corpo]'); process.exit(1); }

const f = A.folhaDe(nome);
const { GW, GH, QUADROS } = A.SK;
const img = A.lerPNG(path.join(A.PASTA, f.arquivo));
const W = img.width * escala, H = img.height * escala, out = new Uint8Array(W * H * 4);
const pinta = (x, y, c) => { const i = (y * W + x) * 4; out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = 255; };
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) pinta(x, y, A.FUNDO);

// boneco de referência (opções padrão + esta peça), em tons de verde: mostra onde fica o corpo em cada pose
if (!semCorpo) {
  const sk = new Array(A.SK.N.length).fill(0);
  if (f.op !== null) sk[A.SK.FOLHAS[f.cat].eixo] = f.op;
  QUADROS.forEach(([k, q], col) => {
    const g = A.SK.buildPlayer(sk, '#888888', { k, f: q, look: 0 }, '');
    if (!g) return;
    const fin = HD.finish(g);
    for (let row = 0; row < f.camadas.length; row++)
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        const s = ((y + 1) * fin.w + x + 1) * 4;
        if (fin.data[s + 3] < 128) continue;
        const lum = (fin.data[s] + fin.data[s + 1] + fin.data[s + 2]) / 3;
        const c = [0, Math.round(150 + lum * 0.25), 0];
        for (let yy = 0; yy < escala; yy++) for (let xx = 0; xx < escala; xx++) pinta((col * GW + x) * escala + xx, (row * GH + y) * escala + yy, c);
      }
  });
}
// a própria peça, em cor real
for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
  const s = (y * img.width + x) * 4;
  if (img.data[s + 3] < 128) continue;
  const c = [img.data[s], img.data[s + 1], img.data[s + 2]];
  for (let yy = 0; yy < escala; yy++) for (let xx = 0; xx < escala; xx++) pinta(x * escala + xx, y * escala + yy, c);
}
// divisões dos quadros e das camadas (verde mais escuro, também some ao importar)
for (let col = 1; col < QUADROS.length; col++) for (let y = 0; y < H; y++) pinta(col * GW * escala, y, [0, 120, 0]);
for (let row = 1; row < f.camadas.length; row++) for (let x = 0; x < W; x++) pinta(x, row * GH * escala, [0, 120, 0]);

const saida = saidaArg || `molde-${f.arquivo.replace(/[\/]/g, '-')}`;
A.gravarPNG(saida, { width: W, height: H, data: out });
console.log(`molde: ${saida} (${W}x${H}, escala ${escala})`);
console.log(`camadas (de cima para baixo): ${f.camadas.join(', ')}`);
console.log(`quadros (da esquerda para a direita): ${QUADROS.map(([k, q]) => k + q).join(', ')}`);
