// Navegador falso para testar o cliente (public/*.js) no Node, sem dependências.
// Carrega os scripts na ordem do index.html dentro de um contexto vm com DOM, canvas,
// áudio e WebSocket de mentira. Os desenhos não produzem imagem: o objetivo é pegar
// erros de JavaScript (variável que não existe, campo novo que quebra um handler...).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PUBLIC = path.join(__dirname, 'public');
const noop = () => {};

// canvas 2D: guarda propriedades; qualquer método desconhecido vira no-op
function fakeContext(canvas) {
  const store = { canvas, globalAlpha: 1, lineWidth: 1, font: '10px monospace' };
  const special = {
    fillText: (s, ...rest) => {   // guarda os textos desenhados para os testes (HUD, feed, placar)
      const t = (canvas.texts ||= []); t.push(String(s));
      if (t.length > 1200) t.shift();
    },
    measureText: s => ({ width: String(s).length * 5 }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createPattern: () => ({}),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w * h * 4)) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(0, w * h * 4)) }),
    isPointInPath: () => false,
    getLineDash: () => [],
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  };
  return new Proxy(store, {
    get: (t, k) => (k in t ? t[k] : k in special ? special[k] : typeof k === 'symbol' ? undefined : noop),
    set: (t, k, v) => { t[k] = v; return true; },
  });
}

// objeto "qualquer coisa" para a API de áudio: toda propriedade e chamada devolve outro igual
function anything() {
  const f = function () {};
  const p = new Proxy(f, {
    get: (t, k) => {
      if (k === 'then' || typeof k === 'symbol') return k === Symbol.toPrimitive ? () => 0 : undefined;
      if (k === 'currentTime') return 0;
      if (k === 'sampleRate') return 44100;
      if (k === 'state') return 'running';
      if (k === 'getChannelData') return () => new Float32Array(64);
      if (k in t) return t[k];
      return p;
    },
    set: (t, k, v) => { t[k] = v; return true; },
    apply: () => p,
    construct: () => p,
  });
  return p;
}

class FakeElement {
  constructor(doc, tag = 'div', id = '') {
    Object.assign(this, {
      ownerDocument: doc, tagName: tag.toUpperCase(), id, style: {}, dataset: {}, children: [],
      value: '', checked: false, disabled: false, hidden: false, open: false, textContent: '', _html: '',
      width: 300, height: 150, options: [], selectedIndex: 0, type: '', listeners: {}, parentElement: null,
    });
    const set = new Set();
    this.classList = { add: c => set.add(c), remove: c => set.delete(c), contains: c => set.has(c), toggle: (c, on) => ((on ?? !set.has(c)) ? set.add(c) : set.delete(c)) };
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener() {}
  dispatch(type, ev = {}) { for (const fn of this.listeners[type] || []) fn({ type, target: this, preventDefault: noop, stopPropagation: noop, ...ev }); if (this['on' + type]) this['on' + type]({ type, target: this, preventDefault: noop }); }
  append(...xs) { for (const x of xs) if (x && typeof x === 'object') { x.parentElement = this; this.children.push(x); if (x.tagName === 'OPTION') this.options.push(x); } }
  appendChild(x) { this.append(x); return x; }
  prepend(...xs) { this.append(...xs); }
  replaceChildren(...xs) { this.children = []; this.options = []; this.append(...xs); }
  remove() {}
  before() {} after() {}
  // innerHTML vira filhos simples (sem aninhar) para querySelector achar botões etc.
  get innerHTML() { return this._html; }
  set innerHTML(h) {
    this._html = String(h); this.children = [];
    for (const m of this._html.matchAll(/<(\w+)([^>]*)>/g)) {
      const el = new FakeElement(this.ownerDocument, m[1]);
      const cls = /class="([^"]+)"/.exec(m[2]); if (cls) cls[1].split(/\s+/).forEach(c => el.classList.add(c));
      const id = /id="([^"]+)"/.exec(m[2]); if (id) el.id = id[1];
      const ty = /type="([^"]+)"/.exec(m[2]); if (ty) el.type = ty[1];
      this.append(el);
    }
  }
  all() { return this.children.flatMap(c => [c, ...c.all()]); }
  matches(sel) {
    return String(sel).split(',').some(one => {
      const s = one.trim().split(/\s+/).pop();
      const tag = /^[a-zA-Z]+/.exec(s), cls = [...s.matchAll(/\.([\w-]+)/g)].map(m => m[1]), id = /#([\w-]+)/.exec(s);
      return (!tag || this.tagName === tag[0].toUpperCase()) && cls.every(c => this.classList.contains(c)) && (!id || this.id === id[1]);
    });
  }
  querySelector(sel) { return this.all().find(e => e.matches(sel)) || null; }
  querySelectorAll(sel) { return this.all().filter(e => e.matches(sel)); }
  closest(sel) { for (let e = this; e; e = e.parentElement) if (e.matches && e.matches(sel)) return e; return null; }
  getContext() { return (this._ctx ||= fakeContext(this)); }
  getBoundingClientRect() { return { left: 0, top: 0, right: 1280, bottom: 768, width: 1280, height: 768, x: 0, y: 0 }; }
  showModal() { this.open = true; }
  show() { this.open = true; }
  close() { this.open = false; this.dispatch('close'); }
  focus() {} blur() {} click() { this.dispatch('click'); } select() {}
  setAttribute(k, v) { this[k] = v; } getAttribute(k) { return this[k] ?? null; } removeAttribute(k) { delete this[k]; }
  requestFullscreen() { return Promise.resolve(); }
  toDataURL() { return 'data:,'; }
  scrollIntoView() {}
  get firstChild() { return this.children[0] || null; }
}

