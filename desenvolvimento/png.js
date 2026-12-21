// PNG mínimo (sem dependências) para o Node: lê e grava imagens RGBA de 8 bits por canal.
// Usado pelos testes, pela leitura das folhas de arte dos personagens e pelas ferramentas (ferramentas/*.js).
// A leitura reaproveita public/png-leitor.js, o mesmo código que o navegador usa.
'use strict';
const zlib = require('zlib');
const LEITOR = require('./public/png-leitor');

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

// {width, height, data: RGBA} -> Buffer PNG (filtro 0 em todas as linhas; arquivos pequenos e estáveis)
function encode({ width, height, data }) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) Buffer.from(data.buffer, data.byteOffset + y * width * 4, width * 4).copy(raw, y * (width * 4 + 1) + 1);
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// Buffer PNG -> {width, height, data: Uint8Array RGBA}. Aceita cinza, RGB, paleta, cinza+alfa e RGBA,
// 8 ou 16 bits por canal (paleta também em 1, 2 e 4 bits), sem entrelaçamento.
function decode(buf) {
  const info = LEITOR.partes(buf);
  return LEITOR.pixels(info, zlib.inflateSync(info.comprimido));
}

module.exports = { encode, decode };
