// Estatísticas por nome: soma, gravação, duas salas gravando no mesmo arquivo, arquivo quebrado
// e o que uma partida de verdade registra (o treino não conta).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const G = require('./public/shared');
const createMatch = require('./partida');
const { createStats, juntar, pastaDados } = require('./estatisticas');

const quieto = { error() {} };
function arquivo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-stats-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'sub', 'estatisticas.json');
}

test('juntar: números somam, recordes guardam o maior, "desde" o menor, conquista a primeira data', () => {
  const a = juntar({}, { n: 'Ana', partidas: 1, melhorSequencia: 5, desde: 200, armas: { FACA: 1 }, conquistas: { x: 50 } });
  juntar(a, { n: 'ANA', partidas: 2, melhorSequencia: 3, desde: 100, armas: { FACA: 2, PISTOLA: 1 }, conquistas: { x: 90, y: 70 } });
  assert.deepEqual(a, { n: 'ANA', partidas: 3, melhorSequencia: 5, desde: 100, armas: { FACA: 3, PISTOLA: 1 }, conquistas: { x: 50, y: 70 } });
});

test('grava e lê de volta (cria a pasta, nome sem diferença de maiúsculas)', async t => {
  const file = arquivo(t);
  const s = createStats(file, quieto);
  assert.equal(s.get('Ana'), null);
  s.add('Ana', { partidas: 1, abates: 4 });
  s.add('ana', { partidas: 1, abates: 1 });
  const gravando = s.flush();
  assert.ok(gravando instanceof Promise, 'flush é assíncrono');
  assert.equal(await gravando, true);
  assert.equal(s.pending(), 0);
  const outra = createStats(file, quieto);
  assert.deepEqual(outra.get('ANA'), { partidas: 2, abates: 5, n: 'ana' });
  assert.ok(!fs.readdirSync(path.dirname(file)).some(f => f.endsWith('.tmp')), 'sem temporário largado');
});

test('duas salas no mesmo arquivo: uma não apaga o que a outra gravou', async t => {
  const file = arquivo(t);
  const a = createStats(file, quieto), b = createStats(file, quieto);
  a.get('X');                              // "a" já leu o arquivo vazio antes de "b" gravar
  b.add('Bia', { partidas: 1 }); await b.flush();
  a.add('Bia', { partidas: 1, vitorias: 1 }); a.add('Caio', { partidas: 1 }); await a.flush();
  const c = createStats(file, quieto);
  assert.deepEqual([c.get('Bia').partidas, c.get('Bia').vitorias, c.get('Caio').partidas], [2, 1, 1]);
  assert.equal(a.get('Bia').partidas, 2, 'o cache relê depois de gravar');
});

