// Estatísticas por nome, guardadas num arquivo JSON fora das versões (.dados/ na raiz do repositório).
// O servidor junta o que aconteceu em cada partida (add) e agenda a gravação (flush): a escrita assíncrona
// espera um pequeno intervalo (debounce) e roda uma por vez, lendo o arquivo e somando o pendente por cima
// para que duas salas (ou a sala principal e a de teste) não apaguem o que a outra gravou. Grava num
// temporário e renomeia por cima (nunca deixa meio arquivo). No desligamento (SIGINT/SIGTERM) há flushSync.
// Arquivo quebrado não derruba o jogo: ele é renomeado para .corrompido-<data> e a contagem recomeça.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

const VERSAO = 1;
const DEBOUNCE_MS = 40;                                               // junta vários pedidos de flush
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

function decodificar(texto) {
  const data = JSON.parse(texto);
  if (!data || typeof data !== 'object' || !data.jogadores || typeof data.jogadores !== 'object') throw new Error('formato');
  return data;
}

function createStats(file, log = console) {
  let pendente = new Map();        // chave -> delta ainda não gravado
  let cache = null, lido = 0;
  let timer = null;                // debounce do flush()
  let writing = null;              // promise da escrita em andamento (uma por vez)
  let loteAtual = null;            // lote retirado de pendente para a escrita em andamento
  let waiters = [];                // promessas de flush() aguardando a gravação
  let geracao = 0;                 // sobe a cada flushSync que grava (invalida rename atrasado)
  let tmpSeq = 0;
  const tmp = () => `${file}.${process.pid}.${++tmpSeq}.tmp`;

  function ler() {
    let texto;
    try { texto = fs.readFileSync(file, 'utf8'); }
    catch (err) { if (err.code === 'ENOENT') return { versao: VERSAO, jogadores: {} }; throw err; }
    try { return decodificar(texto); }
    catch {
      const salvo = `${file}.corrompido-${Date.now()}`;
      try { fs.renameSync(file, salvo); } catch {}
      log.error?.(`[estatísticas] arquivo ilegível, guardado em ${path.basename(salvo)}; começando do zero`);
      return { versao: VERSAO, jogadores: {} };
    }
  }
  async function lerAsync() {
    let texto;
    try { texto = await fsp.readFile(file, 'utf8'); }
    catch (err) { if (err.code === 'ENOENT') return { versao: VERSAO, jogadores: {} }; throw err; }
    try { return decodificar(texto); }
    catch {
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

  function resolverWaiters(ok) {
    const ws = waiters;
    waiters = [];
    for (const r of ws) r(ok);
  }

  async function escrever(lote) {
    const minhaGeracao = geracao;
    const nomeTmp = tmp();
    try {
      await fsp.mkdir(path.dirname(file), { recursive: true });
      const data = await lerAsync();
      for (const [k, d] of lote) data.jogadores[k] = juntar(proprio(data.jogadores, k) ? data.jogadores[k] : {}, d);
      data.versao = VERSAO;
      await fsp.writeFile(nomeTmp, JSON.stringify(data));
      if (minhaGeracao !== geracao) {         // flushSync já gravou por cima deste lote
        try { await fsp.unlink(nomeTmp); } catch {}
        return true;
      }
      // rename síncrono: o trecho entre a checagem e a troca do arquivo não pode ser interrompido por flushSync
      fs.renameSync(nomeTmp, file);
      lote.sincronizado = true;
      cache = null;
      return true;
    } catch (err) {
      try { await fsp.unlink(nomeTmp); } catch {}
      log.error?.('[estatísticas] não deu para gravar (tento de novo na próxima partida):', err.message);
      return false;
    }
  }

  async function ciclo() {
    try {
      while (pendente.size) {
        const lote = pendente;
        pendente = new Map();
        loteAtual = lote;
        writing = escrever(lote);
        const ok = await writing;
        writing = null;
        loteAtual = null;
        if (!ok) {
          if (lote.sincronizado) continue;    // já foi gravado pelo flushSync
          for (const [k, d] of lote) {         // devolve o lote sem perder o que chegou durante a escrita
            const atual = pendente.get(k);
            pendente.set(k, atual ? juntar(atual, d) : d);
          }
          resolverWaiters(false);
          return;
        }
      }
      resolverWaiters(true);
    } catch (err) {
      writing = null;
      loteAtual = null;
      log.error?.('[estatísticas] não deu para gravar (tento de novo na próxima partida):', err && err.message);
      resolverWaiters(false);
    }
  }

  function agendar() {
    if (writing) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; ciclo(); }, DEBOUNCE_MS);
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
    // agenda a gravação (debounce) e devolve uma promessa que resolve true/false quando o pendente foi gravado
    flush() {
      if (!pendente.size && !writing && !timer) return Promise.resolve(true);
      return new Promise(resolve => {
        waiters.push(resolve);
        agendar();
      });
    },
    // Grava o pendente na hora (usar só no desligamento/SIGINT): relê, soma, temporário + rename.
    flushSync() {
      if (timer) { clearTimeout(timer); timer = null; }
      const lote = loteAtual && !loteAtual.sincronizado ? loteAtual : null;
      if (!pendente.size && !lote) { resolverWaiters(true); return true; }
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const data = ler();
        if (lote) for (const [k, d] of lote)
          data.jogadores[k] = juntar(proprio(data.jogadores, k) ? data.jogadores[k] : {}, d);
        for (const [k, d] of pendente)
          data.jogadores[k] = juntar(proprio(data.jogadores, k) ? data.jogadores[k] : {}, d);
        data.versao = VERSAO;
        const nomeTmp = tmp();
        fs.writeFileSync(nomeTmp, JSON.stringify(data));
        fs.renameSync(nomeTmp, file);
        if (lote) lote.sincronizado = true;
        pendente = new Map();
        geracao++;
        cache = null;
        resolverWaiters(true);
        return true;
      } catch (err) {
        log.error?.('[estatísticas] não deu para gravar (tento de novo na próxima partida):', err.message);
        if (!writing) resolverWaiters(false);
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
