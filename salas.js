// node salas.js testar | publicar | iniciar
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fork, execFileSync } = require('node:child_process');
const src = path.join(__dirname, 'desenvolvimento');
const store = path.join(__dirname, '.salas');
const live = path.join(store, 'ativa');
const candidate = path.join(store, 'validada');
fs.mkdirSync(store, { recursive: true });

function digest(dir) {
  const hash = crypto.createHash('sha256');
  for (const name of fs.readdirSync(dir, { recursive: true }).sort()) {
    const file = path.join(dir, name);
    if (fs.statSync(file).isFile()) hash.update(JSON.stringify(name)).update(fs.readFileSync(file));
  }
  return hash.digest('hex');
}
function select(file, id) {
  fs.writeFileSync(file + '.tmp', id);
  fs.renameSync(file + '.tmp', file);
}
function read(file) {
  if (!fs.existsSync(file)) throw Error('Versão ainda não selecionada: ' + path.basename(file));
  const id = fs.readFileSync(file, 'utf8');
  if (!/^[a-f0-9]{64}$/.test(id) || digest(path.join(store, id)) !== id)
    throw Error('Versão inválida ou modificada.');
  return id;
}
function start(id, test) {
  const cwd = path.join(store, id);
  const child = fork(path.join(cwd, 'server.js'), [], {
    cwd, env: { ...process.env, PORT: test ? '37300' : '37310', PP_TEST: test ? '1' : '0', PP_BUILD: id }
  });
  child.once('exit', code => { if (code) process.exitCode = code; });
  return child;
}
function test() {
  const id = digest(src), dir = path.join(store, id);
  if (!fs.existsSync(dir)) fs.cpSync(src, dir, { recursive: true });
  if (digest(dir) !== id) throw Error('Os arquivos mudaram durante a cópia.');
  for (const name of fs.readdirSync(dir, { recursive: true }).filter(n => n.endsWith('.js')))
    execFileSync(process.execPath, ['--check', name], { cwd: dir, stdio: 'inherit' });
  execFileSync(process.execPath, ['--test'], { cwd: dir, stdio: 'inherit' });
  const child = start(id, true);
  child.once('message', async msg => {
    try {
      if (msg !== 'ready') throw Error('Falha ao iniciar sala de teste.');
      const res = await fetch('http://127.0.0.1:37300/', { signal: AbortSignal.timeout(4000) });
      if (!res.ok || !(await res.text()).includes('game.js')) throw Error('Falha ao carregar jogo.');
      select(candidate, id);
      console.log('Teste local pronto. Versão ' + id.slice(0, 10));
    } catch (err) { child.kill(); console.error(err); process.exitCode = 1; }
  });
}
function run() {
  let id = read(live), child = start(id, false);
  fs.watchFile(live, { interval: 500 }, () => {
    const next = read(live);
    if (next === id) return;
    id = next;
    child.once('exit', () => { child = start(id, false); });
    child.kill();
  });
  function monitor() {
    if (child.exitCode !== null) process.exit(child.exitCode || 1);
  }
  setInterval(monitor, 2000);
}
switch (process.argv[2]) {
  case 'testar': test(); break;
  case 'publicar': {
    const id = read(candidate);
    if (digest(src) !== id) throw Error('Há mudanças sem validar. Rode os testes novamente.');
    select(live, id);
    console.log('Versão selecionada para a porta 37310: ' + id.slice(0, 10));
    break;
  }
  case 'iniciar': run(); break;
  default: throw Error('Use testar, iniciar ou publicar.');
}
