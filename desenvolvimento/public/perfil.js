// Pixel Pistolas — perfil na tela inicial e Hall da Vergonha.
// Lê /estatisticas?nome=... (estatisticas.js no servidor): as marcas de quem joga com esse nome
// (o treino com a Faísca não conta) e as piores marcas da sala. Exposto em window.Perfil.
(function () {
  const $ = id => document.getElementById(id);
  const box = $('perfil'), dlg = $('vergonha'), nameEl = $('name');
  if (!box) return;
  let timer = 0, data = null, pedido = 0;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => (Number.isFinite(v) ? v : 0);
  // emblema HD-2D (hud.js) como imagem; vazio se não houver canvas de verdade
  const img = (key, kind, cls = 'badge') => {
    const src = window.Hud && Hud.badgeUrl ? Hud.badgeUrl(key, kind) : '';
    return src ? `<img class="${cls}" alt="" src="${src}">` : '';
  };

  async function load(nome) {
    const meu = ++pedido;
    nome = String(nome || '').trim();
    let d = null;
    try {
      const r = await fetch('/estatisticas?nome=' + encodeURIComponent(nome), { cache: 'no-store' });
      d = await r.json();
    } catch { d = null; }
    if (meu !== pedido) return;            // chegou a resposta de um nome antigo
    data = d && typeof d === 'object' && !Array.isArray(d) ? d : null;
    render(nome);
  }

  function favorites(obj, n = 3) {
    return Object.entries(obj || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
  }

  function render(nome) {
    const eu = data?.eu;
    let html = '<h2>SEU PERFIL</h2>';
    if (!nome) html += '<p class="vazio">Digite seu nome para ver suas estatísticas.</p>';
    else if (!eu || (!eu.partidas && !eu.horda?.partidas)) html += `<p class="vazio">Nenhuma partida de <b>${esc(nome)}</b> ainda. O treino com a Faísca não conta.</p>`;
    else {
      const p = num(eu.partidas), v = num(eu.vitorias), k = num(eu.abates), m = num(eu.mortes);
      const kd = (k / Math.max(1, m)).toFixed(2), acc = Math.round(100 * num(eu.acertos) / Math.max(1, num(eu.tiros)));
      if (p) html += `<div class="pgrid">
        <span><i>PARTIDAS</i>${p}</span><span><i>VITÓRIAS</i>${v} <small>${Math.round(100 * v / Math.max(1, p))}%</small></span>
        <span><i>K/D</i>${kd}</span><span><i>ABATES</i>${k}</span><span><i>MORTES</i>${m}</span>
        <span><i>SEQUÊNCIA</i>${num(eu.melhorSequencia)}</span><span><i>PONTARIA</i>${acc}%</span>
        <span><i>LANTERNA</i>${num(eu.lanterna)}</span></div>`;
      const armas = favorites(eu.armas);
      if (armas.length) html += `<p><i>ARMAS</i> ${armas.map(([a, n]) => `${esc(a)} <b>${n}</b>`).join(' · ')}</p>`;
      const premios = favorites(eu.premios, 6);
      if (premios.length) html += `<p><i>VEXAMES</i> ${premios.map(([a, n]) => `${img(a, 'vexame')}${esc(a)} <b>×${n}</b>`).join(' · ')}</p>`;
      const h = eu.horda;
      if (h?.partidas) html += `<p><i>HORDA</i> ${num(h.partidas)} ${h.partidas === 1 ? 'partida' : 'partidas'} · ${num(h.vitorias)} ${h.vitorias === 1 ? 'vitória' : 'vitórias'} · ${num(h.zumbis)} zumbis · melhor onda <b>${num(h.melhorOnda)}</b></p>`;
    }
    // conquistas: as ganhas em dourado (com a data), as outras apagadas
    const lista = window.GAME?.CONQUISTAS || [];
    if (nome && lista.length) {
      const tem = eu?.conquistas || {};
      const n = lista.filter(c => tem[c.id]).length;
      // cartões com o emblema grande; barra de progresso dourada em cima
      html += `<p><i>CONQUISTAS</i> <b>${num(n)}/${lista.length}</b></p><span class="cbar"><span style="width:${Math.round(100 * n / lista.length)}%"></span></span><div class="conqs">` + lista.map(c => {
        const quando = tem[c.id] ? new Date(tem[c.id]).toLocaleDateString('pt-BR') : '';
        return `<span class="${quando ? 'ok' : ''}" title="${esc(c.d)}${quando ? ' • ' + quando : ''}">${img(c.id, quando ? 'ouro' : 'apagado', '')}<b>${esc(c.n)}</b><small>${quando || 'bloqueada'}</small></span>`;
      }).join('') + '</div>';
    }
    html += '<button type="button" class="secondary" id="hallBtn">HALL DA VERGONHA</button>';
    box.innerHTML = html;
    const btn = box.querySelector('#hallBtn');
    if (btn) btn.onclick = hall;
  }

  function hall() {
    const list = $('hallList');
    if (!dlg || !list) return;
    const cats = data?.vergonha || [];
    // um cartão por categoria: emblema grande, título e o pódio (1º ouro, 2º prata, 3º cobre)
    list.innerHTML = cats.length ? cats.map(c => `<section><h3>${img(c.t, 'vexame')}${esc(c.t)}</h3><ol>${c.top.map((r, i) =>
      `<li class="r${i + 1}"><em>${i + 1}</em><b>${esc(r.n)}</b> <span>${esc(r.d)}</span></li>`).join('')}</ol></section>`).join('')
      : '<p>Ninguém passou vergonha ainda. Jogue umas partidas (o treino não conta).</p>';
    if (!dlg.open) dlg.showModal?.();
  }
  const close = $('closeHall');
  if (close && dlg) close.onclick = () => dlg.close();

  if (nameEl) nameEl.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => load(nameEl.value), 350);
  });
  // o game.js preenche o nome salvo depois que este arquivo carrega
  setTimeout(() => load(nameEl ? nameEl.value : ''), 0);
  window.Perfil = Object.assign(window.Perfil || {}, { load, render, hall, get data() { return data; } });
})();
