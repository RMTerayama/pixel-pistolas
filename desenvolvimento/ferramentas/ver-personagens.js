// Folha de conferência: desenha personagens prontos (com luz, contorno e troca de cores) em todas as poses.
// Uso (em desenvolvimento/):  node ferramentas/ver-personagens.js [saida.png] [--folha cabelo/4] [--escala 4] [--linhas 6]
// Com --folha, todas as linhas usam aquela peça (com pele, cabelo e roupa variados) para conferir a arte nova.
'use strict';
const HD = require('../public/hd2d');
const A = require('./arte-comum');

const args = process.argv.slice(2);
const opt = (nome, padrao) => { const i = args.indexOf(nome); if (i < 0) return padrao; const v = args[i + 1]; args.splice(i, 2); return v; };
const escala = Math.max(1, Math.min(12, parseInt(opt('--escala', '4'), 10) || 4));
const linhas = Math.max(1, Math.min(20, parseInt(opt('--linhas', '6'), 10) || 6));
const folha = opt('--folha', null);
const saida = args.find(a => !a.startsWith('--')) || 'personagens.png';
const { GW, GH, QUADROS, N, COLORS } = A.SK;
const f = folha ? A.folhaDe(folha) : null;

let seed = 7;
const rnd = n => (seed = (seed * 16807) % 2147483647) % n;
const cw = GW + 4, ch = GH + 6, W = cw * QUADROS.length, H = ch * linhas;
const img = new Uint8Array(W * H * 4);
for (let i = 0; i < W * H; i++) img.set(i % W < W && Math.floor(i / W) % ch < ch - 3 ? [44, 48, 64, 255] : [30, 32, 44, 255], i * 4);
for (let l = 0; l < linhas; l++) {
  const sk = N.map(n => rnd(n));
  if (f && f.op !== null) sk[A.SK.FOLHAS[f.cat].eixo] = f.op;
  const cor = COLORS[rnd(COLORS.length)], time = l === linhas - 1 ? '#3498db' : '';
  QUADROS.forEach(([k, q], col) => {
    const g = A.SK.buildPlayer(sk, cor, { k, f: q, look: 0 }, time);
    if (!g) throw Error('arte dos personagens não carregou');
    const fin = HD.finish(g);
    for (let y = 0; y < fin.h; y++) for (let x = 0; x < fin.w; x++) {
      const s = (y * fin.w + x) * 4, a = fin.data[s + 3] / 255;
      if (!a) continue;
      const d = ((l * ch + 2 + y) * W + col * cw + 1 + x) * 4;
      for (let c = 0; c < 3; c++) img[d + c] = Math.round(img[d + c] * (1 - a) + fin.data[s + c] * a);
    }
  });
}
// amplia sem suavizar
const out = new Uint8Array(W * escala * H * escala * 4);
for (let y = 0; y < H * escala; y++) for (let x = 0; x < W * escala; x++) {
  const s = (Math.floor(y / escala) * W + Math.floor(x / escala)) * 4;
  out.set(img.subarray(s, s + 4), (y * W * escala + x) * 4);
}
A.gravarPNG(saida, { width: W * escala, height: H * escala, data: out });
console.log(`${saida}: ${linhas} personagens x ${QUADROS.length} poses (${QUADROS.map(([k, q]) => k + q).join(' ')}); a última linha está com faixa de time`);
