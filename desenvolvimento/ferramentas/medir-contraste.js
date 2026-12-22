// Mede quanto os jogadores se destacam do cenário, em todos os quadradinhos onde dá para pisar, nos 8 mapas.
// Uso (em desenvolvimento/):  node ferramentas/medir-contraste.js <caminho do playwright> [pasta public] [--json saida.json]
// O Playwright não faz parte do projeto (zero dependências): passe o caminho de uma instalação que você já tenha.
//
// Para cada ponto, olha a beirada do boneco: a diferença de cor (CIE76, 0 a 100+) entre o cenário logo fora e o que for mais
// diferente no boneco (contorno escuro, a primeira cor de dentro ou o fio claro de fora). "some" = parte da beirada com diferença menor que 20.
// O escurecimento do lugar (Temas.look) é aplicado nos dois; as luzes das lâmpadas ficam de fora.
'use strict';
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const args = process.argv.slice(2), ji = args.indexOf('--json'), json = ji >= 0 ? args.splice(ji, 2)[1] : null;
if (!args[0]) { console.error('uso: node ferramentas/medir-contraste.js <caminho do playwright> [pasta public] [--json saida.json]'); process.exit(1); }
const { chromium } = require(path.resolve(args[0]));
const raiz = path.resolve(args[1] || path.join(__dirname, '../public'));
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  const f = path.join(raiz, path.normalize(decodeURIComponent(q.url.split('?')[0])));
  if (!f.startsWith(raiz) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TIPO[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});

