// Parser WebSocket (ws.js): quadros mascarados, fragmentação/FIN, limite de 64 KB,
// rejeição de erro de protocolo e proteções de controle.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createParser, frame, textFrame, negotiate, inflate, MAX_MESSAGE, MAX_CONTROL, DEFLATE_MIN } = require('./ws');
const zlib = require('zlib');

// Monta um quadro de cliente (mascarado por padrão), com controle de FIN/opcode/tamanho.
function quadro(payload, { op = 0x1, fin = true, mask = true, rsv = 0 } = {}) {
  payload = Buffer.from(payload);
  const len = payload.length, b0 = (fin ? 0x80 : 0) | rsv | op, m = mask ? 0x80 : 0;
  let header;
  if (len < 126) header = Buffer.from([b0, m | len]);
  else if (len < 65536) { header = Buffer.alloc(4); header[0] = b0; header[1] = m | 126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10); header[0] = b0; header[1] = m | 127; header.writeBigUInt64BE(BigInt(len), 2); }
  if (!mask) return Buffer.concat([header, payload]);
  const key = Buffer.from([0x11, 0x22, 0x33, 0x44]);
  const data = Buffer.from(payload);
  for (let i = 0; i < data.length; i++) data[i] ^= key[i & 3];
  return Buffer.concat([header, key, data]);
}
const texto = data => Buffer.from(data, 'utf8');

test('quadro simples, pedaço a pedaço e vários quadros no mesmo pedaço', () => {
  const p = createParser();
  const bytes = quadro('olá pixel');
  const ev = [];
  for (const b of bytes) ev.push(...p.feed(Buffer.from([b])));
  assert.deepEqual(ev.map(e => e.type), ['message']);
  assert.equal(ev[0].opcode, 0x1);
  assert.equal(ev[0].data.toString(), 'olá pixel');

  const juntos = Buffer.concat([quadro('um'), quadro('dois'), quadro('três')]);
  assert.deepEqual(p.feed(juntos).map(e => e.data.toString()), ['um', 'dois', 'três']);
  assert.equal(p.dead, false);
});

test('fragmentação com continuação e FIN, aceitando controle no meio', () => {
  const p = createParser();
  assert.deepEqual(p.feed(quadro('Hel', { fin: false })), [], 'ainda incompleta');
  assert.deepEqual(p.feed(quadro('?', { op: 0x9 })).map(e => [e.type, e.data.toString()]), [['ping', '?']]);
  assert.deepEqual(p.feed(quadro('lo ', { op: 0x0, fin: false })), []);
  const fim = p.feed(quadro('mundo', { op: 0x0 }));
  assert.equal(fim.length, 1);
  assert.equal(fim[0].type, 'message');
  assert.equal(fim[0].data.toString(), 'Hello mundo');
  // binário fragmentado também é remontado e marcado com o opcode original
  p.feed(quadro([1, 2], { op: 0x2, fin: false }));
  const bin = p.feed(quadro([3], { op: 0x0 }));
  assert.deepEqual([bin[0].opcode, [...bin[0].data]], [0x2, [1, 2, 3]]);
});

test('limite total de 64 KB por mensagem (somando fragmentos) e por quadro', () => {
  const p = createParser();
  const metade = Buffer.alloc(60000, 0x61), resto = Buffer.alloc(MAX_MESSAGE - 60000, 0x62);
  assert.equal(MAX_MESSAGE, 64 * 1024);
  assert.deepEqual(p.feed(quadro(metade, { fin: false })), []);
  const ok = p.feed(quadro(resto, { op: 0x0 }));
  assert.equal(ok[0].type, 'message');
  assert.equal(ok[0].data.length, 65536);

  // um byte a mais na soma dos fragmentos estoura
  const q = createParser();
  q.feed(quadro(metade, { fin: false }));
  const erro = q.feed(quadro(Buffer.alloc(MAX_MESSAGE - 60000 + 1, 0x62), { op: 0x0 }));
  assert.equal(erro[0].type, 'error');
  assert.equal(q.dead, true);

  // quadro único grande demais é rejeitado pelo cabeçalho (sem esperar a carga)
  const r = createParser();
  const grande = Buffer.from([0x81, 0x80 | 127, 0, 0, 0, 0, 0, 1, 0, 1]);   // máscara + 65537 bytes
  const e2 = r.feed(grande);
  assert.equal(e2[0].type, 'error');
  assert.equal(r.dead, true);
});

test('rejeita frame sem máscara e continuação órfã (ou mensagem nova durante fragmento)', () => {
  const p = createParser();
  const sem = p.feed(quadro('sem mascara', { mask: false }));
  assert.equal(sem.at(-1).type, 'error');
  assert.equal(p.dead, true);
  assert.deepEqual(p.feed(quadro('depois')), [], 'parser morto ignora o resto');

  const orfa = createParser();
  assert.equal(orfa.feed(quadro('x', { op: 0x0 }))[0].type, 'error');
  assert.equal(orfa.dead, true);

  const noMeio = createParser();
  noMeio.feed(quadro('a', { fin: false }));
  assert.equal(noMeio.feed(quadro('b'))[0].type, 'error');
});

test('controle: >125 bytes e fragmentado são rejeitados; close, ping e pong viram eventos', () => {
  const grande = createParser();
  assert.equal(grande.feed(quadro(Buffer.alloc(MAX_CONTROL + 1), { op: 0x9 }))[0].type, 'error');
  const fragmentado = createParser();
  assert.equal(fragmentado.feed(quadro('oi', { op: 0x9, fin: false }))[0].type, 'error');

  const p = createParser();
  const ev = [
    ...p.feed(quadro('pi', { op: 0x9 })),
    ...p.feed(quadro('po', { op: 0xA })),
  ];
  assert.deepEqual(ev.map(e => [e.type, e.data.toString()]), [['ping', 'pi'], ['pong', 'po']]);
  const fechar = p.feed(quadro('tchau', { op: 0x8 }));
  assert.deepEqual(fechar.map(e => [e.type, e.data.toString()]), [['close', 'tchau']]);
  assert.equal(p.dead, true);
  assert.deepEqual(p.feed(quadro('depois do close')), []);
});

