const { randomUUID } = require('node:crypto');
const createMatch = require('./partida');
const MAX_SALAS_POR_IP = 4;

class Lobby {
  // opts.stats: estatísticas por nome, repassadas a cada partida
  constructor(send, opts = {}) {
    this.send = send;
    this.opts = { stats: opts.stats || null };
    this.rooms = new Map();
  }

  list() {
    return Array.from(this.rooms.values(), room => ({
      id: room.id, name: room.name, game: room.match.game, ...room.match.info(), waiting: room.waiting
    })).filter(r => r.count > 0);
  }

  join(msg, sock, ip = '') {
    // Clientes da versão anterior voltam juntos à sala Principal após a atualização.
    const request = msg.room ?? { mode: 'resume', name: 'Principal' };
    let room = this.rooms.get(request.id);
    if (request.mode === 'join') {
      if (!room) return { error: 'Essa sala fechou. Escolha outra sala.' };
    } else if (request.mode === 'create' || request.mode === 'resume') {
      const name = (typeof request.name === 'string' ? request.name : '').normalize('NFC').trim().replace(/\s+/g, ' ');
      if (!/^[\p{L}\p{N} _.-]{1,24}$/u.test(name))
        return { error: 'Use de 1 a 24 letras, números, espaços, pontos, traços ou _.' };
      const key = name.toLocaleLowerCase('pt-BR');
      room = [...this.rooms.values()].find(r => r.key === key);
      if (room && request.mode === 'create') return { error: 'Esse nome já está em uso. Escolha outro ou entre na sala existente.' };
      if (!room) {
        if (ip && [...this.rooms.values()].filter(r => r.createdBy === ip).length >= MAX_SALAS_POR_IP)
          return { error: `Este computador já tem ${MAX_SALAS_POR_IP} salas abertas. Feche uma sala antes de criar outra.` };
        room = { id: randomUUID(), key, name, waiting: true, members: new Set(), createdBy: ip || null, match: createMatch(this.send, request.game, this.opts) };
        this.rooms.set(room.id, room);
      }
    } else return { error: 'Selecione uma sala.' };
    if (room.members.size >= (room.match.game.capacity || 16) &&
        ![...room.members].some(s=>s.player.token && s.player.token===msg.token))
      return {error:'A sala está cheia.'};
    const player = room.match.join(msg, sock);
    const session = { room, player, msg };
    for (const old of room.members) {
      if (!player.token || player.token !== old.player.token) continue;
      room.members.delete(old);
      if (room.admin === old) room.admin = session;
    }
    room.members.add(session);
    room.admin ??= session;
    room.until = 0;
    return session;
  }

  sync(room) {
    const members = [...room.members].map(({player:p}) => ({id:p.id,name:p.name,color:p.color}));
    const data = {t:'lobby', waiting:room.waiting, members, admin:room.admin?.player.id,
      game:room.match.game, name:room.name};
    for (const {player} of room.members) this.send(player.sock,JSON.stringify({ ...data, me:player.id }));
  }

  receive(session,msg) {
    const {room,player} = session;
    if (!room.members.has(session)) return;
    if (msg.t === 'quit') { this.leave(session); player.sock.end(); return; }
    if (session === room.admin && ['returnLobby', 'configure', 'start'].includes(msg.t)) {
      // cada "configure" recria a partida inteira: no máximo um a cada 150 ms; o que chega antes espera
      // e só o último vale (quem clica rápido em duas opções não perde a segunda)
      const now = Date.now(), wait = 150 - (now - (session.lastCmd || 0));
      clearTimeout(session.cmdTimer);
      if (wait > 0 && msg.t === 'configure') { session.cmdTimer = setTimeout(() => this.receive(session, msg), wait); return; }
      session.lastCmd = now;
      if (msg.t === 'returnLobby' && !room.waiting) {
        room.waiting = true;
        room.until = 0;
        this.sync(room);
        return;
      }
      if (room.waiting && (msg.t === 'configure' || msg.t === 'start')) {
        const match = createMatch(this.send,msg.game || room.match.game,this.opts);
        if ((match.game.capacity || 16)<room.members.size) { this.sync(room); return; }
        for (const member of room.members)
          member.player = match.join(member.msg,member.player.sock);
        room.match = match;
        room.waiting = msg.t !== 'start';
        this.sync(room);
        return;
      }
    }
    if (!room.waiting && !room.until) room.match.receive(player,msg);
  }

  tick(room,dt,now,send) {
    if (room.until && now < room.until) return;
    room.until = 0;
    if (!room.members.size) { this.rooms.delete(room.id); return; }
    if (!room.waiting) room.match.tick(dt,now,send);
  }

  leave(session, disconnected = false) {
    const {room,player} = session;
    if (!room.members.delete(session)) return;
    room.match.leave(player);
    if (room.admin === session) room.admin = room.members.values().next().value;
    if (disconnected && !room.waiting && (room.members.size===0 ||
        (room.members.size===1 && room.match.game.mode!=='zombie' && !room.match.game.bots))) {
      room.until = Date.now()+15000;
      for (const m of room.members) this.send(m.player.sock,JSON.stringify({t:'pause'}));
    } else if (!room.members.size) this.rooms.delete(room.id);
    this.sync(room);
  }
}

module.exports = Lobby;
