// Gera as folhas PNG dos personagens a partir do desenho por código (padrão: personagem-v3.js, o estilo atual;
// --gerador personagem-v2 ou personagem-procedural refaz os desenhos antigos).
// Uso (em desenvolvimento/):  node ferramentas/exportar-personagens.js [--forcar] [--gerador personagem-v2] [--saida pasta]
// Sem --forcar, não sobrescreve folhas que já existem (para não apagar arte nova por engano).
// --gerador: outro desenho por código com a mesma interface (buildSlots); --saida: grava noutra pasta (para comparar).
//
// Cada opção (cabelo "Longo", roupa "Terno"...) vira um PNG com 55 quadros lado a lado (as poses) e uma linha
// por camada da categoria. Cores que dependem da escolha do jogador (pele, cabelo, roupa) viram MARCADORES:
// cores reservadas que o jogo troca na hora (ver personagens.json e docs/ARTE-PERSONAGENS.md).
'use strict';
const fs = require('fs');
const path = require('path');
const PNG = require('../png');
const HD = require('../public/hd2d');
const SK = require('../public/skins');
const arg = nome => { const i = process.argv.indexOf(nome); return i < 0 ? null : process.argv[i + 1]; };
const PROC = require('./' + path.basename(arg('--gerador') || 'personagem-v3'));
const SOMBREADA = !!PROC.CONTATO;                  // o gerador já pinta luz e sombra (v3)

const OUT = arg('--saida') ? path.resolve(arg('--saida')) : path.join(__dirname, '..', 'public', 'arte', 'personagens');
const FORCAR = process.argv.includes('--forcar');
const { GW, GH } = SK;

const QUADROS = SK.QUADROS;                       // [[pose, quadro], ...] na ordem das colunas
const FOLHAS = SK.FOLHAS;                         // categorias, eixos e camadas (fonte única em skins.js)

// marcadores padrão (os que a IA/artista usa); papéis extras do desenho antigo ganham tons vizinhos
const PADRAO = {
  roupa: { base: '#ff00ff', sombra: '#b400b4', luz: '#ff80ff' },
  pele: { base: '#00ffff', sombra: '#00b4b4', luz: '#80ffff' },
  cabelo: { base: '#ffff00', sombra: '#b4b400', luz: '#ffff80' },
};
const EXTRA = { roupa: j => [255, j, 255], pele: j => [j, 255, 255], cabelo: j => [255, 255, j] };
const hex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');

// cor base de cada canal e algumas variações: a fórmula de cada pixel sai por mínimos quadrados
const BASE = { roupa: '#5a6e8c', pele: '#c08a64', cabelo: '#6a4a3a' };
const ALT = {
  roupa: ['#a05a3c', '#3c8c5a', '#c8b4dc', '#283c50'],
  pele: ['#7a4a32', '#e8c4a0', '#f0d8c0', '#4a2c19'],
  cabelo: ['#c8a050', '#3c3c64', '#dedede', '#1d1a1c'],
};

// os geradores antigos só conhecem 2 quadros parado e 4 andando: os quadros novos usam o mais próximo
const ANTIGO = { idle: f => ['idle', f % 3 ? 1 : 0], piscar: () => ['idle', 0], walk: f => ['walk', f >> 1], land: () => ['idle', 1],
  up: f => ['up', f % 2], laugh: f => ['laugh', f % 2], dance: f => ['dance', f % 2], sad: f => ['sad', f % 2], chama: f => ['up', f % 2], calma: () => ['up', 0], respeito: () => ['sad', 0], marra: f => ['up', f % 2], treme: f => ['sad', f],
  dor: () => ['fall', 0], voo: () => ['fall', 0], caido: () => ['sad', 0] };
const render = (sk, cores, q, camadas) => {
  const [k, f] = !SOMBREADA && ANTIGO[q[0]] ? ANTIGO[q[0]](q[1]) : q;
  return PROC.buildSlots(sk, cores, { k, f, look: 0, camadas });
};
const aplica = (p, cor) => cor.map((v, i) => Math.max(0, Math.min(255, Math.round(v * p.a[i] + p.k[i]))));