test('acumula pedaços sem Buffer.concat a cada pedaço', () => {
  const p = createParser();
  const bytes = quadro(Buffer.alloc(4000, 0x7a));
  const pedacos = Array.from(bytes, b => Buffer.from([b]));
  const original = Buffer.concat;
  let chamadas = 0;
  let ev;
  try {
    Buffer.concat = (...args) => { chamadas++; return original(...args); };
    for (const pedaco of pedacos) ev = p.feed(pedaco);
  } finally { Buffer.concat = original; }
  assert.equal(chamadas, 0, 'não concatena a fila a cada pedaço recebido');
  assert.equal(ev[0].type, 'message');
  assert.equal(ev[0].data.length, 4000);
  // frame() do servidor continua montando quadros com FIN e máscara própria do servidor
  assert.equal(frame(Buffer.from('abc'), 0xA)[0], 0x8A);
});

// ---------- compressão permessage-deflate (RFC 7692) ----------
const comprimir = str => { const z = zlib.deflateRawSync(Buffer.from(str), { finishFlush: zlib.constants.Z_SYNC_FLUSH }); return z.subarray(0, z.length - 4); };
// lê um quadro do servidor (sem máscara): devolve RSV1 e o texto (descomprimido se preciso)
function lerServidor(buf) {
  let len = buf[1] & 0x7f, off = 2;
  if (len === 126) { len = buf.readUInt16BE(2); off = 4; } else if (len === 127) { len = Number(buf.readBigUInt64BE(2)); off = 10; }
  const data = buf.subarray(off, off + len), rsv1 = (buf[0] & 0x40) !== 0;
  return { rsv1, text: (rsv1 ? inflate(data) : data).toString('utf8') };
}

test('negociação: aceita permessage-deflate oferecido pelo navegador, sem guardar contexto; recusa o resto', () => {
  const r = negotiate('permessage-deflate; client_max_window_bits');
  assert.match(r, /^permessage-deflate; server_no_context_takeover; client_no_context_takeover$/);
  assert.ok(negotiate('x-webkit-deflate-frame, permessage-deflate'));
  assert.equal(negotiate(undefined), null);
  assert.equal(negotiate('x-webkit-deflate-frame'), null);
});

test('envio: estado grande sai comprimido (RSV1) e volta igual; mensagem pequena ou sem negociação vai crua', () => {
  const estado = JSON.stringify({ t: 'state', p: Array.from({ length: 16 }, (_, i) => ({ id: i, n: 'Jogador' + i, x: 100 + i, y: 50, hp: 100, al: 1 })) });
  const z = lerServidor(textFrame(estado, true));
  assert.ok(z.rsv1); assert.equal(z.text, estado);
  assert.ok(textFrame(estado, true).length < Buffer.byteLength(estado) / 3, 'pelo menos 3x menor');
  const pequeno = JSON.stringify({ t: 'pong', ts: 1 });
  assert.ok(pequeno.length < DEFLATE_MIN && !lerServidor(textFrame(pequeno, true)).rsv1);
  const cru = lerServidor(textFrame(estado, false));
  assert.ok(!cru.rsv1); assert.equal(cru.text, estado);
});

test('recebimento: mensagem comprimida (também fragmentada) descomprime; sem negociação, RSV inválido ou bomba são rejeitados', () => {
  const msg = JSON.stringify({ t: 'in', c: [[1, 8, 0.5]] }).repeat(20);
  let ev = createParser({ deflate: true }).feed(quadro(comprimir(msg), { rsv: 0x40 }));
  assert.equal(ev[0].type, 'message'); assert.equal(ev[0].data.toString(), msg);
  // fragmentada: RSV1 só no primeiro quadro
  const z = comprimir(msg), p = createParser({ deflate: true });
  ev = [...p.feed(quadro(z.subarray(0, 10), { rsv: 0x40, fin: false })), ...p.feed(quadro(z.subarray(10), { op: 0x0 }))];
  assert.equal(ev.at(-1).data.toString(), msg);
  // não comprimida continua valendo com a compressão negociada
  assert.equal(createParser({ deflate: true }).feed(quadro('oi'))[0].data.toString(), 'oi');
  const erro = (opts, buf) => createParser(opts).feed(buf).map(e => e.type);
  assert.deepEqual(erro({}, quadro(comprimir(msg), { rsv: 0x40 })), ['error'], 'RSV1 sem negociação');
  assert.deepEqual(erro({ deflate: true }, quadro('x', { rsv: 0x20 })), ['error'], 'RSV2');
  assert.deepEqual(erro({ deflate: true }, quadro('', { op: 0x9, rsv: 0x40 })), ['error'], 'controle comprimido');
  assert.deepEqual(erro({ deflate: true }, quadro(Buffer.from([1, 2, 3, 4, 5]), { rsv: 0x40 })), ['error'], 'lixo no lugar do deflate');
  const bomba = comprimir('a'.repeat(MAX_MESSAGE + 1));
  assert.ok(bomba.length < 1024, 'bomba pequena');
  const e = createParser({ deflate: true }).feed(quadro(bomba, { rsv: 0x40 }));
  assert.deepEqual(e.map(x => x.type), ['error']); assert.match(e[0].reason, /64 KB/);
});
