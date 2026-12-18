const Painel = (() => {
  const prefs={}, outputs=new Map();
  for (const [id,initial] of Object.entries({volume:75,radar:false,reverse:false,lightFx:false,numbers:true})) {
    const el=document.getElementById(id), saved=localStorage.getItem('pp_'+id);
    prefs[id]=saved===null?initial:id==='volume'?Number(saved):saved==='true';
    const field=id==='volume'?'value':'checked';
    el[field]=prefs[id];
    el.oninput=()=>{
      prefs[id]=id==='volume'?Number(el.value):el.checked;
      localStorage.setItem('pp_'+id,prefs[id]);
      for(const out of outputs.values()) out.gain.value=prefs.volume/100;
    };
  }
  function output(ac) {
    if(!outputs.has(ac)) {
      const out=ac.createGain();
      out.gain.value=prefs.volume/100;
      out.connect(ac.destination);
      outputs.set(ac,out);
    }
    return outputs.get(ac);
  }
  function radar(g,G,state,me) {
    if(!prefs.radar || !me || state.res) return;
    g.save();g.translate(me.x>480 && me.y>245 ? 6 : 514,278);
    const dot=(c,x,y,w)=>{g.fillStyle=c;g.fillRect(Math.round(x*3/16)-w/2,Math.round(y*3/16)-w/2,w,w);};
    g.fillStyle='#080e21e8';g.fillRect(-2,-2,124,76);
    g.fillStyle='#526079';
    G.MAP.forEach((line,j)=>{for(let i=0;i<40;i++) if(line[i]==='#') g.fillRect(i*3,j*3,3,3);});
    if(state.zone&&!state.zone[2]) dot('#69efff',...state.zone.slice(0,2),6);
    for(const [x,y] of state.md?.fl||[]) dot('#ffbc63',x,y,5);
    for(const [x,y,,,fall] of state.drops||[]) if(!fall) dot('#e5ad5d',x,y,3);
    for(const p of state.p) if(p.al&&(p===me||state.horde||(p.tm!==undefined&&p.tm===me.tm)))
      dot(p===me?'#fff':'#54f4bd',p.x,p.y,4);
    g.restore();
  }
  const positions=new Map();
  function enemies(g,list,t,dt) {
    const visible=new Set();
    for(const [id,x,y,kind,hp,a,bite] of list||[]) {
      visible.add(id);
      const p=positions.get(id)||{x,y};
      p.x+=(x-p.x)*(1-Math.exp(-40*dt));p.y+=(y-p.y)*(1-Math.exp(-40*dt));
      positions.set(id,p);
      const scale=[1,.88,1.45][kind], skin=['#98ca67','#e3a74f','#b7a4de'][kind];
      const r=(c,u,v,w,h)=>{g.fillStyle=c;g.fillRect(u,v,w,h);};
      const step=Math.sin(t*(kind===1?19:11)+id)>0?1:-1;
      g.save();g.translate(Math.round(p.x),Math.round(p.y));g.scale(scale,scale);
      r('#11132979',-7,-2,14,4);
      r('#252339',-4,-3,3,4+step);r('#252339',1,-3,3,4-step);
      g.save();g.rotate(a/100);
      for(const side of [-1,1]) {
        r('#232435',0,side*4-2,8,4);
        r(skin,3,side*4-1,5+(bite?4:step*side),2);
      }
      g.restore();
      g.scale(Math.cos(a/100)<0?-1:1,1);g.translate(0,bite?2:step*.5);
      r('#181a2b',-5,-13,10,11);r(kind===2?'#8c3c60':'#3d6156',-4,-7,8,4);
      r(skin,-4,-12,9,6);r('#4b5949',-4,-13,6,2);r('#20232e',-2,-10,7,2);
      r('#ff644b',-1,-10,2,2);r('#ffdc71',3,-10,1,2);r('#f9e8b6',1,-7,3,1);
      if(hp<100||kind===2) {r('#191b2d',-5,-16,10,2);r('#f06961',-5,-16,hp/10,1);}
      g.restore();
    }
    for(const id of positions.keys()) if(!visible.has(id)) positions.delete(id);
  }
  return {prefs,output,radar,enemies};
})();