// papel de um pixel: literal (não muda com nenhum canal) ou canal + fórmula saída = cor*a + k (por componente)
const papeis = [];
function papelDe(canal, amostras) {          // amostras: [[cor do canal, cor do pixel], ...]
  // primeiro com o fator arredondado (desenho antigo); se não reproduzir as amostras, com o fator exato
  let novo = ajusta(canal, amostras, true);
  if (erroMax(novo, amostras) > 1) novo = ajusta(canal, amostras, false);
  if (erroMax(novo, amostras) > 1) throw Error(canal + ': cor não segue cor*a+k');
  // reaproveita um papel que dá as mesmas cores (diferença de no máximo 1 tom nas amostras)
  const igual = papeis.find(p => p.canal === canal && amostras.every(([b]) => aplica(p, b).every((v, i) => Math.abs(v - aplica(novo, b)[i]) <= 1)));
  if (igual) return igual;
  papeis.push(novo);
  return novo;
}
const erroMax = (p, amostras) => Math.max(...amostras.map(([b, o]) => Math.max(...aplica(p, b).map((v, i) => Math.abs(v - o[i])))));
function ajusta(canal, amostras, arredonda) {
  const a = [], k = [];
  for (let c = 0; c < 3; c++) {
    const xs = amostras.map(s => s[0][c]), ys = amostras.map(s => s[1][c]);
    const mx = xs.reduce((p, v) => p + v, 0) / xs.length, my = ys.reduce((p, v) => p + v, 0) / ys.length;
    let sxy = 0, sxx = 0;
    xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
    a[c] = sxy / sxx;
  }
  // tint/blend do desenho antigo usam o mesmo fator nos três canais, com 2 casas: arredonda para ele
  const am = (a[0] + a[1] + a[2]) / 3, redondo = Math.round(am * 100) / 100;
  for (let c = 0; c < 3; c++) {
    if (arredonda && Math.abs(a[c] - redondo) < 0.012) a[c] = redondo; else a[c] = Math.round(a[c] * 1000) / 1000;
    const xs = amostras.map(s => s[0][c]), ys = amostras.map(s => s[1][c]);
    k[c] = ys.reduce((p, y, i) => p + y - a[c] * xs[i], 0) / ys.length;
    // mistura com uma cor fixa C (tint = mistura com preto): k = C * (1 - a) com C inteiro
    if (arredonda && a[c] < 1 && a[c] > 0) {
      // escolhe o C que reproduz as amostras exatamente (perto da estimativa; 0 e 255 primeiro em caso de empate)
      const est = k[c] / (1 - a[c]), xs2 = amostras.map(s => s[0][c]), ys2 = amostras.map(s => s[1][c]);
      const erro = C => xs2.reduce((e, x, i) => e + Math.abs(Math.max(0, Math.min(255, Math.round(x * a[c] + C * (1 - a[c])))) - ys2[i]), 0);
      let melhor = null;
      for (const C of [0, 255, ...Array.from({ length: 11 }, (_, n) => Math.round(est) - 5 + n)]) {
        if (C < 0 || C > 255) continue;
        if (melhor === null || erro(C) < erro(melhor)) melhor = C;
      }
      k[c] = melhor * (1 - a[c]);
    }
    k[c] = Math.round(k[c] * 10000) / 10000;
  }
  return { canal, a, k };
}

// monta uma folha: linhas = camadas, colunas = quadros. Devolve pixels com papel (para pintar depois dos marcadores).
function folha(camadas, sk) {
  const w = GW * QUADROS.length, h = GH * camadas.length, cel = new Array(w * h).fill(null);
  const ombro = [];
  QUADROS.forEach((q, col) => {
    const g0 = render(sk, BASE, q, camadas);
    ombro.push(g0.ombro);
    const alt = {};
    for (const canal of Object.keys(BASE)) alt[canal] = ALT[canal].map(c => render(sk, { ...BASE, [canal]: c }, q, camadas));
    camadas.forEach((nome, row) => {
      const s0 = g0.slots.get(nome);
      if (!s0) return;
      for (let i = 0; i < GW * GH; i++) {
        const c0 = s0.px[i];
        if (!c0) continue;
        let papel = null;
        for (const canal of Object.keys(BASE)) {
          const outros = alt[canal].map(g => g.slots.get(nome).px[i]);
          if (outros.every(c => String(c) === String(c0))) continue;
          if (papel) throw Error(`${nome}: pixel depende de dois canais`);
          if (outros.some(c => !c)) throw Error(`${nome}: pixel some quando a cor muda`);
          papel = papelDe(canal, [[HD.hex2rgb(BASE[canal]), c0], ...ALT[canal].map((c, n) => [HD.hex2rgb(c), outros[n]])]);
        }
        const x = col * GW + (i % GW), y = row * GH + Math.floor(i / GW);
        cel[y * w + x] = { cor: c0, papel, det: s0.det[i], lay: s0.lay[i] };
      }
    });
  });
  return { w, h, cel, ombro };
}