test('arquivo quebrado: guarda uma cópia .corrompido e recomeça sem derrubar nada', async t => {
  const file = arquivo(t);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{"jogadores": {"ana": {"partidas": 3');
  const erros = [];
  const s = createStats(file, { error: m => erros.push(m) });
  assert.equal(s.get('Ana'), null);
  assert.equal(erros.length, 1);
  assert.ok(fs.readdirSync(path.dirname(file)).some(f => f.startsWith('estatisticas.json.corrompido-')));
  s.add('Ana', { partidas: 1 }); await s.flush();
  assert.equal(createStats(file, quieto).get('Ana').partidas, 1);
  // JSON válido mas no formato errado também
  fs.writeFileSync(file, '[1,2,3]');
  assert.equal(createStats(file, quieto).get('Ana'), null);
});

test('arquivo quebrado na gravação assíncrona: renomeia .corrompido e grava por cima', async t => {
  const file = arquivo(t);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, 'isto não é json');
  const erros = [];
  const s = createStats(file, { error: m => erros.push(m) });   // sem get() antes: a leitura é a do flush
  s.add('Ana', { partidas: 1 });
  assert.equal(await s.flush(), true);
  assert.equal(erros.length, 1);
  assert.ok(fs.readdirSync(path.dirname(file)).some(f => f.startsWith('estatisticas.json.corrompido-')));
  assert.equal(createStats(file, quieto).get('Ana').partidas, 1);
  assert.ok(!fs.readdirSync(path.dirname(file)).some(f => f.endsWith('.tmp')));
});

test('flush assíncrono: debounce junta pedidos e serializa uma escrita por vez (tmp + rename)', async t => {
  const file = arquivo(t);
  const s = createStats(file, quieto);
  const origWrite = fs.promises.writeFile, origRenameSync = fs.renameSync;
  let escritas = 0, renomeacoes = 0, ativas = 0, maxAtivas = 0;
  let avisarSegunda;
  const segundaComecou = new Promise(r => { avisarSegunda = r; });
  fs.promises.writeFile = async (...args) => {
    escritas++; ativas++; maxAtivas = Math.max(maxAtivas, ativas);
    if (escritas === 2) avisarSegunda();
    try { await new Promise(r => setTimeout(r, 20)); return await origWrite.apply(fs.promises, args); }
    finally { ativas--; }
  };
  fs.renameSync = (...args) => { renomeacoes++; return origRenameSync.apply(fs, args); };
  t.after(() => { fs.promises.writeFile = origWrite; fs.renameSync = origRenameSync; });
  s.add('Ana', { partidas: 1 });
  const p1 = s.flush();
  s.add('Bia', { partidas: 1 });
  const p2 = s.flush();
  s.add('Caio', { partidas: 1 });
  const p3 = s.flush();
  assert.deepEqual(await Promise.all([p1, p2, p3]), [true, true, true]);
  assert.equal(escritas, 1, 'três flushes em rajada viram uma gravação');
  assert.equal(renomeacoes, 1, 'grava em tmp e renomeia');
  // add durante uma escrita em andamento: a próxima espera e roda sozinha
  s.add('Dora', { partidas: 1 });
  const p4 = s.flush();
  await segundaComecou;
  s.add('Eva', { partidas: 1 });
  const p5 = s.flush();
  assert.deepEqual(await Promise.all([p4, p5]), [true, true]);
  assert.equal(escritas, 3, 'Dora e Eva em duas gravações, depois da primeira');
  assert.equal(maxAtivas, 1, 'nunca duas escritas ao mesmo tempo');
  const lido = createStats(file, quieto);
  for (const n of ['Ana', 'Bia', 'Caio', 'Dora', 'Eva']) assert.equal(lido.get(n).partidas, 1, n);
  assert.ok(!fs.readdirSync(path.dirname(file)).some(f => f.endsWith('.tmp')), 'sem temporário largado');
});

test('flushSync grava na hora no desligamento e conclui o flush pendente', async t => {
  const file = arquivo(t);
  const s = createStats(file, quieto);
  s.add('Ana', { partidas: 2 });
  const pendente = s.flush();               // agenda pelo debounce
  assert.equal(s.flushSync(), true);
  assert.equal(s.pending(), 0);
  assert.equal(await pendente, true);
  const lido = createStats(file, quieto);
  assert.deepEqual(lido.get('Ana'), { partidas: 2, n: 'Ana' });
  assert.ok(!fs.readdirSync(path.dirname(file)).some(f => f.endsWith('.tmp')), 'sem temporário largado');
});

test('não grava "Jogador" (sem nome) nem bots; falha de disco não perde o pendente', async t => {
  const file = arquivo(t);
  const s = createStats(file, quieto);
  s.add('Jogador', { partidas: 1 }); s.add('Jogador3', { partidas: 1 }); s.add('[BOT] Faísca', { partidas: 1 }); s.add('  ', { partidas: 1 });
  assert.equal(s.pending(), 0);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(file);                      // "arquivo" que é pasta: ler e gravar falham
  s.add('Ana', { partidas: 1 });
  assert.equal(await s.flush(), false);
  assert.equal(s.pending(), 1, 'tenta de novo na próxima');
});

test('pasta .dados: na raiz do repositório (de desenvolvimento/ e de .salas/<versão>/); PP_DADOS troca', () => {
  // os testes rodam em desenvolvimento/ e também na cópia .salas/<versão>/ (node salas.js testar)
  let raiz = __dirname;
  while (!fs.existsSync(path.join(raiz, 'salas.js'))) raiz = path.dirname(raiz);
  assert.equal(pastaDados(__dirname), path.join(raiz, '.dados'));
  assert.equal(pastaDados(path.join(raiz, '.salas', 'abc123')), path.join(raiz, '.dados'));
  process.env.PP_DADOS = '/tmp/outro';
  try { assert.equal(pastaDados(__dirname), path.resolve('/tmp/outro')); } finally { delete process.env.PP_DADOS; }
});

test('Hall da Vergonha: piores marcas, médias só com 3 partidas ou mais', async t => {
  const s = createStats(arquivo(t), quieto);
  s.add('Ana', { partidas: 5, abates: 2, mortes: 20, tiros: 300, acertos: 30, lanterna: 2, premios: { 'PENEIRA DE CHUMBO': 3 } });
  s.add('Bia', { partidas: 5, abates: 30, mortes: 5, tiros: 200, acertos: 120 });
  s.add('Caio', { partidas: 1, abates: 0, mortes: 1 });
  await s.flush();
  const hall = Object.fromEntries(s.hall().map(c => [c.t, c.top]));
  assert.equal(hall['PENEIRA ETERNA'][0].n, 'Ana');
  assert.equal(hall['PIOR K/D'][0].n, 'Ana');
  assert.ok(!hall['PIOR K/D'].some(r => r.n === 'Caio'), 'Caio tem 1 partida só');
  assert.equal(hall['MIRA TORTA'][0].d, '10% de acerto');
  assert.equal(hall['LANTERNINHA'][0].d, '2× em último');
  assert.equal(hall['COLECIONADOR DE VEXAMES'][0].n, 'Ana');
});

// ---------- partidas de verdade ----------
function espiao() {
  const adds = []; let flushes = 0;
  return { adds, get flushes() { return flushes; }, add: (n, d) => adds.push([n, JSON.parse(JSON.stringify(d))]), flush: () => { flushes++; return true; } };
}

test('fim de partida grava partida, vitória, abates por arma, prêmio e lanterna de cada um', () => {
  const stats = espiao();
  const match = createMatch(() => {}, { map: 0, mode: 'ffa' }, { stats });
  const [a, b, c] = ['Ana', 'Bia', 'Caio'].map((n, id) => match.join({ name: n }, { id }));
  match.tick(1 / 60, Date.now());
  // facada de verdade: Ana colada na Bia, Bia com 1 de vida
  let spot;
  for (let y = 2; y < G.MAP_H - 2 && !spot; y++) for (let x = 2; x < G.MAP_W - 3 && !spot; x++) {
    const px = x * G.TILE + 8, py = y * G.TILE + 8;
    if (!G.boxHitsWall(px, py, 8) && !G.boxHitsWall(px + 14, py, 8)) spot = [px, py];
  }
  Object.assign(a, { x: spot[0], y: spot[1], a: 0, spawnProt: 0, idle: false, knife: 0 });
  Object.assign(b, { x: spot[0] + 14, y: spot[1], spawnProt: 0, idle: false, hp: 1 });
  match.receive(a, { t: 'in', c: [[a.ack + 1, G.B.KNIFE, 0]] });
  match.tick(1 / 60, Date.now());
  assert.equal(b.alive, false, 'a facada abateu');
  assert.deepEqual(a.armas, { FACA: 1 });
  Object.assign(a, { kills: 5, shots: 40, hits: 20, best: 4 });
  Object.assign(c, { deaths: 2, idle: false });
  b.idle = false;
  match.tick(G.MODES[0].time + 1, Date.now());            // acaba pelo tempo
  assert.ok(stats.flushes >= 1);
  const by = Object.fromEntries(stats.adds.filter(([, d]) => 'partidas' in d).map(([n, d]) => [n, d]));
  assert.deepEqual(Object.keys(by).sort(), ['Ana', 'Bia', 'Caio']);
  assert.equal(by.Ana.partidas, 1);
  assert.equal(by.Ana.vitorias, 1);
  assert.deepEqual([by.Ana.abates, by.Ana.tiros, by.Ana.acertos, by.Ana.melhorSequencia], [5, 40, 20, 4]);
  assert.deepEqual(by.Ana.armas, { FACA: 1 });
  assert.deepEqual(by.Ana.modos, { ffa: 1 });
  assert.equal(by.Bia.vitorias, 0);
  assert.equal(by.Caio.premios['PENEIRA DE CHUMBO'], 1, 'Caio morreu mais');
  assert.equal(by.Ana.premios['FACA DE PAU'], 1);
  assert.equal(by.Caio.lanterna, 1, 'último de 3 no todos contra todos');
  assert.equal(by.Ana.lanterna, 0);
  assert.ok(by.Ana.desde > 0 && by.Ana.ultima >= by.Ana.desde);
});

test('times: empate não dá vitória a ninguém; treino com a Faísca não grava nada', () => {
  const stats = espiao();
  const times = createMatch(() => {}, { map: 0, mode: 'times' }, { stats });
  for (const [i, n] of ['Ana', 'Bia'].entries()) times.join({ name: n }, { id: i }).idle = false;
  times.tick(1 / 60, Date.now());
  times.tick(G.modeOf('times').time + 1, Date.now());
  const fim = stats.adds.filter(([, d]) => 'partidas' in d);
  assert.equal(fim.length, 2);
  assert.ok(fim.every(([, d]) => d.vitorias === 0 && d.lanterna === 0));

  const treino = espiao();
  const solo = createMatch(() => {}, { map: 0, mode: 'ffa' }, { stats: treino });
  solo.join({ name: 'Ana' }, { id: 0 });
  for (let i = 0; i < 5; i++) solo.tick(120, Date.now());
  assert.equal(treino.adds.length, 0);
  assert.equal(treino.flushes, 0);
});

test('sem estatísticas (testes, padrão) a partida termina normalmente', () => {
  let state;
  const match = createMatch((s, str) => { state = JSON.parse(str); }, { map: 0 });
  match.join({ name: 'A' }, { id: 0 }); match.join({ name: 'B' }, { id: 1 });
  match.tick(1 / 60, Date.now());
  match.tick(G.MODES[0].time + 1, Date.now());
  assert.ok(state.res);
  assert.ok(state.res.awards.every(a => !('who' in a)), 'a lista de premiados não vai para o cliente');
});

test('quem entrou e ficou parado até o fim não leva a partida nem a lanterna', () => {
  const stats = espiao();
  const match = createMatch(() => {}, { map: 0, mode: 'ffa' }, { stats });
  const [a, b, c] = ['Ana', 'Bia', 'Caio'].map((n, id) => match.join({ name: n }, { id }));
  match.tick(1 / 60, Date.now());
  Object.assign(a, { idle: false, kills: 2 }); Object.assign(b, { idle: false, kills: 1 });   // Caio nunca apertou nada
  match.tick(G.MODES[0].time + 1, Date.now());
  const fim = stats.adds.filter(([, d]) => 'partidas' in d).map(([n]) => n).sort();
  assert.deepEqual(fim, ['Ana', 'Bia']);
});