function naPagina(m) {
  const G = GAME, def = G.MAPS[m]; G.loadMap(m);
  const mapa = document.createElement('canvas'); mapa.width = 1920; mapa.height = 1152;
  const g = mapa.getContext('2d', { willReadFrequently: true }); g.setTransform(3, 0, 0, 3, 0, 0); g.imageSmoothingEnabled = false;
  try { FX.decorateMap(g); } catch { /* mapa sem partida */ }
  Ambiente.build(g, G); Cenario.finish(g, G);
  const look = Temas.look(def.theme), [dr, dg, db, da] = look && look.dark ? look.dark.match(/[\d.]+/g).map(Number) : [0, 0, 0, 0];
  const fundo = g.getImageData(0, 0, 1920, 1152).data;
  const linear = new Float32Array(256).map((_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const f3 = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const lab = (d, i) => {
    const R = linear[Math.round(d[i] * (1 - da) + dr * da)], V = linear[Math.round(d[i + 1] * (1 - da) + dg * da)], B = linear[Math.round(d[i + 2] * (1 - da) + db * da)];
    const x = f3((R * 0.4124 + V * 0.3576 + B * 0.1805) / 0.9505), y = f3(R * 0.2126 + V * 0.7152 + B * 0.0722), z = f3((R * 0.0193 + V * 0.1192 + B * 0.9505) / 1.089);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const dif = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // 3 bonecos por cor de camiseta, com pele, cabelo e roupa variados: só os pontos da beirada
  let s = 7; const rnd = n => (s = (s * 16807) % 2147483647) % n;
  const L = 96, bonecos = [];
  for (const [ci, cor] of G.COLORS ? G.COLORS.entries() : SKINS.COLORS.entries()) for (let k = 0; k < 3; k++) {
    const c = document.createElement('canvas'); c.width = c.height = L; const q = c.getContext('2d', { willReadFrequently: true }); q.setTransform(3, 0, 0, 3, 0, 0); q.imageSmoothingEnabled = false;
    const sk = SKINS.OPTIONS.map(o => rnd((o.names || o.colors || o.values || [0, 0, 0, 0]).length || 4));
    SKINS.draw(q, { id: 1, sk, c: cor }, 16, 20, { t: 0, fio: Temas.fio ? Temas.fio(def.theme) : 0 });
    const d = q.getImageData(0, 0, L, L).data, cheio = (x, y) => x >= 0 && y >= 0 && x < L && y < L && d[(y * L + x) * 4 + 3] > 200, pontos = [];
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) if (cheio(x, y)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!cheio(x + dx, y + dy)) {
      const cores = [lab(d, (y * L + x) * 4)]; if (cheio(x - dx * 2, y - dy * 2)) cores.push(lab(d, ((y - dy * 2) * L + x - dx * 2) * 4));
      // fio claro, meio transparente: encostado na beirada ou um subpixel depois (quinas suavizadas)
      const fio = [1, 2].map(n => ((y + dy * n) * L + x + dx * n) * 4).filter(h => d[h + 3] > 0 && d[h] > 200).map(h => [d[h], d[h + 1], d[h + 2], d[h + 3] / 255])[0];
      pontos.push([x + dx * 2 - 48, y + dy * 2 - 60, cores, fio]);
    }
    if (pontos.length) bonecos.push({ ci, pontos });
  }
  const cacheLab = new Map(), doMapa = (x, y) => { const i = (y * 1920 + x) * 4, k = fundo[i] << 16 | fundo[i + 1] << 8 | fundo[i + 2]; let v = cacheLab.get(k); if (!v) cacheLab.set(k, v = lab(fundo, i)); return v; };
  const lugares = [], porCor = {}; let n = 0;
  for (let j = 0; j < G.MAP.length; j++) for (let i = 0; i < G.MAP[j].length; i++) if (G.MAP[j][i] !== '#') {
    let soma = 0, some = 0, tot = 0;
    for (let k = 0; k < 4; k++) {
      const b = bonecos[(n++ * 7) % bonecos.length], cx = i * 48 + 24, cy = j * 48 + 24; let bs = 0, bt = 0, bd = 0;
      for (const [x, y, cores, fio] of b.pontos) { const X = cx + x, Y = cy + y; if (X < 0 || Y < 0 || X >= 1920 || Y >= 1152) continue; const f = doMapa(X, Y), i4 = (Y * 1920 + X) * 4, d = Math.max(...cores.map(c => dif(c, f)), fio ? dif(lab([0, 1, 2].map(q => fundo[i4 + q] * (1 - fio[3]) + fio[q] * fio[3]), 0), f) : 0); bd += d; bt++; if (d < 20) bs++; }
      soma += bd; some += bs; tot += bt; const p = porCor[b.ci] ||= [0, 0]; p[0] += bs; p[1] += bt;
    }
    lugares.push([some / tot, soma / tot, i, j]);
  }
  lugares.sort((a, b) => b[0] - a[0]);
  const media = k => lugares.reduce((a, l) => a + l[k], 0) / lugares.length;
  const cores = Object.entries(porCor).map(([c, [a, b]]) => [SKINS.COLORS[c], a / b]).sort((a, b) => b[1] - a[1]);
  return { mapa: def.name, some: media(0), dif: media(1), pior5: lugares.slice(0, Math.ceil(lugares.length / 20)).reduce((a, l) => a + l[0], 0) / Math.ceil(lugares.length / 20), piores: lugares.slice(0, 5).map(l => [l[2], l[3], +l[0].toFixed(2)]), cores: cores.slice(0, 3).map(([c, v]) => [c, +v.toFixed(3)]) };
}

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), out = [];
  try {
    const p = await b.newPage(); p.on('pageerror', e => console.error('erro na página:', e.message));
    await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForFunction(() => window.SKINS && SKINS.pronto() && window.FX);
    for (let m = 0; m < 8; m++) out.push(await p.evaluate(naPagina, m));
  } finally { await b.close(); srv.close(); }
  const pc = v => (v * 100).toFixed(1).padStart(5) + '%';
  console.log('mapa'.padEnd(13), 'beirada que some', ' piores 5% dos pontos', ' diferença média');
  for (const r of out) console.log(r.mapa.padEnd(13), pc(r.some).padStart(16), pc(r.pior5).padStart(21), r.dif.toFixed(0).padStart(16), '  piores cores:', r.cores.map(([c, v]) => `${c} ${pc(v).trim()}`).join(', '), ' pontos:', r.piores.map(q => q.slice(0, 2).join(',')).join(' '));
  if (json) fs.writeFileSync(json, JSON.stringify(out, null, 1));
})().catch(e => { console.error(e.message); process.exit(1); });