// ---------- gera tudo ----------
const folhas = [];
const padrao = new Array(SK.N.length).fill(0);
for (const [cat, def] of Object.entries(FOLHAS)) {
  const opcoes = def.eixo === undefined ? [null] : SK.OPTIONS[def.eixo].names.map((_, i) => i);
  for (const op of opcoes) {
    const sk = padrao.slice();
    if (op !== null) sk[def.eixo] = op;
    folhas.push({ cat, op, arquivo: SK.arquivoDe(cat, op), ...folha(def.camadas, sk) });
  }
}

// marcadores: os papéis iguais aos três padrão de cada canal usam a cor padrão; o resto ganha tons vizinhos
const marcadores = [], usados = new Set();
const papelPadrao = {
  roupa: { base: c => c, sombra: c => c.map(v => Math.round(v * 0.72)), luz: c => HD.mix(c, [255, 255, 255], 0.25) },
  pele: { base: c => c, sombra: c => c.map(v => Math.round(v * 0.8)), luz: c => HD.mix(c, [255, 255, 255], 0.4) },
  cabelo: { base: c => c, sombra: c => c.map(v => Math.round(v * 0.72)), luz: c => HD.mix(c, [255, 244, 220], 0.35) },
};
const extras = { roupa: 1, pele: 1, cabelo: 1 };
for (const p of papeis) {
  // é um dos três padrão? (compara aplicando nas cores de teste)
  let cor = null;
  for (const [qual, f] of Object.entries(papelPadrao[p.canal])) {
    const ok = [BASE[p.canal], ...ALT[p.canal]].every(h => {
      const c = HD.hex2rgb(h);
      return aplica(p, c).every((v, i) => Math.abs(v - f(c)[i]) <= 1);
    });
    if (ok && !usados.has(PADRAO[p.canal][qual])) { cor = PADRAO[p.canal][qual]; break; }
  }
  if (!cor) cor = hex(EXTRA[p.canal](extras[p.canal]++));
  usados.add(cor);
  p.cor = cor;
  marcadores.push({ cor, canal: p.canal, a: p.a, k: p.k });
}
// os marcadores padrão existem sempre, mesmo sem uso no desenho por código: são os que a arte nova usa
for (const [canal, tons] of Object.entries(PADRAO)) for (const [qual, cor] of Object.entries(tons)) {
  if (usados.has(cor)) continue;
  const f = papelPadrao[canal][qual], k = f([0, 0, 0]), v = f([200, 200, 200]);
  usados.add(cor);
  marcadores.push({ cor, canal, a: v.map((n, i) => Math.round((n - k[i]) / 2) / 100), k });
}
// nenhuma cor literal pode coincidir com um marcador
for (const f of folhas) for (const c of f.cel) if (c && !c.papel && usados.has(hex(c.cor))) throw Error('cor literal igual a marcador: ' + hex(c.cor));

