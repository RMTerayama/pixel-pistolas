const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./public/shared');
const Lobby = require('./lobby');
const createMatch = require('./partida');
const createHorde = require('./horda');

function setup(game={}) {
  const lobby = new Lobby((sock,msg)=>sock.state=JSON.parse(msg));
  const admin = lobby.join({name:'A', token:'alpha',room:{mode:'create',name:'Teste',game}}, {});
  const room = admin.room;
  const join = (name,token=name)=>lobby.join({name,token,room:{mode:'join',id:room.id}}, {});
  const tick = () => lobby.tick(room,1/60,Date.now(),true);
  return {lobby,admin,room,join,tick};
}

test('lobby aguarda o administrador, transfere liderança e impede mudanças pelos demais',()=>{
  const {lobby,admin,join,room,tick}=setup();
  const b=join('B');
  lobby.sync(room);
  lobby.receive(b,{t:'start'});
  tick();
  assert.equal(b.player.sock.state.waiting,true);
  const game={mode:'times',map:7,capacity:2,gun:6,time:180,goal:0.5};
  lobby.receive(admin,{t:'configure',game});
  assert.equal(b.player.sock.state.game.map,7);
  assert.ok(join('C').error);
  lobby.receive(admin,{t:'start'});
  tick();
  assert.equal(b.player.gun,6);
  assert.deepEqual(b.player.sock.state.match.slice(0,3),[0,180,15]);
  lobby.receive(b,{t:'returnLobby'});
  assert.equal(room.waiting,false);
  lobby.leave(admin);
  assert.equal(room.admin,b);
  lobby.receive(b,{t:'returnLobby'});
  assert.equal(room.waiting,true);
});

test('queda no duelo pausa a simulação e restaura estatísticas sem reiniciar a partida',()=>{
  const {lobby,admin,join,tick}=setup();
  const b=join('B');
  lobby.receive(admin,{t:'start'});
  tick();
  admin.player.kills=9;
  Object.assign(b.player,{kills:4,shots:9,hits:3,best:2,gkills:1});
  lobby.leave(b,true);tick();
  const c=join('B');tick();
  assert.equal(admin.player.kills,9);
  assert.equal(c.player.sock.state.practice,false);
  assert.deepEqual([c.player.kills,c.player.shots,c.player.hits,c.player.best,c.player.gkills],[4,9,3,2,1]);
  lobby.leave(c,true);
  assert.equal(join('B','outro').player.kills,0);
});

test('voto acompanha a sessão após reconectar',()=>{
  const {lobby,admin,join,tick}=setup();
  const b=join('B');join('C');
  lobby.receive(admin,{t:'start'});
  admin.player.kills=15;tick();
  lobby.receive(b,{t:'vote',map:1});
  lobby.leave(b,true);
  const c=join('B');
  lobby.receive(c,{t:'vote',map:2});tick();
  assert.deepEqual(c.player.sock.state.res.votes.slice(0,2),[0,1]);
});

test('precisão conta um acerto por disparo e a besta atravessa três alvos',()=>{
  for(const gun of [1,7,8,9]) {
    const m=createMatch(()=>{},{gun});
    const [a,...victims]=[0,1,2,3].map(i=>Object.assign(m.join({name:'J'+i},{}),
      {x:40+19*i,y:24,idle:false,spawnProt:0}));
    a.bits=G.B.FIRE|G.B.AIM;
    for(let i=0;i<13;i++) {m.tick(1/60,i);a.bits=0;}
    assert.equal(a.hits,1);
    assert.equal(a.shots,1);
    if(gun===7) assert.deepEqual(victims.map(p=>p.hp),[26,26,26]);
    if(gun===9) assert.deepEqual(victims.map(p=>p.hp),[66,66,100]);
  }
});

