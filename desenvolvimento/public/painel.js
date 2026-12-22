const Painel = (() => {
  const prefs={}, outputs=new Map();
  // mute: silencia tudo (tecla N); zoeira: sons de deboche, coro e falas (os de combate continuam)
  const gain=()=>prefs.mute?0:prefs.volume/100;
  for (const [id,initial] of Object.entries({volume:75,mute:false,zoeira:true,killcam:true,radar:false,reverse:false,lightFx:false,numbers:true})) {
    let saved=null; try { saved=localStorage.getItem('pp_'+id); } catch {}   // armazenamento bloqueado: usa o padrão
    const el=document.getElementById(id), vol=Number(saved);
    prefs[id]=saved===null?initial:id==='volume'?(Number.isFinite(vol)?Math.max(0,Math.min(100,vol)):initial):saved==='true';
    const field=id==='volume'?'value':'checked';
    el[field]=prefs[id];
    el.oninput=()=>{
      prefs[id]=id==='volume'?Number(el.value):el.checked;
      try { localStorage.setItem('pp_'+id,prefs[id]); } catch {}
      for(const out of outputs.values()) out.gain.value=gain();
    };
  }
  // texto dos controles na tela inicial acompanha a opção de inverter os botões do mouse
  function mouseText() {
    const aim=document.getElementById('keyAim'), fire=document.getElementById('keyFire');
    if(!aim||!fire) return;
    aim.textContent=prefs.reverse?'Botão direito':'Botão esquerdo';
    fire.textContent=prefs.reverse?'Botão esquerdo':'Botão direito';
  }
  mouseText();
  // celular/tablet sem mouse: o jogo precisa de teclado e mouse, então avisa na tela inicial
  const warn=document.getElementById('touchWarn');
  const touchOnly=()=>typeof matchMedia==='function'&&matchMedia('(pointer: coarse)').matches&&!matchMedia('(any-pointer: fine)').matches;
  if(warn) warn.hidden=!touchOnly();
  document.getElementById('reverse').addEventListener('input',mouseText);
  function toggleMute() {
    const el=document.getElementById('mute'); el.checked=!el.checked; el.oninput();
  }
  function output(ac) {
    if(!outputs.has(ac)) {
      const out=ac.createGain();
      out.gain.value=gain();
      out.connect(ac.destination);
      outputs.set(ac,out);
    }
    return outputs.get(ac);
  }
  function radar(g,G,state,me) {
    if(!prefs.radar || !me || state.res) return;
    g.save();g.translate(me.x>480 && me.y>245 ? 6 : 514,278);
    const dot=(c,x,y,w)=>{g.fillStyle=c;g.fillRect(Math.round(x*3/16)-w/2,Math.round(y*3/16)-w/2,w,w);};
    if(window.Hud) Hud.panel(g,-2,-2,124,76,{fill:'#0b1124',accent:'#69efff',alpha:.92});
    else {g.fillStyle='#080e21e8';g.fillRect(-2,-2,124,76);}
    g.fillStyle='#526079';
    G.MAP.forEach((line,j)=>{for(let i=0;i<40;i++) if(line[i]==='#') g.fillRect(i*3,j*3,3,3);});
    if(window.Hud) {                              // topo das paredes iluminado (mesma luz do jogo)
      g.fillStyle='#7889a8';
      G.MAP.forEach((line,j)=>{for(let i=0;i<40;i++) if(line[i]==='#'&&(j===0||G.MAP[j-1][i]!=='#')) g.fillRect(i*3,j*3,3,1);});
    }
    if(state.zone&&!state.zone[2]) dot('#69efff',...state.zone.slice(0,2),6);
    for(const [x,y] of state.md?.fl||[]) dot('#ffbc63',x,y,5);
    for(const [x,y,,,fall] of state.drops||[]) if(!fall) dot('#e5ad5d',x,y,3);
    for(const p of state.p) if(p.al&&(p===me||state.horde||(p.tm!==undefined&&p.tm===me.tm))) {
      if(p===me&&window.Hud) dot('rgba(255,255,255,.35)',p.x,p.y,6+2*Math.abs(Math.sin(performance.now()/260)));   // você: pulsando
      dot(p===me?'#fff':'#54f4bd',p.x,p.y,4);
    }
    if(state.hat) dot('#f1c40f',state.hat[0],state.hat[1],5);   // chapéu (no chão ou na cabeça de alguém): todo mundo vê
    g.restore();
  }
  // Zumbis da horda. Devolve uma lista {y, draw} para o game.js ordenar junto com os jogadores
  // (quem está mais embaixo na tela fica na frente).
  const positions=new Map();
  function enemies(list,t,dt) {
    const visible=new Set(), out=[];
    for(const [id,x,y,kind,hp,a,bite] of list||[]) {
      visible.add(id);
      const p=positions.get(id)||{x,y,hp,flash:0,moving:0};
      const nx=p.x+(x-p.x)*(1-Math.exp(-40*dt)), ny=p.y+(y-p.y)*(1-Math.exp(-40*dt));
      p.moving=Math.max(0,p.moving-dt); if(Math.hypot(nx-p.x,ny-p.y)>0.02) p.moving=.15;
      p.x=nx;p.y=ny;
      if(hp<p.hp) p.flash=.14;                  // levou dano: pisca branco
      p.hp=hp; p.flash=Math.max(0,p.flash-dt);
      positions.set(id,p);
      const v=Math.abs(id)%4, rate=kind===1?26:kind===2?12:16;        // quadros por segundo
      const frame=bite?9+Math.floor(t*7+v*.4)%2:p.moving?1+Math.floor(t*rate+Math.abs(id)*2.7)%8:0;   // zumbis.js: 0 parado, 1-8 passos, 9-10 mordida
      const flip=Math.cos(a/100)<0, big=kind===2;
      p.kind=kind; p.flip=flip;
      const [ex,ey]=window.Queda?Queda.tranco(id,t):[0,0];              // empurrão do tiro
      out.push({y:p.y,draw:g=>{
        const px=Math.round(p.x), py=Math.round(p.y);
        // sombra oval, a mesma dos jogadores (maior no brutamontes)
        if(window.HD2D) HD2D.shadow(g,px,py+6.5,big?8:5.5,0);
        else { g.fillStyle='rgba(0,0,0,.35)'; g.fillRect(px-(big?7:5),py+(big?6:5),big?14:10,2); }
        const h=window.SKINS?.zombie?SKINS.zombie(g,{kind,v},px+ex,py+ey,{frame,flip,flash:p.flash,fio:typeof Temas!=='undefined'?Temas.fio(GAME.MAPS[GAME.mapIndex].theme):0}):16;
        if(hp<100||big) {
          const top=py+7-h-4;
          g.fillStyle='#000';g.fillRect(px-8,top,16,3);
          g.fillStyle=typeof Hud!=='undefined'?Hud.hpColor(hp/100,0):hp>50?'#36d3c0':hp>25?'#fff35a':'#f2661c';g.fillRect(px-7,top+1,Math.ceil(14*hp/100),1);
        }
      }});
    }
    for(const id of positions.keys()) if(!visible.has(id)) positions.delete(id);
    return out;
  }
  // onde e como o zumbi estava no último quadro (para desmontar no lugar certo)
  const zumbi=id=>positions.get(id);
  return {prefs,output,radar,enemies,zumbi,toggleMute};
})();
