const { randomUUID } = require('node:crypto');
const createMatch = require('./partida');

class Lobby {
  constructor(send) {
    this.send = send;
    this.rooms = new Map();
  }

  list() {
    return Array.from(this.rooms.values(), room => ({
      id: room.id, name: room.name, game: room.match.game, ...room.match.info()
    })).filter(r => r.count > 0);
  }

  join(msg, sock) {
    // Clientes da versão anterior voltam juntos à sala Principal após a atualização.
    const request = msg.room ?? { mode: 'resume', name: 'Principal' };
    let room = this.rooms.get(request.id);
    if (request.mode === 'join') {
      if (!room) return { error: 'Essa sala fechou. Escolha outra sala.' };
    } else if (request.mode === 'create' || request.mode === 'resume') {
      const name = String(request.name || '').normalize('NFC').trim().replace(/\s+/g, ' ');
      if (!/^[\p{L}\p{N} _.-]{1,24}$/u.test(name))
        return { error: 'Use de 1 a 24 letras, números, espaços, pontos, traços ou _.' };
      const key = name.toLocaleLowerCase('pt-BR');
      room = [...this.rooms.values()].find(r => r.key === key);
      if (room && request.mode === 'create') return { error: 'Esse nome já está em uso. Escolha outro ou entre na sala existente.' };
      if (!room) {
        room = { id: randomUUID(), key, name, match: createMatch(this.send, request.game) };
        this.rooms.set(room.id, room);
      }
    } else return { error: 'Selecione uma sala.' };
    return { room, player: room.match.join(msg, sock) };
  }

  leave({ room, player }) {
    room.match.leave(player);
    if (!room.match.realPlayers().length) this.rooms.delete(room.id);
  }
}

module.exports = Lobby;
