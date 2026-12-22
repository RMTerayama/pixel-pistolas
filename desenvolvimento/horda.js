// Campo de distâncias compartilhado. Cada célula aponta para o sobrevivente
// mais próximo pelo chão, inclusive através das brechas abertas por granadas.
// hooks.onWave(onda): chamado quando cada onda começa (a partida entrega uma caixa garantida)
module.exports = function horde(G, players, spawn, damage, emit, hooks = {}) {
  const mobs = new Map(), W = G.MAP_W, size = W * G.MAP_H;
  const cell = p => Math.floor(p.y / 16) * W + Math.floor(p.x / 16);
  const center = i => ({x: i % W * 16 + 8, y: Math.floor(i/W)*16 + 8});
  const next = new Int16Array(size), targets = new Array(size);
  let wave, rest, queued, serial, cooldown, refresh, boost, tough;
  // Cada jogador a mais traz a sua parte de zumbis (mesma quantidade por jogador) e eles ficam 45% mais
  // resistentes por jogador extra. A mordida não muda com a quantidade de gente: um brutamontes não mata
  // ninguém de uma vez só porque a sala está cheia. Fatores fixos no começo de cada onda; calibrados com
  // a simulação de horda.test.js (de 1 a 4 jogadores chegam, em média, à mesma onda).
  const COUNT = 1, HP = 0.45;
  const difficulty = n => 1 + COUNT * Math.max(0, n - 1);
  const toughness = n => Math.round((1 + HP * Math.max(0, n - 1)) * 100) / 100;
  function reset() {
    mobs.clear();
    wave = queued = serial = cooldown = refresh = 0;
    rest = 4; boost = tough = 1;
  }
  reset();
  function route(live) {
    next.fill(-1);
    const q = [];
    for (const p of live) {
      const i = cell(p);
      next[i] = i; targets[i] = p; q.push(i);
    }
    for (let k=0;k<q.length;k++) {
      const i=q[k];
      for (const j of [i-1,i+1,i-W,i+W]) {
        if (next[j] !== -1 || G.MAP[Math.floor(j/W)][j%W]==='#') continue;
        next[j]=i; targets[j]=targets[i]; q.push(j);
      }
    }
  }
  function summon(live) {
    const spots=[];
    for(let i=0;i<size;i++) if(G.MAP[Math.floor(i/W)][i%W]==='S') spots.push(center(i));
    const far=spots.filter(s=>live.every(p=>Math.hypot(p.x-s.x,p.y-s.y)>115));
    const pool=far.length ? far : spots;
    const open=pool.filter(s=>[...mobs.values()].every(z=>Math.hypot(s.x-z.x,s.y-z.y)>16));
    const choices=open.length?open:pool;
    const pos=choices[Math.floor(Math.random()*choices.length)];
    const kind=wave%3===0 && !queued ? 2 : wave>=2 && -serial%4===1 ? 1 : 0;
    const hp=Math.round(([48,32,180][kind]+wave*6)*tough);
    const id=--serial;
    mobs.set(id,{...pos,id,kind,hp,max:hp,alive:true,shield:0,spawnProt:0,cd:0,a:0,
      name:['Zumbi','Corredor','Brutamontes'][kind],color:'#aaca62'});
  }
  function tick(dt) {
    for(const z of mobs.values()) if(!z.alive) mobs.delete(z.id);
    const live=[...players.values()].filter(p=>p.alive);
    if(!live.length) return 'defeat';
    if(!queued && !mobs.size) {
      if(wave===G.modeOf('zombie').limit) return 'victory';
      if(!rest) {
        rest=5;
        for(const p of players.values()) {
          if(!p.alive) spawn(p);
          else p.hp=Math.min(p.hp+30, p.maxHp);
          p.grenade=0;
        }
      }
      rest=Math.max(0,rest-dt);
      if(rest) return;
      wave++;
      boost=difficulty(players.size); tough=toughness(players.size);
      queued=Math.round((3+wave*2)*boost);
      emit({t:'msg',text:'ONDA '+wave+' • '+queued+' infectados'+(tough>1?' • +'+Math.round((tough-1)*100)+'% de vida':'')});
      cooldown=refresh=0;
      hooks.onWave?.(wave);
    }
    if(queued && mobs.size<32 && (cooldown-=dt)<=0) {
      queued--; summon(live); cooldown=Math.max(.26,1-wave*.08);
    }
    if((refresh-=dt)<=0) { route(live); refresh=.12; }
    for(const z of mobs.values()) {
      const i=cell(z), j=next[i], p=targets[i];
      if(j<0 || !p?.alive || players.get(p.id)!==p) continue;   // quem saiu da sala não é mais alvo
      const dx=p.x-z.x, dy=p.y-z.y, distance=Math.hypot(dx,dy);
      z.cd-=dt;
      if(distance<13 && !G.isWall(z.x+dx/2,z.y+dy/2)) {
        z.a=Math.atan2(dy,dx);
        if(z.cd<=0 && !p.jump) {
          z.cd=.85;
          damage(p,{owner:z.id,x:z.x,y:z.y,knife:true,vx:dx,vy:dy},z.kind===2?32:12+wave);
        }
        continue;
      }
      const dest=i===j ? p : center(j), here=center(i);
      // Alinha no corredor antes de contornar uma quina.
      if(i!==j && Math.abs(j-i)===1 && Math.abs(z.y-here.y)>2) dest.x=z.x;
      if(i!==j && Math.abs(j-i)===W && Math.abs(z.x-here.x)>2) dest.y=z.y;
      z.a=Math.atan2(dest.y-z.y,dest.x-z.x);
      const step=([31,58,25][z.kind]+wave*2.3)*dt;
      const x=z.x+step*Math.cos(z.a), y=z.y+step*Math.sin(z.a);
      if(!G.boxHitsWall(x,z.y,4)) z.x=x;
      if(!G.boxHitsWall(z.x,y,4)) z.y=y;
    }
  }
  return {mobs,reset,tick,difficulty,toughness,state:()=>({wave,rest:Math.ceil(rest),left:queued+mobs.size,boost:Math.round((tough-1)*100),
    list:Array.from(mobs.values(),z=>[z.id,Math.round(z.x),Math.round(z.y),z.kind,Math.ceil(100*z.hp/z.max),Math.round(z.a*100),z.cd>.63,z.burn?1:0])})};
};
