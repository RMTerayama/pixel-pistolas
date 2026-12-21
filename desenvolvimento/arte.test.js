// Folhas PNG dos personagens (public/arte/personagens), leitor de PNG e ferramentas de importação.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const PNG = require('./png');
const LEITOR = require('./public/png-leitor');
const S = require('./public/skins');
const HD = require('./public/hd2d');

const PASTA = path.join(__dirname, 'public', 'arte', 'personagens');
const manifesto = JSON.parse(fs.readFileSync(path.join(PASTA, 'personagens.json'), 'utf8'));

test('todas as folhas existem com o tamanho da grade', () => {
  assert.ok(S.temArte(), 'skins.js carregou a arte da pasta');
  for (const [cat, d] of Object.entries(S.FOLHAS)) {
    const nomes = d.eixo === undefined ? [null] : S.OPTIONS[d.eixo].names.map((_, i) => i);
    for (const op of nomes) {
      const arq = S.arquivoDe(cat, op), file = path.join(PASTA, arq);
      assert.ok(fs.existsSync(file), 'falta ' + arq);
      const img = PNG.decode(fs.readFileSync(file));
      assert.deepEqual([img.width, img.height], [S.GW * S.QUADROS.length, S.GH * d.camadas.length], arq);
    }
  }
  const extras = [];
  (function varre(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = path.relative(PASTA, path.join(dir, f.name)).replace(/\\/g, '/');
      if (f.isDirectory()) varre(path.join(dir, f.name)); else if (f.name.endsWith('.png') && !S.arquivos().includes(rel)) extras.push(rel);
    }
  })(PASTA);
  assert.deepEqual(extras, [], 'PNG fora do padrão de nomes (o jogo não vai ler)');
});

test('manifesto: grade, quadros, ombro, marcadores e opções coerentes', () => {
  assert.deepEqual(manifesto.grade, [S.GW, S.GH]);
  assert.deepEqual(manifesto.quadros, S.QUADROS.map(([k, f]) => k + f));
  assert.equal(manifesto.ombro.length, S.QUADROS.length);
  for (const [x, y] of manifesto.ombro) assert.ok(x >= 0 && y >= 0 && x + 5 <= S.GW && y + 4 <= S.GH, 'faixa do time dentro da grade');
  const cores = new Set();
  for (const m of manifesto.marcadores) {
    assert.match(m.cor, /^#[0-9a-f]{6}$/);
    assert.ok(!cores.has(m.cor), 'marcador repetido ' + m.cor); cores.add(m.cor);
    assert.ok(['roupa', 'pele', 'cabelo', 'fixo'].includes(m.canal), m.canal);
    assert.ok(m.a.length === 3 && m.k.length === 3 && [...m.a, ...m.k].every(Number.isFinite));
  }
  for (const canal of ['roupa', 'pele', 'cabelo']) assert.ok(manifesto.marcadores.some(m => m.canal === canal), 'marcador de ' + canal);
  for (const [arq, info] of Object.entries(manifesto.opcoes || {})) {
    assert.ok(S.arquivos().includes(arq), 'opção para arquivo inexistente: ' + arq);
    for (const k of Object.keys(info)) assert.ok(['luz', 'olhar', 'escondeOrelha', 'prendeCabelo'].includes(k), 'opção desconhecida ' + k);
  }
});

test('folhas usam só os alfas combinados e nenhuma camada fica vazia por engano', () => {
  for (const arq of S.arquivos()) {
    const img = PNG.decode(fs.readFileSync(path.join(PASTA, arq)));
    let cheios = 0;
    for (let i = 3; i < img.data.length; i += 4) {
      const a = img.data[i];
      assert.ok(a === 0 || a === 255 || a === 254 || a === 253, `${arq}: alfa ${a} (use 0, 253, 254 ou 255)`);
      if (a) cheios++;
    }
    // "nenhum" (opção 0 de acessório, chapéu, barba, costas...) pode ser vazio; o corpo e as roupas não
    if (/^(corpo|roupa|calca)/.test(arq)) assert.ok(cheios > 0, arq + ' vazio');
  }
});

test('buildPlayer monta todas as opções em todas as poses, olhares e com time', () => {
  for (let axis = 0; axis < S.OPTIONS.length; axis++) {
    for (let v = 0; v < S.OPTIONS[axis].names.length; v++) {
      const sk = S.norm([]);
      sk[axis] = v;
      for (const [k, f] of S.QUADROS) for (const look of [-1, 0, 1]) {
        const g = S.buildPlayer(sk, '#e74c3c', { k, f, look }, look === 1 ? '#3498db' : '');
        assert.ok(g && g.w === S.GW && g.h === S.GH, `${S.OPTIONS[axis].label} ${v} ${k}${f}`);
        const out = HD.finish(g, {});
        assert.equal(out.data.length, (S.GW + 2) * (S.GH + 2) * 4);
      }
    }
  }
});

test('marcadores trocam pela cor escolhida (roupa, pele e cabelo)', () => {
  const idle = { k: 'idle', f: 0, look: 0 };
  const key = g => Buffer.from(HD.finish(g, {}).data).toString('base64');
  const sk = S.norm([]);
  assert.notEqual(key(S.buildPlayer(sk, '#e74c3c', idle)), key(S.buildPlayer(sk, '#2ecc71', idle)), 'roupa');
  const pele = sk.slice(); pele[0] = (sk[0] + 1) % S.OPTIONS[0].names.length;
  assert.notEqual(key(S.buildPlayer(sk, '#e74c3c', idle)), key(S.buildPlayer(pele, '#e74c3c', idle)), 'pele');
  const cab = sk.slice(); cab[2] = (sk[2] + 1) % S.OPTIONS[2].names.length;
  assert.notEqual(key(S.buildPlayer(sk, '#e74c3c', idle)), key(S.buildPlayer(cab, '#e74c3c', idle)), 'cabelo');
  // nenhuma cor de marcador aparece crua no sprite final
  const marcas = new Set(manifesto.marcadores.filter(m => m.canal !== 'fixo').map(m => m.cor));
  for (let t = 0; t < 40; t++) {
    const s = S.norm(S.OPTIONS.map(o => (t * 7 + o.names.length * 3) % o.names.length));
    const g = S.buildPlayer(s, S.COLORS[t % S.COLORS.length], { k: 'idle', f: 0, look: 0 });
    for (const c of g.px) if (c) assert.ok(!marcas.has('#' + c.map(v => v.toString(16).padStart(2, '0')).join('')), 'marcador cru');
  }
});

test('PNG: grava e lê de volta, aceita filtros, paleta e 16 bits; recusa arquivo estranho', () => {
  const w = 7, h = 5, data = new Uint8Array(w * h * 4).map((_, i) => (i * 37) & 255);
  const volta = PNG.decode(PNG.encode({ width: w, height: h, data }));
  assert.deepEqual([volta.width, volta.height], [w, h]);
  assert.deepEqual(Buffer.from(volta.data), Buffer.from(data));
  // RGB 8 bits com os filtros 1 a 4 (cada linha um filtro) + paleta com transparência
  const crc = (() => { const T = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
    return b => { let c = -1; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }; })();
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const png = (ihdr, raw, extra = []) => Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), ...extra, chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  const ihdr = (w, h, depth, tipo) => { const b = Buffer.alloc(13); b.writeUInt32BE(w, 0); b.writeUInt32BE(h, 4); b[8] = depth; b[9] = tipo; return b; };
  // 2x4 RGB, todas as linhas com o mesmo conteúdo esperado, cada uma com um filtro diferente
  const linha = [10, 20, 30, 40, 50, 60];
  const filtrada = (f, ant) => {
    const out = [f];
    for (let i = 0; i < 6; i++) {
      const a = i >= 3 ? linha[i - 3] : 0, b = ant ? ant[i] : 0, c = ant && i >= 3 ? ant[i - 3] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      out.push((linha[i] - pred) & 255);
    }
    return out;
  };
  const raw = Buffer.from([...filtrada(1, null), ...filtrada(2, linha), ...filtrada(3, linha), ...filtrada(4, linha)]);
  const rgb = PNG.decode(png(ihdr(2, 4, 8, 2), raw));
  for (let i = 0; i < 8; i++) assert.deepEqual([...rgb.data.slice(i * 4, i * 4 + 4)], [...linha.slice((i % 2) * 3, (i % 2) * 3 + 3), 255]);
  const pal = PNG.decode(png(ihdr(2, 1, 8, 3), Buffer.from([0, 1, 0]), [chunk('PLTE', Buffer.from([1, 2, 3, 200, 100, 50])), chunk('tRNS', Buffer.from([0]))]));
  assert.deepEqual([...pal.data], [200, 100, 50, 255, 1, 2, 3, 0]);
  const p16 = PNG.decode(png(ihdr(1, 1, 16, 6), Buffer.from([0, 0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xff, 0xff])));
  assert.deepEqual([...p16.data], [0x12, 0x56, 0x9a, 0xff]);
  assert.throws(() => PNG.decode(Buffer.from('não é png')));
  assert.throws(() => LEITOR.partes(png(ihdr(100000, 100000, 8, 6), Buffer.alloc(1))), 'imagem gigante');
});

