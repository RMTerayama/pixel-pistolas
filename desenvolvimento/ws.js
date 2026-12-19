// WebSocket mínimo (RFC 6455): parser puro, sem sockets, e montagem de quadro.
// O servidor entrega os pedaços que chegam de 'data' e executa os eventos devolvidos
// (message, ping, pong, close; error quando o cliente quebra o protocolo).
// Compressão permessage-deflate (RFC 7692) com zlib do próprio Node, sem guardar contexto entre mensagens:
// o estado da partida (5-7 KB, 30 vezes por segundo) fica ~5x menor; o navegador descomprime sozinho.
const zlib = require('zlib');
const MAX_MESSAGE = 64 * 1024;      // limite total de uma mensagem, somando os fragmentos
const MAX_CONTROL = 125;            // quadros de controle (close/ping/pong) não podem passar disso

const DEFLATE_MIN = 128;            // mensagens menores vão sem compressão (não compensa)
const TAIL = Buffer.from([0x00, 0x00, 0xff, 0xff]);

// compressed: liga o bit RSV1 (mensagem comprimida); só em quadros de dados
function frame(payload, op = 0x1, compressed = false) {
  const len = payload.length, b0 = 0x80 | (compressed ? 0x40 : 0) | op;
  let header;
  if (len < 126) { header = Buffer.from([b0, len]); }
  else if (len < 65536) { header = Buffer.alloc(4); header[0] = b0; header[1] = 126; header.writeUInt16BE(len, 2); }
  else { header = Buffer.alloc(10); header[0] = b0; header[1] = 127; header.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([header, payload]);
}

// Sec-WebSocket-Extensions do cliente -> valor da resposta (ou null). Sem contexto entre mensagens nos dois
// sentidos: cada mensagem comprime/descomprime sozinha (menos memória por conexão e nada a sincronizar).
function negotiate(header) {
  if (typeof header !== 'string') return null;
  const offers = header.split(',').map(o => o.trim().split(';')[0].trim().toLowerCase());
  return offers.includes('permessage-deflate') ? 'permessage-deflate; server_no_context_takeover; client_no_context_takeover' : null;
}

// quadro de texto pronto para enviar: comprime quando a conexão negociou e a mensagem é grande
function textFrame(str, deflate = false) {
  const buf = Buffer.from(str, 'utf8');
  if (!deflate || buf.length < DEFLATE_MIN) return frame(buf);
  const z = zlib.deflateRawSync(buf, { finishFlush: zlib.constants.Z_SYNC_FLUSH });
  return frame(z.subarray(0, z.length - 4), 0x1, true);   // RFC 7692: tira o 00 00 ff ff do fim
}

function inflate(data) {
  return zlib.inflateRawSync(Buffer.concat([data, TAIL]), { maxOutputLength: MAX_MESSAGE, finishFlush: zlib.constants.Z_SYNC_FLUSH });
}

// opts.deflate: a conexão negociou permessage-deflate (aceita mensagens com RSV1)
function createParser(opts = {}) {
  const deflate = !!opts.deflate;
  let chunks = [];            // pedaços recebidos ainda não consumidos (sem concat a cada pedaço)
  let total = 0;
  let dead = false;
  let fragments = null;       // { op, parts, size } durante uma mensagem fragmentada

  function byteAt(i) {
    for (const c of chunks) {
      if (i < c.length) return c[i];
      i -= c.length;
    }
    return 0;
  }

  // Retira os próximos n bytes da fila copiando só o que é necessário (uma vez por quadro).
  function take(n) {
    const first = chunks[0];
    if (first.length === n) {
      chunks.shift(); total -= n; return first;
    }
    if (first.length > n) {
      chunks[0] = first.subarray(n); total -= n; return first.subarray(0, n);
    }
    const out = Buffer.allocUnsafe(n);
    let off = 0;
    while (off < n) {
      const c = chunks[0], falta = n - off;
      if (c.length <= falta) { c.copy(out, off); off += c.length; chunks.shift(); }
      else { c.copy(out, off, 0, falta); chunks[0] = c.subarray(falta); off += falta; }
    }
    total -= n;
    return out;
  }

  function fail(events, reason) {
    dead = true; chunks = []; total = 0; fragments = null;
    events.push({ type: 'error', reason });
    return events;
  }

  function feed(chunk) {
    if (dead || !chunk || !chunk.length) return [];
    chunks.push(chunk);
    total += chunk.length;
    const events = [];
    while (!dead) {
      if (total < 2) break;
      const b0 = byteAt(0), b1 = byteAt(1);
      const fin = (b0 & 0x80) !== 0;
      const op = b0 & 0x0f;
      const rsv1 = (b0 & 0x40) !== 0;
      if (b0 & 0x30) return fail(events, 'bits reservados');
      if (rsv1 && (!deflate || op === 0x0 || (op & 0x8))) return fail(events, 'compressão não negociada');
      const masked = (b1 & 0x80) !== 0;
      if (!masked) return fail(events, 'frame sem máscara');
      const controle = (op & 0x8) !== 0;
      let len = b1 & 0x7f, header = 2;
      if (controle) {
        if (len > MAX_CONTROL) return fail(events, 'controle maior que 125 bytes');
        if (!fin) return fail(events, 'controle fragmentado');
      } else if (len === 126) {
        if (total < 4) break;
        len = (byteAt(2) << 8) | byteAt(3);
        header = 4;
      } else if (len === 127) {
        if (total < 10) break;
        const hi = ((byteAt(2) << 24) | (byteAt(3) << 16) | (byteAt(4) << 8) | byteAt(5)) >>> 0;
        const lo = ((byteAt(6) << 24) | (byteAt(7) << 16) | (byteAt(8) << 8) | byteAt(9)) >>> 0;
        if (hi !== 0 || lo > MAX_MESSAGE) return fail(events, 'mensagem maior que 64 KB');
        len = lo; header = 10;
      }
      if (op === 0x0) {
        if (!fragments) return fail(events, 'continuação sem mensagem');
        if (fragments.size + len > MAX_MESSAGE) return fail(events, 'mensagem maior que 64 KB');
      } else if (op === 0x1 || op === 0x2) {
        if (fragments) return fail(events, 'nova mensagem no meio de uma fragmentada');
        // (comprimida: o limite de 64 KB vale para o texto descomprimido, conferido no inflate)
        if (len > MAX_MESSAGE) return fail(events, 'mensagem maior que 64 KB');
      } else if (op === 0x8 || op === 0x9 || op === 0xA) {
        if (len > MAX_CONTROL) return fail(events, 'controle maior que 125 bytes');
      } else return fail(events, 'opcode desconhecido');

      const need = header + 4 + len;              // cabeçalho + máscara + carga
      if (total < need) break;
      const raw = take(need);
      const mask = raw.subarray(header, header + 4);
      const data = Buffer.allocUnsafe(len);
      for (let i = 0; i < len; i++) data[i] = raw[header + 4 + i] ^ mask[i & 3];

      if (op === 0x8) { dead = true; chunks = []; total = 0; fragments = null; events.push({ type: 'close', data }); break; }
      if (op === 0x9) { events.push({ type: 'ping', data }); continue; }
      if (op === 0xA) { events.push({ type: 'pong', data }); continue; }
      if (op === 0x0) {
        fragments.parts.push(data);
        fragments.size += len;
        if (fin) {
          const parts = fragments.parts;
          const mensagem = parts.length === 1 ? parts[0] : Buffer.concat(parts, fragments.size);
          const opcode = fragments.op, z = fragments.z;
          fragments = null;
          if (!pushMessage(events, opcode, mensagem, z)) return events;
        }
      } else if (fin) {
        if (!pushMessage(events, op, data, rsv1)) return events;
      } else {
        fragments = { op, parts: [data], size: len, z: rsv1 };
      }
    }
    return events;
  }

  function pushMessage(events, opcode, data, z) {
    if (z) {
      try { data = inflate(data); }
      catch (err) { fail(events, err && err.code === 'ERR_BUFFER_TOO_LARGE' ? 'mensagem maior que 64 KB' : 'compressão inválida'); return false; }
    }
    events.push({ type: 'message', opcode, data });
    return true;
  }

  return { feed, get dead() { return dead; } };
}

module.exports = { createParser, frame, textFrame, negotiate, inflate, MAX_MESSAGE, MAX_CONTROL, DEFLATE_MIN };
