// Camada de cenário em pixels. A fauna é local e não participa das colisões.
const Ambiente = (() => {
  const rect = g => (c,x,y,w,h) => { g.fillStyle=c; g.fillRect(x,y,w,h); };
  const noise = (x,y) => { const v=Math.sin(77*x+19*y)*7351; return v-Math.floor(v); };
  function paint(g,def,grid) {
    if(typeof Temas!=='undefined' && Temas.paint(g,def,grid)) return;
    const r=rect(g), farm=def.theme==='farm', city=def.theme==='city';
    const lanes=def.lanes || {rows:[[11,12]],cols:[[19,20]]};
    grid.forEach((line,j)=>[...line].forEach((tile,i)=>{
      const x=i*16,y=j*16, n=noise(i,j);
      const road=lanes.rows.some(([a,b])=>j>=a&&j<=b)||lanes.cols.some(([a,b])=>i>=a&&i<=b);
      if(tile==='#') {
        r(farm?'#603d2d':city?'#31394e':'#51476d',x,y,16,16);
        r(farm?'#ae7342':city?'#77849a':'#796493',x,y,15,11);
        r(farm?'#eab464':'#a0b3ba',x,y,15,2);
        if(farm) {
          r('#754627',x,y+6,16,2); r('#d4914b',x+3,y+1,3,13); r('#583323',x+4,y+3,1,1);
        } else if(city && ((i>=4&&i<=8)||(i>=31&&i<=35)) && ((j>=3&&j<=5)||(j>=18&&j<=20))) {
          r('#243049',x,y,16,16);r('#405574',x,y,16,2);
          for(let k=2;k<15;k+=7) r(n>.54?'#ffc375':'#6486ab',x+k,y+5,4,5);
          r('#192136',x,y+12,16,3);
        } else if(city && n>.67) {
          for(let k=0;k<3;k++) r('#edd072',x+2+k*5,y+12,3,2);
        }
        return;
      }
      r(farm ? road?'#957448':n>.5?'#4c713f':'#527741' : city ? road?'#303747':'#495363' : road?'#304447':'#233e3b',x,y,16,16);
      if(city && !road) {
        r('#3a4558',x,y,16,1); r('#3a4558',x,y,1,16);
        if(n>.94) for(let k=0;k<4;k++) r('#252d3e',x+4,y+4+k*2,8,1);
      }
      if(city && road) {
        // asfalto gasto: rachaduras finas e, de vez em quando, um bueiro
        if(n>.8) { let cx=x+3+Math.floor(noise(i,j+5)*6), cy=y+2; for(let k=0;k<8;k++){ r('#1e2433',cx,cy,1,1); cx+=noise(i+k,j)>.5?1:0; cy+=1; } }
        if(n<.06) { r('#232a38',x+4,y+4,8,8); r('#3a4356',x+5,y+5,6,6); for(let k=6;k<11;k+=2) r('#232a38',x+k,y+5,1,6); }
        if(j===11) r('#e2ba64',x+3,y+15,10,2);
        if(i===19) r('#e2ba64',x+15,y+4,2,9);
        if([16,23].includes(i)&&[11,12].includes(j)) for(let k=1;k<16;k+=4) r('#a2a6a5',x+2,y+k,12,2);
      }
      for(let k=0;k<6;k++) {
        const u=x+Math.floor(noise(i+k,j)*14),v=y+Math.floor(noise(j+k,i)*14);
        r(k%2?'#ffffff12':'#10122521',u,v,2,1);
        if(farm && !road && n>.79) {
          r('#395c32',u,v,1,3); r(k%3?'#afbd57':'#f0c669',u,v-1,2,2);
        }
      }
      if(farm&&!road&&((i>=7&&i<10&&j>=14&&j<=19)||(i>=30&&i<33&&j>=4&&j<=9))) {
        r('#755135',x+1,y,12,16);
        for(let a=1;a<16;a+=5) {r('#44712c',x+2,y+a,9,3);r('#99b953',x+3,y+a,4,2);r('#d6ce68',x+7,y+a+1,2,1);}
      }
      if(grid[j-1]?.[i]==='#') r('#0a102447',x,y,16,5);
    }));
    for(const [idx,[i,j,w,h]] of (def.props||[]).entries()) {
      // Uma granada abriu uma passagem. Nunca desenhar cobertura sobre ela.
      if(grid.slice(j,j+h).some(row=>row.slice(i,i+w)!=='#'.repeat(w))) continue;
      g.save(); g.translate(i*16,j*16);
      if(city) {
        if(h===2) {g.translate(16,0);g.rotate(Math.PI/2);}
        const color=['#d55257','#d39d42','#4594bb','#d1d1cb'][idx%4];
        r('#181e2d',0,0,32,16);
        r(color,1,2,30,12);r(color,4,1,23,14);
        r('#193247',6,2,17,12);r('#6592a2',19,3,3,9);r('#a4c9d0',20,4,2,3);
        r(color,9,3,9,10);r('#ffffff54',9,3,9,2);
        for(const y of [3,10]) {r('#fff4b9',29,y,2,3);r('#ff3939',1,y,2,3);}
        r('#ffffff50',24,3,4,1);r('#222939',28,7,3,2);
      } else if(w===5) {
        r('#5d2926',0,0,80,64);r('#a54132',0,0,80,55);
        for(let y=1;y<42;y+=5) r(y<20?'#dc6845':'#82332d',1,y,78,3);
        r('#ffc581',0,19,80,3);r('#f9d59a',0,42,80,2);
        r('#4d3029',28,44,24,20);
        for(let k=0;k<20;k++){r('#edd29a',29+k,44+k,3,1);r('#edd29a',48-k,44+k,3,1);}
        for(const x of [8,62]) {r('#f7d087',x,47,10,9);r('#384458',x+1,48,8,6);}
      } else {
        r('#96602c',0,0,w*16,32);
        for(let y=0;y<32;y+=16) for(let x=0;x<w*16;x+=16){
          r('#dca547',x,y,15,13);r('#f2d06e',x,y,15,3);
          for(const a of [3,11]) r('#78503a',x+a,y,1,14);
          r('#efc35a',x+6,y+6,4,2);
        }
      }
      g.restore();
    }
  }
  let animals=[];
  const species=['borboleta','rato','pardal','corvo','gato','pombo','galinha','pombo'];
  function build(g,G) {
    const def=G.MAPS[G.mapIndex];
    if(def.theme) paint(g,def,G.MAP);
    if (animals.length && animals[0].version===G.mapVersion) return;
    animals=[];
    for(let i=0;i<(def.theme?9:5);i++){
      const x=40+Math.floor(noise(i+4+G.mapIndex*13,8)*35)*16;
      let y=40+Math.floor(noise(i,33)*19)*16;
      while(G.isWall(x,y)) y=y>=344?40:y+16;
      animals.push({x,y,version:G.mapVersion,a:i*2,wait:i*.31,kind:(typeof Temas!=='undefined'&&Temas.fauna[def.theme])||species[G.mapIndex]||'pombo'});
    }
  }
  function fauna(g,G,ps,t,dt) {
    const r=rect(g);
    for(const [i,b] of animals.entries()) {
      if(G.boxHitsWall(b.x,b.y,4)) {
        const safe=G.SITES[i%G.SITES.length];
        b.x=safe[0]*16+8;b.y=safe[1]*16+8;
      }
      const near=ps.find(p=>p.al&&Math.hypot(p.x-b.x,p.y-b.y)<42);
      if(near) b.a=Math.atan2(b.y-near.y,b.x-near.x);
      if((b.wait-=dt)<-1.3) { b.wait=1+noise(i,Math.floor(t))*3;b.a+=2.2; }
      const walk=near||b.wait<0, speed=near?44:10;
      if(walk) {
        const x=b.x+speed*dt*Math.cos(b.a),y=b.y+speed*dt*Math.sin(b.a);
        if(!G.boxHitsWall(x,y,4)) { b.x=x;b.y=y; } else b.a+=2;
      }
      const hen=b.kind==='galinha', cat=b.kind==='gato', rat=b.kind==='rato';
      const wing=Math.sin(t*22+i)>0;
      // aves no estilo HD-2D (cenario.js): sombra oval, voo quando alguém chega perto, bicadas parado
      if(typeof Cenario!=='undefined' && ['galinha','gaivota','pombo','corvo','pardal'].includes(b.kind)) {
        const fly=near&&!hen, peck=!walk&&Math.sin(t*3+i)>.7;
        const frame=fly?4:walk?(Math.sin(t*14+i)>0?1:2):peck?3:0;
        const kind=hen&&i%2?'galinha2':b.kind;
        Cenario.drawBird(g,kind,frame,Math.round(b.x*3)/3,Math.round(b.y*3)/3,Math.cos(b.a)<0,fly?5+Math.sin(t*20+i):hen&&walk&&wing?0.7:0);
        continue;
      }
      g.save();g.translate(Math.round(b.x),Math.round(b.y));g.scale(Math.cos(b.a)<0?-1:1,1);
      r('#08152c55',-4,0,9,2);
      if(b.kind==='borboleta') {
        r('#ffd473',-2,-4,wing?5:2,2);r('#ff9970',0,-5,1,4);
      } else if(cat||rat) {
        const c=cat?'#d38b46':'#937475';
        r(c,-4,-4,8,4);r(c,2,-6,4,5);r(c,-7,-3,4,1);r(c,-7,-5,1,2);
        r('#252230',5,-5,1,1);r(c,2,-7,1,2);r(c,5,-7,1,2);
        r('#493142',walk&&wing?-3:1,0,2,1);
      } else {
        const gull=b.kind==='gaivota', c=hen?'#fff0c4':gull?'#f4f6f4':b.kind==='corvo'?'#212332':b.kind==='pardal'?'#b98b65':'#9aabc2';
        g.translate(0,near&&!hen?-5:walk&&wing?-1:0);
        r('#e79543',-2,-1,1,2);r('#e79543',1,-1,1,walk&&wing?1:2);
        r(c,-4,-5,8,4);r(c,-5,-6,2,3);
        r(hen?'#e5be85':gull?'#9aa3ad':'#506075',-3,near&&wing?-8:-4,5,near&&wing?5:2);
        g.translate(0,!walk&&Math.sin(t*3+i)>.7?2:0);
        r(hen||gull?c:'#39465d',2,-8,4,5);r('#ffbc43',6,-6,2,1);r('#12172a',4,-7,1,1);
        if(hen) {r('#eb493f',2,-10,3,2);r('#d73335',5,-5,1,2);}
        else r('#4fa38c',2,-4,3,1);
      }
      g.restore();
    }
  }
  function preview(canvas,index) {
    const def=window.GAME.MAPS[index],g=canvas.getContext('2d');
    g.save();g.scale(canvas.width/640,canvas.height/384);paint(g,def,def.rows);g.restore();
  }
  return {build,fauna,preview};
})();
