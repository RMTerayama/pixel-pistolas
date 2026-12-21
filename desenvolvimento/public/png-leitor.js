// Pixel Pistolas — leitor de PNG puro (sem canvas), igual no navegador e no Node.
// O canvas do navegador guarda cores pré-multiplicadas pelo alfa e pode mudar 1 tom nos pixels de alfa 254
// (detalhes das folhas de personagem) e nos marcadores de cor; lendo os bytes direto, a cor chega exata.
// partes(bytes) separa os pedaços do arquivo; pixels(info, dados) desfaz os filtros depois de descomprimir
// (o Node usa zlib, o navegador usa DecompressionStream('deflate')).
(function () {
  const SIG = [137, 80, 78, 71, 13, 10, 26, 10];
  const u32 = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];

  function partes(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length < 8 || SIG.some((v, i) => b[i] !== v)) throw Error('não é um PNG');
    let off = 8;
    const info = { width: 0, height: 0, depth: 0, type: 0, interlace: 0, palette: null, trns: null, idat: [] };
    while (off + 8 <= b.length) {
      const len = u32(b, off), name = String.fromCharCode(b[off + 4], b[off + 5], b[off + 6], b[off + 7]);
      const data = b.subarray(off + 8, off + 8 + len);
      off += 12 + len;
      if (name === 'IHDR') { info.width = u32(data, 0); info.height = u32(data, 4); info.depth = data[8]; info.type = data[9]; info.interlace = data[12]; }
      else if (name === 'PLTE') info.palette = data;
      else if (name === 'tRNS') info.trns = data;
      else if (name === 'IDAT') info.idat.push(data);
      else if (name === 'IEND') break;
    }
    const { width, height, depth, type } = info;
    if (!width || !height || width * height > 16e6) throw Error('PNG com tamanho inválido');
    if (info.interlace) throw Error('PNG entrelaçado não é aceito: grave sem "interlace"');
    if (!{ 0: 1, 2: 1, 3: 1, 4: 1, 6: 1 }[type]) throw Error('tipo de cor do PNG não aceito: ' + type);
    if (!(depth === 8 || (depth === 16 && type !== 3) || (type === 3 && [1, 2, 4].includes(depth))))
      throw Error('PNG precisa ter 8 ou 16 bits por canal (tem ' + depth + ')');
    let total = 0;
    for (const d of info.idat) total += d.length;
    const z = new Uint8Array(total);
    let p = 0;
    for (const d of info.idat) { z.set(d, p); p += d.length; }
    info.comprimido = z;                      // fluxo zlib (deflate com cabeçalho)
    return info;
  }

  // raw = dados descomprimidos (linhas com o byte de filtro na frente) -> RGBA 8 bits
  function pixels(info, raw) {
    const { width, height, depth, type, palette, trns } = info;
    const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
    const bpp = Math.max(1, channels * depth / 8), stride = Math.ceil(width * channels * depth / 8);
    if (raw.length < (stride + 1) * height) throw Error('PNG cortado');
    const lines = new Uint8Array(stride * height);
    for (let y = 0; y < height; y++) {
      const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, dst = y * stride, up = dst - stride;
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? lines[dst + i - bpp] : 0, b = y ? lines[up + i] : 0, c = y && i >= bpp ? lines[up + i - bpp] : 0;
        let v = raw[src + i];
        if (f === 1) v += a;
        else if (f === 2) v += b;
        else if (f === 3) v += (a + b) >> 1;
        else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
        lines[dst + i] = v & 255;
      }
    }
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4, l = y * stride;
      if (type === 3) {
        const per = 8 / depth, byte = lines[l + Math.floor(x / per)], shift = 8 - depth * (x % per + 1), idx = (byte >> shift) & ((1 << depth) - 1);
        data[o] = palette[idx * 3]; data[o + 1] = palette[idx * 3 + 1]; data[o + 2] = palette[idx * 3 + 2];
        data[o + 3] = trns && idx < trns.length ? trns[idx] : 255;
      } else {
        const zb = depth / 8, s = l + x * channels * zb, at = k => lines[s + k * zb];   // 16 bits: fica o byte alto
        if (type === 0 || type === 4) { data[o] = data[o + 1] = data[o + 2] = at(0); data[o + 3] = type === 4 ? at(1) : 255; }
        else { data[o] = at(0); data[o + 1] = at(1); data[o + 2] = at(2); data[o + 3] = type === 6 ? at(3) : 255; }
      }
    }
    return { width, height, data };
  }

  // navegador: bytes do arquivo -> {width, height, data}
  async function ler(bytes) {
    const info = partes(bytes);
    const stream = new Blob([info.comprimido]).stream().pipeThrough(new DecompressionStream('deflate'));
    const raw = new Uint8Array(await new Response(stream).arrayBuffer());
    return pixels(info, raw);
  }

  const api = { partes, pixels, ler };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.PNGLeitor = api;
})();