test('molde -> desenho ampliado -> importar devolve a mesma folha', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-arte-'));
  const copia = path.join(dir, 'personagens');
  fs.cpSync(PASTA, copia, { recursive: true });
  try {
    // simula a IA: a folha ampliada 7x em blocos, com fundo verde, sem as divisões do molde
    const arq = S.arquivoDe('chapeu', 7), orig = PNG.decode(fs.readFileSync(path.join(PASTA, arq)));
    const E = 7, W = orig.width * E, H = orig.height * E, data = new Uint8Array(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = ((y / E | 0) * orig.width + (x / E | 0)) * 4, o = (y * W + x) * 4;
      if (orig.data[s + 3]) data.set([orig.data[s], orig.data[s + 1], orig.data[s + 2], 255], o); else data.set([0, 255, 0, 255], o);
    }
    const entrada = path.join(dir, 'ia.png');
    fs.writeFileSync(entrada, PNG.encode({ width: W, height: H, data }));
    const saida = execFileSync(process.execPath, [path.join(__dirname, 'ferramentas', 'importar-arte.js'), entrada, 'chapeu/7', '--luz', '--juntar', '0'],
      { env: { ...process.env, PP_ARTE_PASTA: copia }, encoding: 'utf8' });
    assert.match(saida, /escala 7\.00/);
    const nova = PNG.decode(fs.readFileSync(path.join(copia, arq)));
    for (let i = 0; i < orig.data.length; i += 4) {
      assert.equal(nova.data[i + 3] > 0, orig.data[i + 3] > 0, 'forma igual');
      if (orig.data[i + 3]) assert.deepEqual([...nova.data.slice(i, i + 3)], [...orig.data.slice(i, i + 3)], 'cor igual');
    }
    // a folha original (no repositório) não foi tocada
    assert.deepEqual(Buffer.from(PNG.decode(fs.readFileSync(path.join(PASTA, arq))).data), Buffer.from(orig.data));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