test('horda cooperativa sem treino nem fogo amigo, derrota e votação',()=>{
  let state;
  const m=createMatch((_,msg)=>state=JSON.parse(msg),{mode:'zombie',map:6});
  const a=m.join({name:'A'},{}),b=m.join({name:'B'},{});
  Object.assign(a,{x:40,y:24,bits:G.B.FIRE|G.B.AIM});
  Object.assign(b,{x:60,y:24,spawnProt:0});
  for(let i=0;i<120;i++) m.tick(1/60,i);
  assert.equal(b.hp,100);
  m.leave(b);a.bits=0;
  for(let i=0;i<3000 && !state.res;i++) m.tick(1/60,i,i%10===0);
  assert.equal(state.practice,false);
  assert.equal(state.res.reason,'defeat');
  assert.equal(state.res.choices.filter(i=>i>=0).length,7);   // mais o cartão SURPRESA (-1)
});

test('dez ondas, retorno de aliado, corredores, chefes e vitória',()=>{
  const g=G.createGame(), p={alive:true,x:24,y:24,hp:100,maxHp:100},b={...p};
  const h=createHorde(g,new Map([[1,p],[2,b]]),p=>p.alive=true,()=>{},()=>{});
  const seen=new Set(),sizes=new Map();
  let result;
  for(let i=0;i<5000 && !result;i++){
    result=h.tick(.1);
    const {wave,left}=h.state();
    if(wave && !sizes.has(wave)) sizes.set(wave,left);
    for(const z of h.mobs.values()) {
      seen.add(z.kind);
      z.alive=false;
      if(wave===1) b.alive=false;
    }
    if(wave===2) assert.ok(b.alive);
  }
  assert.equal(result,'victory');
  assert.equal(sizes.size,10);
  assert.ok(sizes.get(10)>sizes.get(1));
  assert.equal(seen.size,3);
});

test('carga local com 16 jogadores, 600 passos e 300 envios por cliente',t=>{
  let bytes=0,count=0;
  const m=createMatch((_,str)=>{bytes+=Buffer.byteLength(str);count++;},{mode:'zombie',map:7,gun:5});
  const ps=Array.from({length:16},(_,i)=>m.join({name:'P'+i},{}));
  const start=performance.now();
  for(let seq=1;seq<=600;seq++){
    for(const p of ps) m.receive(p,{t:'in',c:[[seq,G.B.FIRE|G.B.R,seq/20]]});
    m.tick(1/60,seq*1000/60,seq%2===0);
  }
  assert.equal(count,16*300);
  t.diagnostic(Math.round(performance.now()-start)+' ms para 10 s simulados, '+Math.round(bytes/160/1024)+' KiB/s por jogador');
});

test('horda: cada jogador a mais deixa a onda 45% mais difícil (quantidade, vida e mordida)',()=>{
  const g=G.createGame();
  g.loadMap(6);
  const make=n=>{
    const players=new Map(), events=[];
    for(let i=1;i<=n;i++) players.set(i,{id:i,x:40+i*16,y:40,alive:true,hp:100,maxHp:100});
    const h=createHorde(g,players,p=>p.alive=true,()=>{},e=>events.push(e));
    for(let i=0;i<300 && !h.state().wave;i++) h.tick(1/60);
    return {h,events};
  };
  const solo=make(1), duo=make(2), quad=make(4);
  assert.equal(solo.h.difficulty(1),1);
  assert.equal(duo.h.difficulty(2),1.45);
  assert.equal(quad.h.difficulty(4),2.35);
  // onda 1: 5 infectados sozinho, 45% a mais por jogador extra
  assert.equal(solo.h.state().left,5);
  assert.equal(duo.h.state().left,Math.round(5*1.45));
  assert.equal(quad.h.state().left,Math.round(5*2.35));
  assert.equal(solo.h.state().boost,0);
  assert.equal(duo.h.state().boost,45);
  assert.match(duo.events.at(-1).text,/dificuldade \+45%/);
  // vida do primeiro zumbi escala junto
  const first=h=>{ for(let i=0;i<120 && !h.mobs.size;i++) h.tick(1/60); return [...h.mobs.values()][0]; };
  const a=first(solo.h), b=first(duo.h);
  assert.equal(b.max,Math.round(a.max*1.45));
});
