function roomMenu(enter, exit) {
  const el = id => document.getElementById(id);
  const dialog = el('rooms'), nick = el('nickname'), leave = el('leaveRoom');
  let timer, request, busy = false;
  // modo e modificadores da sala nova (definidos em shared.js)
  const G = window.GAME, modeEl = el('roomMode'), modsEl = el('roomMods');
  const mapEl = el('roomMap');
  G.MAPS.forEach((m, i) => mapEl.append(new Option(m.name, i)));
  mapEl.value = String(Math.min(G.MAPS.length - 1, Math.max(0, +localStorage.getItem('pp_map') || 0)));
  mapEl.onchange = () => { localStorage.setItem('pp_map', mapEl.value); if (window.Objetos) Objetos.pressa(G.MAPS[+mapEl.value]); };
  for (const m of G.MODES) modeEl.append(new Option(m.name, m.id));
  for (const m of G.MODS) {
    const label = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox'; box.value = m.id;
    label.append(box, m.name);
    modsEl.append(label);
  }
  const gun=el('startGun'),capacity=el('capacity'),duration=el('duration'),goal=el('goal'),bots=el('bots'),level=el('botLevel');
  for (const l of G.BOT_LEVELS) level.append(new Option(l.name, l.id));
  level.value='normal';
  G.GUNS.forEach((item,i)=>gun.append(new Option(item.name,i)));
  modsEl.addEventListener('change',syncMode);
  function syncMode() {
    const allowed = G.modsFor(modeEl.value);
    el('modeDesc').textContent = G.modeOf(modeEl.value).desc;
    for (const box of modsEl.querySelectorAll('input')) {
      box.disabled = !allowed.includes(box.value);
      if (box.disabled) box.checked = false;
      box.parentElement.classList.toggle('off', box.disabled);
    }
    const def=G.modeOf(modeEl.value);
    gun.disabled=modeEl.disabled || def.id==='corrida' || !!modsEl.querySelector('input[value=faca]:checked');
    if(def.id==='corrida' || modsEl.querySelector('input[value=faca]:checked')) gun.value='0';
    duration.disabled=modeEl.disabled || !def.time;
    goal.disabled=modeEl.disabled || ['corrida','zombie'].includes(def.id);
    bots.disabled=modeEl.disabled;
    level.disabled=modeEl.disabled || !+bots.value;
    if(!def.time) duration.value='0';
    if(['corrida','zombie'].includes(def.id)) goal.value='1';
    if(+goal.value!==1) el('modeDesc').textContent='Meta ajustada para '+Math.ceil(def.limit*goal.value)+' '+def.unit+'.';
    if(!modeEl.disabled) localStorage.setItem('pp_mode', modeEl.value);
  }
  modeEl.value = G.modeOf(localStorage.getItem('pp_mode')).id;
  modeEl.onchange = goal.onchange = bots.onchange = syncMode;
  syncMode();
  const chosenGame = () => ({ mode: modeEl.value, gun:+gun.value, capacity:+capacity.value, time:+duration.value, goal:+goal.value, bots:+bots.value, level:level.value, map: +mapEl.value, mods: [...modsEl.querySelectorAll('input:checked')].map(b => b.value) });
  const modsText = ids => (ids || []).map(id => (G.MODS.find(m => m.id === id) || {}).name).filter(Boolean).join(', ');
  function open(create) {
    clearInterval(timer); request?.abort();
    // o painel de regras foi para o lobby: volta para o "Criar sala", destravado (quem não era admin o via bloqueado)
    if (create && rulesHome && el('rulesPanel').parentElement !== rulesHome) {
      rulesHome.insertBefore(el('rulesPanel'), rulesNext);
      modeEl.disabled = mapEl.disabled = modsEl.disabled = capacity.disabled = false;
      for (const opt of capacity.options) opt.disabled = false;
      syncMode();
    }
    el('roomError').textContent = el('err').textContent = '';
    el('roomTitle').textContent = create ? 'Criar sala' : 'Entrar em sala existente';
    el('createRoom').hidden = !create;
    el('browseRooms').hidden = create;
    if (!dialog.open) {
      nick.value = el('name').value;
      roomHint();
      dialog.showModal();
    }
    if (!create) {
      el('roomList').replaceChildren();
      el('roomCount').textContent = 'Buscando salas…';
      refresh();
      timer = setInterval(refresh, 1500);
    }
    if (!nick.value) nick.focus();
    else if (create) el('roomName').focus();
  }
  async function refresh() {
    if (!dialog.open || el('browseRooms').hidden) return;
    request?.abort();
    const controller = request = new AbortController();
    const list = el('roomList');
    try {
      const res = await fetch('/salas', { cache: 'no-store', signal: controller.signal });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (controller.signal.aborted) return;
      el('roomCount').textContent = data.length ? (data.length === 1 ? '1 sala ativa' : data.length + ' salas ativas') : 'Nenhuma sala com jogadores agora.';
      const old = new Map([...list.children].map(node => [node.dataset.id, node]));
      for (const r of data) {
        let button = old.get(r.id);
        if (!button) {
          button = document.createElement('button');
          button.type = 'button'; button.dataset.id = r.id;
          const title = document.createElement('span'), action = document.createElement('b');
          title.textContent = r.name;
          title.append(document.createElement('small'));
          action.textContent = 'Entrar →';
          button.append(title, action);
          button.onclick = () => select({ mode: 'join', id: r.id });
          list.append(button);
        }
        button.querySelector('small').textContent = r.count + '/' + (r.game.capacity||16) + (r.count === 1 ? ' jogador' : ' jogadores') + ' · ' + (r.mode || 'Todos contra todos') +
          (r.mods && r.mods.length ? ' (' + modsText(r.mods) + ')' : '') + ' · ' + r.map + (r.game.bots ? ' · com bots' : '') + (r.waiting ? ' · Lobby' : r.results ? ' · Votação' : ' · Em jogo');
        old.delete(r.id);
      }
      for (const node of old.values()) node.remove();
    } catch {
      if (!controller.signal.aborted) {
        list.replaceChildren();
        el('roomCount').textContent = 'Sem conexão. Tentando novamente…';
      }
    }
  }
  function select(choice) {
    if (busy) return;
    const name = nick.value.trim();
    if (!name) { el('roomError').textContent = 'Digite seu nome.'; nick.focus(); return; }
    localStorage.setItem('pp_name', name);
    el('roomError').textContent = 'Conectando…';
    busy = true;
    enter(name, choice);
  }
  el('form').onsubmit = e => { e.preventDefault(); open(true); };
  // nome da sala em branco = "Sala de <seu nome>" (quem chega pela primeira vez não precisa inventar um)
  const autoRoom = () => { const n = nick.value.trim(); return n ? ('Sala de ' + n).slice(0, 24) : ''; };
  const roomHint = () => { el('roomName').placeholder = autoRoom() || 'Ex. Turma da tarde'; };
  nick.addEventListener('input', roomHint);
  el('createRoom').onsubmit = e => { e.preventDefault(); select({ mode: 'create', name: el('roomName').value.trim() || autoRoom(), game: chosenGame() }); };
  el('browse').onclick = () => open(false);
  el('refresh').onclick = refresh;
  el('newRoom').onclick = () => open(true);
  el('closeRooms').onclick = () => dialog.close();
  dialog.onclose = () => {
    clearInterval(timer); request?.abort();
    el('name').value = nick.value;
    if (busy) exit();
  };
  el('continueGame').onclick = () => leave.close();
  el('leaveGame').onclick = exit;
  if (sessionStorage.getItem('pp_browse')) {
    sessionStorage.removeItem('pp_browse');
    open(false);
  }
  const rulesHome = el('rulesPanel').parentElement, rulesNext = el('rulesPanel').nextSibling;
  const waiting = el('waiting');
  waiting.oncancel = e => e.preventDefault();
  el('exitLobby').onclick = exit;
  el('launch').onclick = () => NET.send({t:'start',game:chosenGame()});
  el('backLobby').onclick = () => NET.send({t:'returnLobby'});
  el('rulesPanel').addEventListener('change', () => {
    if (waiting.open) NET.send({t:'configure',game:chosenGame()});
  });
  return {
    leave, waiting,
    lobby(m) {
      const admin = m.admin === m.me;
      el('backLobby').hidden = !admin;
      if (!m.waiting) { waiting.close(); return; }
      leave.close();
      el('options').append(el('rulesPanel'));
      el('lobbyName').textContent = m.name;
      el('role').textContent = admin ? '★ ADMIN' : 'LOBBY';
      el('rosterTitle').textContent = 'NA SALA  /  '+m.members.length;
      el('roster').replaceChildren(...m.members.map(p=>{
        const row=document.createElement('div');
        row.style.borderColor=p.color;
        row.textContent=(p.id===m.admin?'★ ':'')+p.name+(p.id===m.me?'  · você':'');
        return row;
      }));
      modeEl.value=m.game.mode; mapEl.value=m.game.map;
      modeEl.disabled=mapEl.disabled=modsEl.disabled=!admin;
      for(const b of modsEl.querySelectorAll('input')) b.checked=m.game.mods.includes(b.value);
      gun.value=m.game.gun||0; goal.value=m.game.goal||1; duration.value=m.game.time||0;
      bots.value=m.game.bots||0; level.value=m.game.level||'normal';
      capacity.disabled=!admin;capacity.value=m.game.capacity||16;
      for(const opt of capacity.options) opt.disabled=+opt.value<m.members.length;
      syncMode();
      el('launch').hidden=!admin;
      el('hint').textContent=!admin ? 'Aguardando o administrador iniciar…' :
        m.game.bots && m.members.length<m.game.bots ? 'Bots ocupam as vagas até '+m.game.bots+' jogadores e saem quando chega gente.' :
        m.members.length===1 && m.game.mode!=='zombie' ? 'Sozinho, você treina com a Faísca até alguém entrar.' : 'Todos entram juntos. Esc abre as preferências.';
      const miniatura = () => Ambiente.preview(el('preview'),m.game.map);
      if (window.Objetos) Objetos.pressa(G.MAPS[m.game.map] || G.MAPS[0], miniatura); else miniatura();
      if(!waiting.open) waiting.showModal();
    },
    error(text) {
      busy = false;
      if (!dialog.open) open(false);
      el('roomError').textContent = text;
      refresh();
    },
    welcome(name) {
      busy = false;
      dialog.close();
      document.title = name + ' · Pixel Pistolas';
      el('currentRoom').textContent = name + ' · Voltar à lista de salas?';
    }
  };
}
