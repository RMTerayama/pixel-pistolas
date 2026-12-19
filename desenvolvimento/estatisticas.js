// Estatísticas por nome, guardadas num arquivo JSON fora das versões (.dados/ na raiz do repositório).
// O servidor junta o que aconteceu em cada partida (add) e grava no fim dela (flush). Ao gravar, relê o
// arquivo e soma por cima: duas salas (ou a sala principal e a de teste) não apagam o que a outra gravou.
// Arquivo quebrado não derruba o jogo: ele é renomeado para .corrompido-<data> e a contagem recomeça.
const fs = require('fs');
const path = require('path');

const VERSAO = 1;
const MAX = new Set(['melhorSequencia', 'melhorOnda', 'ultima']);   // guarda o maior, não soma
const MIN = new Set(['desde']);                                      // guarda o menor
const chave = nome => String(nome || '').normalize('NFC').trim().toLocaleLowerCase('pt-BR');
// nomes que colidem com propriedades de todo objeto JS: nunca viram chave (poluiriam Object.prototype)
const RESERVADO = new Set(['__proto__', 'constructor', 'prototype', 'hasownproperty', 'tostring', 'valueof']);
const proprio = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// "Jogador" é o nome de quem não digitou nada: não é uma pessoa
const anonimo = nome => !chave(nome) || RESERVADO.has(chave(nome)) || /^jogador\d*$/.test(chave(nome)) || /^\[bot\]/.test(chave(nome));

// soma "b" em "a" (números somam, MAX/MIN comparam, texto troca, objetos descem; conquistas guardam a primeira data)
function juntar(a, b, pai = '') {
  for (const [k, v] of Object.entries(b || {})) {
    if (v === undefined || v === null || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    const atual = proprio(a, k) ? a[k] : undefined;
    if (typeof v === 'object' && !Array.isArray(v)) {
      a[k] = juntar(atual && typeof atual === 'object' ? atual : {}, v, k);
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      const old = typeof atual === 'number' && Number.isFinite(atual) ? atual : undefined;
      if (old === undefined) a[k] = v;
      else if (MAX.has(k)) a[k] = Math.max(old, v);
      else if (MIN.has(k) || pai === 'conquistas') a[k] = Math.min(old, v);
      else a[k] = old + v;
    } else if (typeof v === 'string') a[k] = v;
  }
  return a;
}

function createStats(file, log = console) {
  let pendente = new Map();        // chave -> delta ainda não gravado
  let cache = null, lido = 0;

  function ler() {
    let texto;
    try { texto = fs.readFileSync(file, 'utf8'); }
    catch (err) { if (err.code === 'ENOENT') return { versao: VERSAO, jogadores: {} }; throw err; }
    try {
      const data = JSON.parse(texto);
      if (!data || typeof data !== 'object' || !data.jogadores || typeof data.jogadores !== 'object') throw new Error('formato');
      return data;
    } catch {
      const salvo = `${file}.corrompido-${Date.now()}`;
      try { fs.renameSync(file, salvo); } catch {}
      log.error?.(`[estatísticas] arquivo ilegível, guardado em ${path.basename(salvo)}; começando do zero`);
      return { versao: VERSAO, jogadores: {} };
    }
  }
  // leitura com cache pelo horário de modificação (o perfil é pedido a cada tela inicial)
  function dados() {
    let m = 0;
    try { m = fs.statSync(file).mtimeMs; } catch {}
    if (!cache || m !== lido) { cache = ler(); lido = m; }
    return cache;
  }

  return {
    file, chave, anonimo,
    // soma um delta ao jogador "nome" (vale até o próximo flush)
    add(nome, delta) {
      if (anonimo(nome)) return;
      const k = chave(nome);
      pendente.set(k, juntar(pendente.get(k) || {}, { ...delta, n: String(nome) }));
    },
    pending: () => pendente.size,
    // grava: relê o arquivo, soma o pendente, escreve num temporário e renomeia (nunca deixa meio arquivo)
    flush() {
      if (!pendente.size) return true;
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const data = ler();
        for (const [k, d] of pendente) data.jogadores[k] = juntar(proprio(data.jogadores, k) ? data.jogadores[k] : {}, d);
        data.versao = VERSAO;
        const tmp = `${file}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify(data));
        fs.renameSync(tmp, file);
        pendente = new Map();
        cache = null;
        return true;
      } catch (err) {
        log.error?.('[estatísticas] não deu para gravar (tento de novo na próxima partida):', err.message);
        return false;
      }
    },
    get(nome) {
      const k = chave(nome), j = dados().jogadores;
      const r = !RESERVADO.has(k) && proprio(j, k) ? j[k] : null;
      return r ? JSON.parse(JSON.stringify(r)) : null;
    },
    all: () => Object.values(dados().jogadores),
    // Hall da Vergonha: as piores marcas (quem tem poucas partidas não entra nas médias)
    hall() {
      const todos = Object.values(dados().jogadores).filter(r => r.n);
      const kd = r => (r.abates || 0) / Math.max(1, r.mortes || 0);
      const acc = r => Math.round(100 * (r.acertos || 0) / Math.max(1, r.tiros || 0));
      const premios = r => Object.values(r.premios || {}).reduce((s, v) => s + v, 0);
      const cat = (t, lista, valor, texto, menor = false) => {
        const ok = lista.filter(r => valor(r) > 0 || menor);
        if (!ok.length) return null;
        ok.sort((a, b) => (menor ? valor(a) - valor(b) : valor(b) - valor(a)) || String(a.n).localeCompare(String(b.n)));
        return { t, top: ok.slice(0, 3).map(r => ({ n: r.n, d: texto(valor(r)) })) };
      };
      const veteranos = todos.filter(r => (r.partidas || 0) >= 3);
      return [
        cat('PENEIRA ETERNA', todos, r => r.mortes || 0, v => `${v} ${v === 1 ? 'morte' : 'mortes'}`),
        cat('LANTERNINHA', todos, r => r.lanterna || 0, v => `${v}× em último`),
        cat('COLECIONADOR DE VEXAMES', todos, premios, v => `${v} ${v === 1 ? 'prêmio' : 'prêmios'} do vexame`),
        cat('PIOR K/D', veteranos, r => Math.round(kd(r) * 100) / 100, v => `K/D ${v.toFixed(2)}`, true),
        cat('MIRA TORTA', todos.filter(r => (r.tiros || 0) >= 100), acc, v => `${v}% de acerto`, true),
        cat('CAMISA DE ZUMBI', todos, r => r.horda?.mortes || 0, v => `${v} ${v === 1 ? 'mordida fatal' : 'mordidas fatais'} na horda`),
      ].filter(Boolean);
    },
  };
}

// pasta .dados na raiz do repositório: sobe a partir desta pasta até achar o salas.js
// (vale para desenvolvimento/ e para .salas/<versão>/). PP_DADOS troca a pasta.
function pastaDados(dir = __dirname) {
  if (process.env.PP_DADOS) return path.resolve(process.env.PP_DADOS);
  for (let d = dir, i = 0; i < 6; i++, d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, 'salas.js')) && fs.existsSync(path.join(d, 'desenvolvimento'))) return path.join(d, '.dados');
    if (path.dirname(d) === d) break;
  }
  return path.join(dir, '.dados');
}

module.exports = { createStats, pastaDados, juntar, chave, anonimo };