// Peças separadas da mesma cor numa camada (ex.: calota e topete do cabelo) têm luz própria no desenho antigo.
// A peça 2, 3... recebe uma cor "vizinha" (1 tom de diferença) registrada como marcador com a mesma saída:
// no editor parece igual, mas o jogo sabe que é outra parte. Cor fixa vira marcador do canal "fixo".
const ocupadas = new Set(usados);
for (const f of folhas) for (const c of f.cel) if (c && !c.papel) ocupadas.add(hex(c.cor));
const variantes = new Map();
function variante(raw, n, papel, literal) {
  const key = raw + '#' + n;
  if (variantes.has(key)) return variantes.get(key);
  const base = HD.hex2rgb(raw);
  let cor = null;
  for (let passo = n; !cor; passo++) for (const ch of [2, 1, 0]) for (const sinal of [-1, 1]) {
    const c = base.slice(); c[ch] = c[ch] + sinal * passo;
    if (cor || c[ch] < 0 || c[ch] > 255 || ocupadas.has(hex(c))) continue;
    cor = hex(c);
  }
  ocupadas.add(cor);
  marcadores.push(papel ? { cor, canal: papel.canal, a: papel.a, k: papel.k } : { cor, canal: 'fixo', a: [0, 0, 0], k: literal });
  variantes.set(key, cor);
  return cor;
}
for (const f of folhas) {
  const linhas = f.h / GH;
  for (let col = 0; col < QUADROS.length; col++) for (let row = 0; row < linhas; row++) {
    const pecas = new Map();                     // cor crua -> peças (lay) em ordem
    const celulas = [];
    for (let y = row * GH; y < (row + 1) * GH; y++) for (let x = col * GW; x < (col + 1) * GW; x++) {
      const c = f.cel[y * f.w + x];
      if (!c) continue;
      c.raw = c.papel ? c.papel.cor : hex(c.cor);
      if (c.det) continue;
      if (!pecas.has(c.raw)) pecas.set(c.raw, new Set());
      pecas.get(c.raw).add(c.lay);
      celulas.push(c);
    }
    for (const c of celulas) {
      const lista = [...pecas.get(c.raw)].sort((a, b) => a - b), n = lista.indexOf(c.lay);
      if (n > 0) c.raw = variante(c.raw, n, c.papel, c.cor);
    }
  }
}

fs.mkdirSync(OUT, { recursive: true });
let gravadas = 0, puladas = 0;
for (const f of folhas) {
  const file = path.join(OUT, f.arquivo);
  if (fs.existsSync(file) && !FORCAR) { puladas++; continue; }
  const data = new Uint8Array(f.w * f.h * 4);
  f.cel.forEach((c, i) => {
    if (!c) return;
    const rgb = HD.hex2rgb(c.raw);
    data.set([rgb[0], rgb[1], rgb[2], [255, 254, 253][c.det]], i * 4);
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, PNG.encode({ width: f.w, height: f.h, data }));
  gravadas++;
}

const manifesto = {
  sobre: 'Folhas dos personagens. Cada PNG: 55 quadros de 33x54 lado a lado (ver "quadros"), uma linha por camada. ' +
    'Alfa 255 = material (recebe luz), 254 = detalhe sobre o material da camada, 128-253 = detalhe solto (cor exata), abaixo de 128 = vazio. Cores de "marcadores" são trocadas pela pele, cabelo ou roupa do jogador. ' +
    'Guia: docs/ARTE-PERSONAGENS.md',
  grade: [GW, GH],
  quadros: QUADROS.map(([k, f]) => k + f),
  ombro: folhas[0].ombro,
  marcadores,
  // camadas que riscam uma linha escura no que está embaixo, onde encostam
  ...(SOMBREADA ? { risco: PROC.CONTATO } : {}),
  // por arquivo: luz false = arte já sombreada (tudo vira detalhe); olhar = acompanha os olhos (óculos);
  // escondeOrelha = cabelo ou chapéu que cobre a orelha; prendeCabelo = chapéu que não deixa cabelo sair por cima
  opcoes: Object.fromEntries(folhas.map(f => {
    const o = SOMBREADA ? { luz: false } : {};
    if ((f.cat === 'cabelo' && (f.op === 3 || f.op === 4)) || (f.cat === 'chapeu' && (f.op === 2 || f.op === 5))) o.escondeOrelha = true;
    if (f.cat === 'chapeu' && f.op && f.op !== 4) o.prendeCabelo = true;   // só a coroa deixa o topete passar
    if (f.cat === 'acessorio' && f.op >= 1 && f.op <= 4) o.olhar = true;
    return [f.arquivo, o];
  }).filter(([, o]) => Object.keys(o).length)),
};
const mf = path.join(OUT, 'personagens.json');
// listas de números numa linha só (arquivo curto e fácil de ler)
const json = JSON.stringify(manifesto, null, 1).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (m, inner) => '[' + inner.replace(/\s+/g, '') + ']');
if (!fs.existsSync(mf) || FORCAR) fs.writeFileSync(mf, json + '\n');
console.log(`folhas: ${gravadas} gravadas, ${puladas} já existiam; marcadores: ${marcadores.length}`);
