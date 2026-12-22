// Conta quantos comandos de desenho o cliente gasta por quadro, em partidas de verdade ligadas ao navegador falso.
//   node ferramentas/medir-desenho.js            tabela de todos os mapas
//   node ferramentas/medir-desenho.js 2 times    um mapa e um modo, com as funções que mais desenham
// Serve para comparar antes e depois de uma mudança; não mede tempo (isso depende do computador e da placa de vídeo).
const G = require('../public/shared');
const { abrir } = require('../navegador-falso');
const createMatch = require('../partida');

const TIPOS = ['fillRect', 'drawImage', 'fillText', 'fill', 'stroke'];

function medir({ map = 0, mode = 'ffa', mods = [], jogadores = 6, quadros = 240, origem = false } = {}) {
  const b = abrir(), sock = {}, game = { mode, map, mods };
  const match = createMatch((s, str) => { if (s === sock) b.receive(str); }, game);
  b.frame(); b.open();
  const me = match.join(JSON.parse(b.socket.sent[0]), sock);
  b.receive({ t: 'welcome', id: me.id, name: me.name, build: 'medida', map, room: { id: 1, name: 'Medida', game } });
  const ps = [me];
  for (let i = 1; i < jogadores; i++) ps.push(match.join({ name: 'J' + i }, {}));
  const passo = i => {
    for (const p of ps) if (p.alive) {
      const bits = [G.B.L, G.B.R, G.B.U, G.B.D][(Math.floor(i / 40) + p.id) % 4] | (i % 20 < 3 ? G.B.FIRE : 0);
      match.receive(p, { t: 'in', c: [[p.ack + 1, bits, (i * 0.02 + p.id) % 6.28]] });
    }
    match.tick(1 / 60, 1e6 + i * 1000 / 60, i % 2 === 0);
    b.frame(1000 / 60);
  };
  for (let i = 0; i < 300; i++) passo(i);              // aquece: prepara mapa e imagens
  const ctx = b.document.getElementById('game').getContext('2d');
  const total = Object.fromEntries(TIPOS.map(t => [t, 0])), quem = new Map();
  for (const t of TIPOS) {
    const antes = ctx[t];
    ctx[t] = (...a) => {
      total[t]++;
      if (origem) {
        const linha = (new Error().stack.split('\n')[2] || '').trim().replace(/^at /, '').replace(/:\d+\)?$/, '').replace('(', '');
        quem.set(t + ' ' + linha, (quem.get(t + ' ' + linha) || 0) + 1);
      }
      return antes(...a);
    };
  }
  for (let i = 300; i < 300 + quadros; i++) passo(i);
  for (const t of TIPOS) total[t] = Math.round(total[t] / quadros);
  return { total, erros: b.errors, quem: [...quem].sort((x, y) => y[1] - x[1]).map(([k, n]) => [k, Math.round(n / quadros)]) };
}

module.exports = { medir };
if (require.main === module) {
  const [, , map, mode] = process.argv, log = console.log;
  console.log = console.warn = console.error = () => {};
  if (map !== undefined) {
    const r = medir({ map: +map, mode: mode || 'ffa', origem: true });
    log(r.total);
    for (const [k, n] of r.quem.slice(0, 15)) log(String(n).padStart(6), k);
  } else {
    log('mapa'.padEnd(14), TIPOS.map(t => t.padStart(10)).join(''));
    G.MAPS.forEach((m, i) => { const r = medir({ map: i }); log(m.name.padEnd(14), TIPOS.map(t => String(r.total[t]).padStart(10)).join('')); });
    const h = medir({ map: 3, mode: 'zombie' });
    log('horda'.padEnd(14), TIPOS.map(t => String(h.total[t]).padStart(10)).join(''));
  }
}
