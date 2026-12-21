// Gera um HTML independente para testar a simulação solo, sem abrir portas.
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname,file),'utf8');
const modules = ['public/shared','arsenal','paredes','treino','combate','caos','chapeu','modos','horda','partida','lobby'];

function offline() {
  const Lobby = require('./lobby');
  class Local {
    constructor() {
      this.readyState=1;
      this.lobby=new Lobby((_,data)=>this.onmessage?.({data}));
      setTimeout(()=>this.onopen?.(),0);
    }
    send(raw) {
      const m=JSON.parse(raw);
      const emit = message=>this.onmessage?.({data:JSON.stringify(message)});
      if(m.t==='err') return console.error(m.msg);
      if(m.t==='ping') return emit({t:'pong',ts:m.ts});
      if(m.t!=='join') return this.lobby.receive(this.session,m);
      this.session=this.lobby.join(m,this);
      if(this.session.error) return emit({t:'roomError',text:this.session.error});
      const {player,room}=this.session;
      emit({t:'welcome',id:player.id,name:player.name,build:'solo',map:room.match.game.map,
        room:{id:room.id,name:room.name,game:room.match.game}});
      this.lobby.sync(room);
      let last=performance.now(), snapshot=false;
      this.timer=setInterval(()=>{
        const now=performance.now();
        if (!document.getElementById('leaveRoom').open && !document.hidden) this.lobby.tick(room,Math.min(.1,(now-last)/1000),Date.now(),snapshot=!snapshot);
        last=now;
      },1000/60);
    }
    end(){this.close();}
    close(){clearInterval(this.timer);this.readyState=3;}
  }
  window.PartidaLocal=Local;
  localStorage.setItem('pp_mode','zombie');
  if(!localStorage.getItem('pp_map')) localStorage.setItem('pp_map','6');
  sessionStorage.removeItem('pp_browse');
  document.getElementById('roomName').value='Treino solo';
  document.getElementById('browse').hidden=true;
}

function build() {
  const factories=modules.map(name=>JSON.stringify('./'+name)+':(require,module)=>{\n'+read(name+'.js')+'\n}').join(',\n');
  const bundle=`<script>(()=> {
    const sources={${factories}};
    const cache=new Map([['node:crypto',{randomUUID:()=> 'solo'}]]);
    function require(name) {
      if(!cache.has(name)) {
        const module={exports:{}};
        sources[name](require,module);
        cache.set(name,module.exports);
      }
      return cache.get(name);
    }
    (${offline.toString()})();
  })()</script>`;
  // troca conferida: se o texto da página mudar, a prévia falha em vez de sair com o texto de rede
  const swap=(html,from,to)=>{ if(!from.test(html)) throw Error('previa.js: texto não encontrado em index.html: '+from); return html.replace(from,to); };
  let html=read('public/index.html');
  html=swap(html,/Arena LAN ·[^<]*/,'Prévia solo · Hordas e treino com bot');
  html=swap(html,/Os jogadores se reúnem no lobby\. Quem cria a sala pode ajustar as regras antes de começar\./,'Escolha Horda zumbi para jogar sozinho. Nos outros modos você treina contra a Faísca.');
  html=swap(html,/CRIAR SALA/,'JOGAR OFFLINE');
  // arte dos personagens embutida (o HTML da prévia não tem servidor para buscar os PNGs)
  const pasta=path.join(__dirname,'public','arte','personagens');
  const arquivos={};
  for (const f of fs.readdirSync(pasta,{recursive:true})) if (String(f).endsWith('.png')) arquivos[String(f).split(path.sep).join('/')]='data:image/png;base64,'+fs.readFileSync(path.join(pasta,f)).toString('base64');
  const arte='<script>window.PP_ARTE='+JSON.stringify({manifesto:JSON.parse(read('public/arte/personagens/personagens.json')),arquivos})+';</script>\n';
  let scripts=0;
  html=html
    .replace(/<script src="([a-z0-9-]+\.js)"><\/script>/g,(_,file)=>{
      scripts++;
      const source=read('public/'+file)
        .replace('new WebSocket(', 'new PartidaLocal(')
        .replace('Voltar à lista de salas?', 'Partida pausada');
      return (file==='game.js'?bundle:'')+(file==='png-leitor.js'?arte:'')+'<script>\n'+source+'\n</script>';
    });
  if (/<script src=/.test(html)) throw Error('previa.js: sobrou script externo no HTML: '+html.match(/<script src="[^"]+"/)[0]);
  return html;
}
if(require.main===module) {
  if(!process.argv[2]) throw Error('Indique um novo arquivo HTML de destino.');
  fs.writeFileSync(process.argv[2],build(),{flag:'wx'});
}
module.exports=build;