function fakeDocument(html) {
  const doc = { listeners: {}, hidden: false, readyState: 'complete', title: '', fullscreenElement: null, visibilityState: 'visible' };
  const byId = new Map();
  // ids e tags do index.html: getElementById devolve sempre o mesmo elemento
  for (const m of html.matchAll(/<(\w+)([^>]*?)\sid="([^"]+)"([^>]*)>/g)) {
    const el = new FakeElement(doc, m[1], m[3]);
    const type = /type="([^"]+)"/.exec(m[2] + m[4]); if (type) el.type = type[1];
    if (/\bhidden\b/.test(m[2] + m[4])) el.hidden = true;
    byId.set(m[3], el);
  }
  doc.getElementById = id => { if (!byId.has(id)) byId.set(id, new FakeElement(doc, 'div', id)); return byId.get(id); };
  doc.createElement = tag => new FakeElement(doc, tag);
  doc.querySelector = sel => {
    if (/dialog\[open\]/.test(sel)) return [...byId.values()].find(e => e.tagName === 'DIALOG' && e.open) || null;
    const id = /^#([\w-]+)/.exec(sel); if (id) return byId.get(id[1]) || null;
    return null;
  };
  doc.querySelectorAll = () => [];
  doc.addEventListener = (t, fn) => { (doc.listeners[t] ||= []).push(fn); };
  doc.removeEventListener = noop;
  doc.body = new FakeElement(doc, 'body'); doc.documentElement = new FakeElement(doc, 'html');
  doc.exitFullscreen = () => Promise.resolve();
  doc.fonts = { ready: Promise.resolve(), load: () => Promise.resolve() };
  doc.byId = byId;
  return doc;
}

function storage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear(), get length() { return m.size; } };
}

// Abre o "navegador": carrega os scripts e devolve controles para o teste.
// fetch: troca o fetch falso (padrão: tudo responde [])
function abrir({ autojoin = 'Teste', room = null, fetch = null } = {}) {
  const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
  const document = fakeDocument(html);
  const listeners = {}, sockets = [], errors = [], timers = [];
  let audioContexts = 0, raf = null, now = 0;
  const session = storage(), local = storage();
  if (autojoin) session.setItem('pp_autojoin', autojoin);
  if (room) session.setItem('pp_room', JSON.stringify(room));

  class FakeWebSocket {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; sockets.push(this); }
    send(s) { this.sent.push(s); const m = JSON.parse(s); if (m.t === 'err') errors.push(m.msg); }
    close() { this.readyState = 3; }
  }
  const win = {
    document, localStorage: local, sessionStorage: session, console,
    location: { host: '127.0.0.1:37300', hostname: '127.0.0.1', protocol: 'http:', search: '', hash: '', href: 'http://127.0.0.1:37300/', reload: noop },
    navigator: { userAgent: 'node', language: 'pt-BR', clipboard: { writeText: () => Promise.resolve() } },
    screen: { width: 1280, height: 768, orientation: { lock: () => Promise.resolve() } },
    innerWidth: 1280, innerHeight: 768, devicePixelRatio: 1,
    performance: { now: () => now },
    crypto: globalThis.crypto,
    AudioContext: function () { audioContexts++; return anything(); },
    WebSocket: FakeWebSocket,
    Option: function (text, value) { const o = new FakeElement(document, 'option'); o.text = o.textContent = text; o.value = String(value); return o; },
    AbortController,
    fetch: fetch || (() => Promise.resolve({ ok: true, json: () => Promise.resolve([]) })),
    requestAnimationFrame: fn => { raf = fn; return 1; },
    cancelAnimationFrame: noop,
    setTimeout: (fn, ms = 0) => { timers.push({ at: now + ms, fn }); return timers.length; },
    clearTimeout: noop,
    setInterval: () => 0, clearInterval: noop,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
    removeEventListener: noop,
    Image: function () { return new FakeElement(document, 'img'); },
    Math, JSON, Date, Map, Set, Array, Object, Number, String, Promise, Symbol, Error, Float32Array, Uint8Array, Uint8ClampedArray, Int16Array,
  };
  win.window = win; win.self = win; win.globalThis = win;
  const context = vm.createContext(win);
  for (const src of scripts) vm.runInContext(fs.readFileSync(path.join(PUBLIC, src), 'utf8'), context, { filename: src });

  const fire = (t, ev = {}) => { for (const fn of listeners[t] || []) fn({ type: t, preventDefault: noop, stopPropagation: noop, ...ev }); };
  const runTimers = () => { for (let i = 0; i < timers.length; i++) if (timers[i] && timers[i].at <= now) { const t = timers[i]; timers[i] = null; t.fn(); } };
  return {
    window: win, document, sockets, errors,
    get audioContexts() { return audioContexts; },
    get socket() { return sockets.at(-1); },
    // avança o relógio e roda timers e um quadro de desenho
    frame(ms = 16) { now += ms; runTimers(); const fn = raf; raf = null; if (fn) fn(now); },
    tick(ms) { now += ms; runTimers(); },
    open() { const ws = sockets.at(-1); ws.readyState = 1; ws.onopen && ws.onopen(); },
    receive(msg) { const ws = sockets.at(-1); ws.onmessage({ data: typeof msg === 'string' ? msg : JSON.stringify(msg) }); },
    key(code, type = 'keydown') { fire(type, { code, key: code, repeat: false }); },
    mouse(type, ev = {}) { fire(type, { button: 0, clientX: 640, clientY: 384, ...ev }); },
    fire,
    eval: code => vm.runInContext(code, context),   // lê variáveis globais (const/let não viram window.x)
  };
}

module.exports = { abrir };
