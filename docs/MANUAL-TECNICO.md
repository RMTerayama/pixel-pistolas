# Pixel Pistolas: manual técnico

Este manual descreve o jogo atual, em `desenvolvimento/`. A versão antiga da raiz (`server.js`, `public/`) atende só a sala original e não é coberta aqui. Para uso, controles e regras, veja o [README](../README.md).

## 1. Arquitetura

O servidor é autoritativo: só ele decide dano, mortes, placar e regras dos modos. Cliente e servidor rodam **a mesma física de movimento** (`shared.js`). Assim o cliente prevê o próprio boneco sem esperar a rede e corrige quando chega o estado oficial.

```
navegador ──HTTP──▶ server.js ──▶ public/*  (arquivos estáticos)
navegador ◀─WebSocket─▶ server.js ──▶ lobby.js ──▶ partida.js (uma por sala)
                                                     ├─ modos.js    regras do modo
                                                     ├─ combate.js  nascimento e direção do dano
                                                     ├─ arsenal.js  caixas, tiros e balas
                                                     ├─ paredes.js  paredes quebradas
                                                     └─ treino.js   bot Faísca
```

Não há dependências externas: o servidor HTTP e o WebSocket (RFC 6455, parser em `ws.js`) são implementados à mão.

### Responsabilidade de cada arquivo

**Servidor (`desenvolvimento/`)**

| Arquivo | Responsabilidade |
|---|---|
| `server.js` | HTTP estático de `public/`, rota `/salas` (lista JSON), WebSocket via `ws.js`, laço de 60 Hz que chama `tick()` de cada sala, desconexão por inatividade (8 s), limite de 12 conexões simultâneas por IP e desligamento gravando as estatísticas (`flushSync` em SIGINT/SIGTERM). |
| `ws.js` | Parser WebSocket puro (`createParser()` → `feed(pedaço)` devolve eventos `message`, `ping`, `pong`, `close`, `error`; `frame(payload, op)` monta quadros do servidor). Exige máscara, aceita fragmentação/FIN com até 64 KB por mensagem, rejeita continuação órfã e controle >125 bytes ou fragmentado; acumula pedaços numa fila sem `Buffer.concat` a cada pedaço. Compressão `permessage-deflate` (RFC 7692) com o `zlib` do Node: `negotiate(cabeçalho)`, `textFrame(texto, deflate)` (comprime a partir de 128 bytes) e `createParser({ deflate })` (descomprime mensagens com RSV1). |
| `lobby.js` | Cria, encontra e fecha salas (`create`, `join`, `resume`). Valida o nome da sala; a sala fecha quando sai o último humano; no máximo 4 salas criadas por IP. |
| `partida.js` | Uma partida por sala: jogadores, comandos de entrada, dano, faca, granadas, balas, zona, curas, relógio, fim de partida, votação de mapa, treino com bot e montagem do estado enviado aos clientes. |
| `modos.js` | Regras de cada modo de jogo e dos modificadores, como ganchos chamados pela partida (ver seção 5). Também valida `game` (`normalize`). |
| `combate.js` | `pickSpawn` (nascimento longe de rivais, granadas e de quem te matou; lado do time; na horda, `coop`/`zombies`: perto dos companheiros vivos e longe dos zumbis) e `bearing` (direção do dano para o indicador). |
| `arsenal.js` | `Supplies` (sorteio e entrega das caixas; `deliver(events, zone, near, useful)` entrega uma perto de um ponto, só arma que machuca se `useful`; coleta, descarte ao morrer), `fire` (disparo, dispersão, chumbos) e `advance` (bala com ricochete). |
| `paredes.js` | Paredes abertas pela granada e reconstrução gradual (15 s mais um intervalo por tile). |
| `estatisticas.js` | Estatísticas por nome num JSON em `.dados/` (ver seção 7.1). `createStats(arquivo)` → `add(nome, delta)`, `flush()` (assíncrono, retorna `Promise<boolean>`), `flushSync()` (desligamento), `get(nome)`, `hall()`; `pastaDados()` acha a raiz do repositório. |
| `bots.js` | Quem é bot e o que faz. Todo bot tem `p.bot = true` (nunca use `p.sock` para saber se é gente). `people()` devolve só as pessoas, `training` diz se é o treino com a Faísca. Com `game.bots`, completa a sala (`fill`), escolhe o alvo (`pick`), o objetivo do modo (`objective`: zona, bandeira) e chama `treino.js` para andar e mirar. Ver "Bots nas salas" na seção 5. |
| `treino.js` | Bot Faísca: `train(bot, alvo, dt, world)` com `world = {items, hat}`. Busca em largura até o objetivo (alvo, caixa boa mais perto, chapéu no chão), mira, tiro e lâmina. Recua de lança-chamas e motosserra (testa o passo numa cópia para não travar na parede); lança-granadas só de meia distância (troca para a pistola de perto); com lâmina, encosta. Com `bot.calm` (tutorial aberto) ela anda mas não atira nem esfaqueia. |
| `horda.js` | Ondas de zumbis: campo de distâncias até o sobrevivente mais perto, tipos (Zumbi, Corredor, Brutamontes), mordida. `difficulty(n)` = quantidade (n vezes a de 1 jogador), `toughness(n)` = vida (+45% por jogador extra); a mordida não escala. `hooks.onWave` avisa a partida a cada onda (caixa garantida). |
| `chapeu.js` | Chapéu roubável (modificador `chapeu`): aparece, é pego, roubado no abate, cai no chão; dá `rules.bonus` a cada `C.HAT.every` s e soma `hatTime`. |
| `png.js` | PNG para o Node: `encode({width, height, data})` (RGBA 8 bits) e `decode(buffer)` (reaproveita `public/png-leitor.js`). Usado por `skins.js` no Node, pelos testes e pelas ferramentas. |
| `ferramentas/` | Ferramentas de arte (não rodam no jogo): `molde.js`, `importar-arte.js`, `ver-personagens.js`, `medir-contraste.js` (quanto os bonecos se destacam em cada mapa; precisa de um Playwright instalado fora do projeto), `exportar-personagens.js` (com `personagem-v3.js`, o estilo atual desenhado por código, e `personagem-v2.js` e `personagem-procedural.js`, os desenhos antigos) e `arte-comum.js`. Ver [`ARTE-PERSONAGENS.md`](ARTE-PERSONAGENS.md). |
| `fogo.js` | Queimadura do lança-chamas (`C.BURN`: 3 de vida a cada 0,25 s por 1,5 s depois do último acerto). Não acumula, vale para jogadores e zumbis (`alvo.burn`), dá o abate a quem acendeu, não conta como tiro certeiro e apaga na água (mar da Praia ou poça, com os pés no chão). |
| `caos.js` | Eventos do caos (modificador `caos`): ciclo espera → aviso → evento → fim, clima da física (`G.setClima`) e chuva de granadas. |

**Cliente (`desenvolvimento/public/`)**

| Arquivo | Responsabilidade |
|---|---|
| `shared.js` | Código comum a Node e navegador: constantes, bits de entrada, armas, faca, **mapas**, **modos**, **modificadores**, eventos do caos (`C.CAOS`), times, clima, cores da roupa (`C.COLORS`, `C.COLOR_NAMES`, `C.corDistinta`) e `step()` (física) e `loadMap()`. |
| `game.js` | Rede, predição, reconciliação, interpolação, entrada (teclado e mouse), desenho do mapa, jogadores, bandeiras, zona, HUD e placar (Tab). O mapa pré-renderizado é redesenhado só nas células sujas (parede quebrada/reconstruída + vizinhos e objetos que a cobrem, com margem e clip no canvas), com redesenho completo como fallback; o feed de abates envelhece em todo quadro (inclusive na tela de resultado) e é limpo no `matchstart`; sons do jogo via `audio.js`. Dicas do HUD ([T] emotes, [F] faca, sem som, cartão da arma, [Q]) ficam transparentes quando o próprio boneco está atrás delas (`hudFade`, exposto em `window.hudFade`). |
| `visuals.js` | Efeitos (partículas, marcas no chão, anúncios, luz) e painel da partida. `over` só chama uma função por efeito, na ordem em que são pintados. Usa as peças `caos-visual.js`, `emotes.js` e `resultado.js`. Usa `AudioJogo.context` de `audio.js` (nunca cria outro `AudioContext`). Exposto em `window.FX`; um erro nele não derruba o jogo. |
| `texto.js` | `Texto.fonte`, `Texto.sombra` (texto com sombra de 1 px) e `Texto.contorno` (texto com contorno), usados por todas as telas do canvas. |
| `caos-visual.js` | Desenho e som dos eventos do caos: gelo, queda de energia, rave, café e anúncios (`CaosVisual({tone, banner})`). |
| `emotes.js` | Balões, roda, chuva, coro e som dos emotes (`Emotes({...})`). |
| `resultado.js` | Tela de resultado: pódio, vexame, tabela, miniaturas e votação do próximo mapa (`Resultado.draw`; `fecha` apaga os cartões clicáveis ao sair da tela). |
| `audio.js` | Único `AudioContext` da aba (criado no primeiro toque/tecla) e sons básicos (`audioInit`, `noise`, `tone`, `sfxShot(v, arma, pan)`, `sfxHit`, `sfxKill(meu)`); os três `sfx` tocam pelo `som.js`. `noise`/`tone` crus ficam só para a explosão da granada (som antigo, de propósito). Também cuida do quadro **SOM** da tela inicial: botões `[data-cue]` (Tiro usa `sfxShot`; Granada é o som antigo de propósito) e `homeSound()`, que liga `#homeVolume`/`#homeMute` às mesmas preferências do menu (`#volume`/`#mute` do `painel.js`) e ressincroniza ao passar o mouse. Expõe `AudioJogo.context`. |
| `som.js` | Motor de som sintetizado (sem arquivos): `Som.play(nome, {pan, vol, far, delay, ...}, ac?)` toca um som da tabela `CUES` e `Som.tone(f0, f1, dur, vol, tipo, atraso)` é o bipe genérico (anúncios, chapéu, caos, emotes) com timbre suave. Envelopes sem estalo, filtros que varrem, ruído rosa/branco em cache, distorção leve nos tiros, corda dedilhada (besta), sino (abate, conquista), "lead" de 8 bits filtrado, eco curto (convolver) e compressor no fim; `far` abafa e abaixa quem está longe. Um tiro diferente por arma (`SHOT`), passos por tipo de chão do mapa (`SURFACE`: terra, areia, pedra, grama) e ganho calibrado por som (`GAIN`, `GUN_GAIN`). Exposto em `window.Som`; carregado antes de `action.js`. |
| `png-leitor.js` | Leitor de PNG puro (também roda no Node): `partes(bytes)` valida e separa os blocos, `pixels(info, dados)` desfaz os filtros e devolve RGBA, `ler(bytes)` descomprime com `DecompressionStream`. Lê os bytes direto, sem canvas, para as cores com alfa 253/254 chegarem exatas. Exposto em `window.PNGLeitor`; carregado antes de `skins.js`. |
| `arte/personagens/` | Folhas PNG dos personagens (uma por opção do editor) e o manifesto `personagens.json`. Formato e fluxo de trabalho em [`ARTE-PERSONAGENS.md`](ARTE-PERSONAGENS.md). |
| `sons.html` | Mesa de som (`/sons.html`): um botão para cada som do jogo, com volume, distância e lado, para ouvir e comparar. Não é usada pelo jogo. |
| `hd2d.js` | Base visual HD-2D (pura, também roda no Node): `grid(w, h)` (grade autoral com regiões e atalhos `P/D/R/E/RR/L`), `finish(grade, {flip, flash})` (espelha, luz por região, luz de contorno, contorno colorido e AA → RGBA), `ramp`, `mix` e `shadow(ctx, x, y, raio, altura)` (sombra oval em subpixels). Exposto em `window.HD2D`; carregado logo depois de `shared.js`. |
| `volume.js` | Motor do estilo v3: formas (elipse, cápsula, união, corte), dois ossos e a tela por camadas que pinta cada parte em 5 tons com risco de contato. Usado por `zumbis.js` e por `ferramentas/personagem-v3.js`. Exposto em `window.Volume`. |
| `zumbis.js` | Desenho dos três zumbis (`Zumbis.desenha(tipo, variação, quadro, pedaço)`; o pedaço, opcional, é `cabeca`, `tronco` ou `pernas`), grades puras que rodam no Node. |
| `skins.js` | Personagens e zumbis: opções, normalização e migração do visual, poses (`poseOf`), grades puras dos sprites acabadas por `hd2d.js` (`buildPlayer` monta o jogador a partir das folhas PNG de `arte/personagens/`; `buildZombie` vem de `zumbis.js`), cache de canvas e editor da tela inicial. Carrega a arte com `png-leitor.js` (`SKINS.pronto()`, `SKINS.recarregar()`); sem arte, o jogador não é desenhado. Cores da roupa lidas de `shared.js`. Exposto em `window.SKINS` (`draw`, `zombie`, `arm`, `tone`). |
| `painel.js` | Preferências (`pp_*`; também troca o texto "Botão esquerdo/direito" dos controles da tela inicial quando `reverse` muda: `#keyAim`, `#keyFire`) e mostra o aviso `#touchWarn` na tela inicial quando o aparelho só tem toque (`pointer: coarse` sem `any-pointer: fine`), radar e a lista de zumbis da horda para desenhar (`Painel.enemies` devolve `{y, draw}`; o `game.js` ordena zumbis e jogadores pela altura na tela). |
| `queda.js` | Morte e tranco do tiro (só visual). Guarda o último `hit` de cada um para saber a direção; no `kill`, o jogador voa para longe do tiro, quica e fica estirado até renascer, com o chapéu rolando à parte (`jogador`), e o zumbi desmonta em cabeça, tronco e pernas (`pecas`, no máximo 24). `tranco` empurra o desenho por 0,12 s e `dor` liga a careta por 0,16 s. `corpo`, `chapeu` e `desmonte` são funções puras do tempo; o replay da killcam usa `replay`. Nada atravessa parede. Com "Reduzir tremor e efeitos" o corpo já aparece caído e não há tranco. Exposto em `window.Queda`. |
| `killcam.js` | Câmera de abate: holofote em quem te abateu, cartão no estilo dos mockups v2 (faixa vermelha com o título e aviso, arma desenhada num nicho, ou caveira para monstros da horda, nome de quem abateu e a vida que sobrou numa barra) e replay de 2 s com os estados guardados em `snaps`, numa moldura de bronze com selo REPLAY. Sem `hud.js` volta ao cartão antigo. Exposto em `window.Killcam` (`start`, `world`, `hud`, `stop`, `active`); o `game.js` chama por `kc()`, que não deixa um erro derrubar o jogo. |
| `perfil.js` | Perfil na tela inicial (lê `/estatisticas?nome=`), com as conquistas (barra de progresso e um cartão por conquista: emblema grande, nome e a data, ou "bloqueada"), e o diálogo do Hall da Vergonha (um cartão por categoria com o emblema e o pódio numerado: 1º ouro, 2º prata, 3º cobre). O visual fica no CSS do `index.html`. Exposto em `window.Perfil` (`load`, `render`, `hall`). |
| `tutorial.js` | Tutorial da Faísca no treino: 8 passos (andar, tiro, faca, arremesso, pulo, dash, arma de caixa, emote) detectados pelo estado e pelos eventos. Painel no canto superior esquerdo (fica transparente com `window.hudFade` quando o próprio boneco está atrás dele); Enter pula. Manda `tutorial` ao servidor para acalmar a Faísca. Exposto em `window.Tutorial` (`onState`, `onEvent`, `hud`, `restart`, `active`, `step`); o `game.js` chama por `tut()`. |
| `action.js` | `actionSound(ac, som, pan, volume)`: sons posicionais de ação; manda tudo para o `som.js`, menos a granada armada (`armed`), que continua com o som antigo. Também os passos (`hearMovement`). |
| `objetos.js` | Objetos do cenário com volume em 5 tons (usa `volume.js` e `hd2d.js`), 3 subpixels por pixel do mundo. Velho Oeste: casa (3 cores), saloon, xerife, barris, carroça, cacto (2), feno e poço. Praia: barco, quiosque, guarda-sol (4 cores), coqueiro, castelo e torre. Cemitério: capela, cripta, anjo, lápide (3 formas, com ou sem velas), túmulo (fechado ou entreaberto), árvore (2) e abóbora (2). Fazenda: celeiro e fardos. Porto: contêiner (6 cores), guindaste, caixas (2) e tambores (2). Parque: carrossel, roda-gigante, tenda, barraca (5), xícara (5), balões e lixeira. Estação: vagão (4 cores), locomotiva, pilar, banco (2), banca e bilheteria. Cidade: carro (6), prédio (4), floreira e barreira (estes três são objetos em `shared.js`, mas voltam a ser a parede do tema quando uma granada abre um pedaço). `desenha(tipo, W, H, idx)` devolve a grade pura; `pinta` usa a imagem em cache; `adianta(mapa)` prepara uma imagem que falta por vez e `aquece` faz isso na tela inicial (para durante a partida) e `pressa(mapa, feito)` passa na frente o mapa escolhido na sala, antes da miniatura dela, para o mapa não travar ao abrir. A área de colisão é a mesma de antes. Exposto em `Objetos`; carregado antes de `temas.js`. |
| `public/paredes.js` | Muros, cercas, pedras e cerca viva com volume em 5 tons (não confundir com o `paredes.js` do servidor). Cada quadradinho é um desenho escolhido pelos vizinhos (`escolha(def, grid, i, j)`: lados ligados, quinas, variação de 0 a 7): do lado ligado a forma passa da beirada e é recortada rente, sem fresta. `muro` faz topo e face (Estação, Cidade, Cemitério, Porto); `cerca` (Velho Oeste e Fazenda) e as pedras da Praia deixam ver o chão e têm sombra própria (`solta`). `RESTO` diz o material e a cor do que sobra de um objeto grande aberto por granada. `Objetos.adianta` também prepara estes desenhos (6 por vez, ~2 ms cada). Exposto em `window.Paredes`; sem ele, `temas.js` usa a parede simples do tema |
| `temas.js` | Pintura dos 8 mapas (Velho Oeste, Estação, Praia, Cemitério, Porto, Parque, Fazenda, Cidade): chão, parede e cada objeto, no estilo dos mockups v2 (texturas em meio pixel, objetos com contorno, luz e sombra próprios). Só usa retângulos (`k.r`, `disc`, `wedges`, `txt`), para o teste sem navegador. Também o clima de cada lugar (`look`: escuridão, cor da luz e das partículas) e os pontos de luz dos objetos (`lights`), usados pela iluminação de `visuals.js` (`look.sun` dá a cor da luz direcional; a Cidade é fim de tarde e o Cemitério, noite de lua com velas nos túmulos). Os objetos são pintados por `objetos.js`; o desenho simples daqui fica de reserva. Exposto em `Temas`; carregado antes de `ambiente.js`. |
| `ambiente.js` | Camada de cenário: chama `Temas.paint` (o desenho antigo só fica para mapa sem tema), miniaturas dos mapas e os bichos que fogem dos jogadores (aves desenhadas por `Cenario.drawBird`). |
| `cenario.js` | Cenário HD-2D sobre o mapa (usa `hd2d.js`): `finish(g, G)` no fim de `paintMap` (sombra projetada de paredes e objetos altos conforme a luz do lugar em `SUN`, luz no topo das paredes, sombra de contato e grão do chão — objetos baixos que o tema desenha inteiros, como lápides e carros, ficam sem essa moldura de bloco; funciona com o clip do redesenho parcial) e, por quadro, `water` (Praia: reflexo, brilhos, espuma, ondinhas), `rubble` (entulho e rachaduras), `item` (cura e raio), `supply` (caixa e paraquedas), `grenadeShadow` e `drawBird`. Sprites em cache (até 400). Exposto em `Cenario`; carregado depois de `ambiente.js`. |
| `arsenal.js` | Armas HD-2D (usa `hd2d.js`): grades puras das 14 armas, da faca, do chicote, da motosserra (2 quadros), da espada e da granada (`grid(id, vflip)`), com a peça principal na cor da arma. `hand(ctx, arma, flip)` desenha na mão (o contexto já girado para a mira; para a esquerda usa a versão espelhada na vertical antes da luz), `blade(ctx, id, x0, flip)` lâminas e granada, `ground` arma solta no chão, `drawIcon`/`widthOf`/`bbox` para HUD e feed, `url` imagem recortada para a tela inicial. Exposto em `Arsenal`/`window.Arsenal`; carregado depois de `cenario.js`. |
| `impacto.js` | Partículas de impacto (só visuais): `spark` (faíscas aditivas com rastro), `smoke` (fumaça/poeira em 1/3 px com lado iluminado), `chips` (lascas com gravidade, quique e sombra), `word` (onomatopeia de quadrinho: TONG!, PLAFT!), `draw(ctx, dt, leve)` e `clear()`. Limites por tipo; "Reduzir tremor e efeitos" corta pela metade e tira a fumaça dos tiros. Exposto em `window.Impacto`. |
| `hud.js` | Interface HD-2D no estilo dos mockups v2: `ribbon` (faixa de título com pontas e rebites, usada no título do resultado e no selo VOTADO!), `panel` (fundo ardósia `#1a2130`, moldura de bronze com luz em cima/esquerda e sombra embaixo/direita, filete escuro, faixa de destaque e, nos painéis com 11+ subpixels de altura, cantoneiras em L com rebite dourado), `bar` (calha escura, três tons, reflexo de vidro, ponta iluminada, marcas e rastro do dano), `icon` (ícones do HUD), `badge`/`drawBadge`/`badgeUrl` (emblemas redondos com aro em bisel: conquista `ouro` com tachas, prêmio/categoria `vexame` em cobre amassado com azinhavre e bloqueado `apagado` em cinza; `BY_TITLE` liga os títulos do servidor aos desenhos) e `home()` (mapa sorteado ao fundo da tela inicial e armas desenhadas na lista de suprimentos). Exposto em `window.Hud`. |
| `rooms.js` | Diálogos de criar e entrar em sala: mapa inicial, modo, modificadores, lista de salas. Nome da sala em branco vira "Sala de <seu nome>" (aparece como exemplo no campo). |
| `index.html` | Tela inicial (editor do personagem, perfil, suprimentos, controles e quadro SOM), diálogos e ordem de carga dos scripts. O bloco CSS "Mockups v2" no fim do `<style>` dá o visual dos mockups: variáveis `--slate`/`--bronze`/`--gold`, painéis ardósia com moldura de bronze e rebites nos cantos, logo em dourado, títulos em faixa, botões coloridos (laranja = ação principal, azul = secundária, vermelho = Hall da Vergonha) e setas douradas no editor do personagem. Os textos das armas e regras na tela inicial são escritos à mão: ao mudar uma arma em `shared.js`, confira a lista (o lança-chamas tem `pierce: 3`, ou seja, até 4 alvos). |

**Raiz**

| Arquivo | Responsabilidade |
|---|---|
| `salas.js` | Versões de `desenvolvimento/`: `testar`, `publicar` e `iniciar` (ver seção 8). |

## 2. Simulação e rede

- **Passo fixo:** cada comando de entrada vale `C.STEP = 1/60` s de movimento. O cliente agrupa os passos acumulados e envia em lotes (`{t:'in', c:[...]}`).
- **Orçamento:** o servidor dá a cada jogador um "orçamento" de tempo que cresce com o relógio real (máximo 0,25 s). Comandos além disso são descartados, o que impede andar mais rápido mandando comandos demais.
- **Física compartilhada:** `G.step(estado, bits, dt)` move `{x, y, jump, jcd, dc, hv}` com colisão por caixa (`boxHitsWall`). O dash e o pulo também estão nela. `hv` (carregando bandeira) reduz a velocidade e bloqueia o dash.
- **Sem comandos:** se um jogador não manda comando há mais de 0,25 s (aba escondida, travou ou trapaça), o servidor solta o gatilho (`bits = 0`) e deixa o pulo terminar pelo relógio, senão ele ficaria invulnerável no ar.
- **Reconexão:** quem volta com o mesmo `token` recupera placar, estatísticas da partida (`ghostOf`) e, se estava vivo há menos de 60 s, a vida, o lugar e a arma (sem cura nem proteção de graça).
- **Servidor:** um `setInterval` de 1000/60 ms chama `tick(dt, agora)` em cada sala. `update()` simula e `broadcast()` envia o estado a todos os jogadores.
- **Predição e reconciliação:** o cliente aplica os próprios comandos na hora. A cada estado, parte da posição oficial e reaplica os comandos ainda não confirmados (`q` = último comando confirmado). Diferenças pequenas são suavizadas.
- **Interpolação:** os outros jogadores e as balas são desenhados com atraso, entre dois estados recebidos. O atraso é adaptativo (`interpMs`): o cliente guarda quanto cada estado chegou atrasado em relação ao mais rápido (últimos ~3 s) e usa `intervalo entre estados (33 ms) + 90º percentil + 5 ms`, de 50 ms (`INTERP_MS`, LAN limpa) até 200 ms (`INTERP_MAX`). Sobe rápido e desce devagar, para não dar solavanco. Com atraso fixo de 50 ms, num 4G simulado (100 ms ± 30) os outros ficavam parados em ~18% dos quadros e depois pulavam; com o adaptativo, ~6% e quase sem pulos. Só o cliente muda: o servidor não compensa atraso.
- **Rede ruim (medido):** com o WebSocket do navegador atrasado, oscilando e travando, a predição do próprio boneco fica firme (correções < 1 px até 200 ms ± 60). Travadas acima de 0,25 s podem gerar uma correção maior, porque o `budget` anti-aceleração (`partida.js`) guarda no máximo 0,25 s de comandos e descarta o excesso que chega de uma vez. Queda de até 8 s volta sozinha; acima disso o servidor fecha a conexão (`IDLE_TIMEOUT`) e o cliente reconecta na mesma sala.
- **Relógio:** o cliente estima a diferença para o relógio do servidor usando `ts` dos estados. O ping vem de `ping`/`pong` a cada segundo.

### Bits de entrada (`G.B`)

`U 1, D 2, L 4, R 8, FIRE 16, AIM 32, JUMP 64, RELOAD 128, THROW 256, DASH 512, TAKE 1024, SWAP 2048, KNIFE 4096`

Um comando é `[seq, bits, ângulo, alcance?]`. O alcance só vem com `THROW`.

## 3. Protocolo WebSocket

Todas as mensagens são JSON com o campo `t`.

O parser (`ws.js`) segue o RFC 6455 no lado do servidor: quadros do cliente precisam de máscara e mensagens podem vir fragmentadas (FIN/continuação), somando no máximo 64 KB por mensagem; continuação órfã ou nova mensagem no meio de um fragmento derruba a conexão. Quadros de controle (close/ping/pong) têm no máximo 125 bytes e não podem ser fragmentados. O close é ecoado vazio e encerra; o pong só é respondido se o buffer de escrita estiver abaixo de 64 KB (cliente lento). Erro de protocolo encerra a conexão.

**Compressão (`permessage-deflate`, RFC 7692).** Os navegadores oferecem a extensão sozinhos; o `server.js` aceita com `server_no_context_takeover; client_no_context_takeover` (cada mensagem comprime e descomprime sozinha, sem memória de contexto por conexão). O cliente do jogo não muda, nem as mensagens JSON. O servidor comprime as mensagens de texto a partir de 128 bytes (nível 6) e liga o bit RSV1. Mensagens comprimidas do navegador são descomprimidas no parser com teto de 64 KB no texto final (`maxOutputLength`: uma "bomba" pequena que vira 64 KB+ derruba a conexão). RSV1 sem negociação, RSV2/RSV3, controle comprimido ou deflate inválido também derrubam. Medido: com 16 jogadores o estado tem ~5,2 KB e vira ~1 KB (~5×); a saída do servidor cai de ~28 para ~6 Mbit/s, ao custo de ~50 µs por mensagem (~2,4% de um núcleo). Com 4 jogadores, ~3,6×.

**Carga do servidor (medido em dez/2026, em processo):** 16 jogadores atirando numa sala custam ~0,05–0,1 ms por passo (orçamento: 16,7 ms); 4 salas cheias, ~0,25 ms; a IA da horda na onda 10 com 4 jogadores (32 zumbis), ~0,01 ms. O limite prático de uma LAN cheia é a rede, não a CPU.

Limites por computador (IP): **12 conexões simultâneas** e **4 salas criadas**. Ao estourar, o servidor manda `roomError` com o texto em português e encerra a conexão; fechar uma aba/sala libera a vaga. Entrar em sala existente não conta como criar.

### Cliente → servidor

| `t` | Campos | Quando |
|---|---|---|
| `join` | `name`, `token` (identifica a aba), `room`, `skin` (até 10 inteiros), `color` | Ao conectar. `room = {mode:'create', name, game}`, `{mode:'join', id}` ou `{mode:'resume', name, game}`. Sem `room`, entra na sala "Principal" (clientes antigos). |
| `in` | `c`: lista de comandos (máx. 30 por mensagem) | A cada quadro com comandos. |
| `vote` | `map`: índice do mapa | Tela de resultado. |
| `emote` | `i`: índice em `C.EMOTES` (0 a 11; os 3 últimos são ícones desenhados em `emotes.js → ICONS`) | Roda na tecla T ou teclas 1 a 9 (máximo 1 a cada `C.EMOTE_CD` = 1,2 s). Novos emotes entram sempre no fim da lista. |
| `tutorial` | `on`: tutorial aberto (`true`) ou fechado | Ao abrir e ao fechar o tutorial do treino. Só vale no treino (o servidor liga `bot.calm`); fora dele é ignorada. |
| `ping` | `ts` | A cada segundo. |
| `err` | `msg` | Erro de JavaScript no navegador; aparece no console do servidor como `[erro no navegador de ...]`. |

`game = {mode, mods, map}` é validado por `modos.normalize`. Um modo desconhecido vira `ffa`, modificadores não permitidos são descartados e um mapa inválido vira 0 (Velho Oeste).

### Servidor → cliente

| `t` | Campos |
|---|---|
| `welcome` | `id`, `name` (pode ganhar sufixo se o nome estiver em uso), `build` (versão), `map`, `room: {id, name, game}` |
| `state` | Estado completo, 60 vezes por segundo (abaixo) |
| `pong` | `ts` |
| `roomError` | `text`: sala fechou, nome inválido ou em uso, ou limite por computador (12 conexões / 4 salas) |
| `replaced` | Outra conexão com o mesmo `token` entrou no lugar desta (aba duplicada copia o `sessionStorage`). O cliente gera um token novo e, ao reconectar, vira outro jogador |

### Campos do `state`

| Campo | Conteúdo |
|---|---|
| `q` | Último comando deste jogador aplicado pelo servidor |
| `ts` | Relógio do servidor (ms) |
| `p` | Jogadores: `id, n` (nome), `c` (cor), `sk` (visual), `x, y, a` (ângulo), `hp, al` (vivo), `k, d` (abates e mortes; no treino, os do treino), `dc` (recarga do dash), `shield, am` (munição da pistola), `rl` (recarregando), `reloadLeft, rs` (segundos para renascer), `m` (mirando), `j, jc` (pulo e recarga), `sp` (proteção de nascimento), `ip` (protegido por inatividade), `zz` (dorminhoco: `C.SLEEP` s sem tecla, botão nem giro da mira), `qm` (1 = queimando), `gc` (recarga da granada), `boost, kn` (recarga da faca ou lâmina), `gun, special, rounds`, `bl, bu` (lâmina da caixa e usos restantes; ausentes com a faca), `tm` (time 0/1), `sc` (pontuação do modo), `kf` (só faca na mão), `hv` (carregando bandeira), `vx, vy` (velocidade; só quando escorrega: clima ou poça no mapa), `kx, ky` (empurrão da bexiga, enquanto dura) |
| `b` | Balas: `[id, x, y, vx, vy, arma]` |
| `drops` | Armas e caixas no chão: `[x, y, item, munição ou usos, queda, vida, usada]`. `item` ≥ 0 é arma (`C.GUNS`); negativo é lâmina (`C.BLADES[-item]`). Use `C.itemOf(item)` |
| `nextDrop` | Segundos até a próxima caixa |
| `walls` | Paredes abertas: `[id do tile, décimos de segundo até reconstruir]` |
| `g` | Granadas: `[x, y, pavio]`; `[x, y, pavio, 1]` = granada caindo do céu (os primeiros `C.SKY` s são a queda) |
| `su` | Surpresa da partida atual (índice em `C.SURPRESAS`), se houver |
| `cl` | Clima da física, quando não é o normal: `{slip, jump, speed}` (ver `C.CLIMA`). O cliente aplica com `G.setClima` antes de prever |
| `pd` | Poças da bexiga: `[x, y, raio, segundos]`. O cliente aplica com `G.setPuddles` antes de prever (dentro da poça o `step` escorrega) |
| `hat` | Chapéu: `[x, y, id do dono (0 = no chão), segundos para o próximo ponto]`. Ausente sem o modificador ou antes de aparecer |
| `cx` | Evento do caos: `[índice em C.CAOS, 0 aviso / 1 valendo, segundos]`. Ausente sem o modificador ou sem evento |
| `practice` | Treino com o bot |
| `zone` | `[x, y, espera, tempo, progresso do escudo, cor de quem domina, 1 se dá pontos]` |
| `items` | Curas e raio: `[x, y, é raio, recarga]` |
| `map` | Índice do mapa atual |
| `match` | `[fase (0 jogo, 1 treino, 2 resultado), tempo, meta, segundos para a próxima partida]` |
| `res` | Só na fase de resultado: `reason, why, mode, map, win {n, c, team?}, ts, unit, rows[], choices[]` (índices de mapa; `-1` = cartão SURPRESA), `votes[], mine, awards[]` (prêmios do vexame: `{t, d, n, c}`, ver `awardsOf` em `partida.js`) |
| `md` | Dados do modo: `id, mods, hp` (vida máxima), `pr` (treino), `ts` (placar dos times), `fl` (bandeiras `[x, y, portador, em casa, segundos para voltar]`), `rd` (eliminação: `[rodada, fase 0/1/2, segundos, último vencedor]`) |
| `e` | Eventos deste tick (abaixo) |

### Eventos (`state.e`)

| `t` | Significado |
|---|---|
| `shot`, `spark` | Disparo; bala batendo na parede (`slap` no chinelo; o lança-chamas e a bexiga não soltam faísca) |
| `splash` | Bexiga estourou em `x, y` (`owner`); `ids` = quem foi empurrado |
| `hit` | Dano: `id` (vítima), `owner`, `amount`, `angle`, `blast`, `knife` (golpe de lâmina), `sh` (dano que o escudo segurou; o cliente toca o "TONG!"), `w` (arma de fogo que acertou), `bl` (lâmina da caixa), `bn` (1 = dano da queimadura: sem `angle`, sem tranco) |
| `kill` | Abate: `killer, kc, victim, vc` (nomes e cores; cores do time nos modos com times) e `kid, vid` (ids do matador e da vítima; monstros da horda têm id negativo; `kid = 0` para granada do céu ou matador sem id). O cliente usa `kid`/`vid` para sequência, abate múltiplo, `killedBy` e câmera de abate; os nomes ficam só na exibição. `blast`, `knife`, `revenge` (1 vingança, 2+ vingança dupla; só entre jogadores, nunca com monstros da horda), `king` (a vítima era a única líder em abates), `lost` (sequência perdida, quando ≥ 3), `slept` (a vítima estava dormindo), `w`, `bl` (arma ou lâmina do abate; o feed mostra a `tag`) |
| `apagou` | A água apagou a queimadura de `id`, em `x, y` |
| `slash` | Golpe de faca ou lâmina (`hit` se acertou alguém; `w` = lâmina da caixa) |
| `broke` | A lâmina `bl` do jogador `id` acabou e ele voltou para a faca |
| `throw`, `blast` | Granada lançada; explosão |
| `jump`, `dash` | Pulo; arrancada (com início e fim) |
| `incoming`, `land`, `equip` | Caixa anunciada; caixa no chão; arma pega (também ao subir de arma na corrida) |
| `pickup`, `shield` | Cura ou raio; escudo ganho na zona |
| `flag` | Bandeira: `act` = `take`, `drop`, `capture` ou `return`; `team` (dono da bandeira), `name`, `by` |
| `round` | Eliminação: `act` = `prep`, `go` ou `end`; `n`, `team` (vencedor, -1 se empate), `timeUp` |
| `msg` | Texto para o feed (entrou, saiu, trocou de time...) |
| `emote` | Emote de um jogador: `id, i` |
| `chorus` | Coro: o mesmo emote `i` de duas pessoas ou mais (`ids`) em até `C.CHORUS` s; no máximo um por emote a cada 2,5 s. No treino a Faísca repete o emote do jogador (50%, entre 0,25 e 0,75 s depois) |
| `say` | Fala livre num balão: `id, text` (a Faísca no treino; no máximo 1 a cada 2,5 s) |
| `matchstart`, `matchend` | Nova partida (`map`, `mode`, `su` = surpresa); fim (`winner`, `wc`, `reason`) |
| `hat` | Chapéu: `act` = `spawn` (`x, y`), `take` (`id`), `steal` (`id` roubou de `from`), `drop` (`id`, `x, y`) ou `point` (`id` ganhou +1) |
| `conquista` | Conquista nova: `id` (jogador), `k` (id em `C.CONQUISTAS`). Só quem ganhou vê o aviso |
| `caos` | Evento do caos `i`: `act` = `warn` (3 s antes), `go` ou `end`. Abate por granada do céu tem `killer: 'O CÉU'` e `kid: 0` |

### HTTP

- `GET /salas` devolve a lista de salas com jogadores: `{id, name, game, count, map, mapIndex, results, mode, mods}`.
- `GET /estatisticas?nome=X` devolve `{eu, vergonha}`: o registro do nome (ou `null`) e as categorias do Hall da Vergonha (`[{t, top: [{n, d}]}]`).
- Os demais caminhos servem arquivos de `public/` (`/` vira `index.html`).

## 4. Mapas

Os mapas ficam em `C.MAPS` (`shared.js`). **Mapas novos entram no fim da lista**, porque salas e votos guardam o índice. O índice 0 (Velho Oeste) é o padrão para salas sem mapa.

Cada mapa é montado por `place(name, theme, {blocks, props, lanes, ...pontos})` sobre uma grade de borda fechada:

- `blocks`: retângulos `[x, y, w, h]` de parede no estilo do tema (cerca, tijolo, rocha, sebe...).
- `props`: objetos `[x, y, w, h, tipo]`. Bloqueiam como parede e o cliente desenha cada um inteiro (`temas.js`). Se uma granada abrir qualquer tile do objeto, o desenho inteiro dá lugar a destroços do mesmo material (`public/paredes.js`) até reconstruir.
- `mirror(lista)` copia a metade esquerda para a direita, para os dois lados ficarem iguais.
- Os nascimentos são fixos (`SPAWNS`, 5 de cada lado); `place` recusa obstáculo em cima de um nascimento.
- `theme` escolhe o desenho; `sea` (Praia) diz até que linha o chão é mar raso. **Tema novo precisa de um tipo de chão em `SURFACE` (`som.js`)** para os passos; o `som.test.js` falha se faltar.

| Campo | Regra |
|---|---|
| `name` | Nome exibido |
| `rows` | 24 strings de 40 caracteres: `#` parede, `.` chão, `S` nascimento. Borda toda de parede e chão todo conectado. Pelo menos 4 `S` em cada metade (esquerda: colunas 0–19). |
| `zones` | 4 posições da zona (escudo ou domínio), usadas em rodízio |
| `pickups` | 5 posições: 4 curas e, **por último, o raio** de tiro rápido |
| `bases` | `[vermelha, azul]`; a vermelha na metade esquerda e a azul na direita |
| `sites` | Cerca de 10 pontos de entrega das caixas, com 7 px livres em volta |
| `lanes` | `{rows: [[a, b]...], cols: [[a, b]...]}`: caminhos desenhados no chão (rua, trilho, calçadão, trilha de cascalho). Padrão: linhas 11–12 e colunas 19–20. |

**Visual HD-2D do cenário (`cenario.js`).** A camada do mapa continua pré-desenhada (`paintMap`); `Cenario.finish` acaba a camada com a luz do tema (`SUN[tema] = {dx, dy, a, col}`: direção, força e cor da sombra). A sombra projetada é feita num canvas auxiliar (silhuetas das paredes e dos objetos altos deslocadas, recortadas das próprias paredes e tingidas), em duas camadas para ficar macia. Como tudo depende só dos tiles, o redesenho parcial (paredes quebradas) dá o mesmo resultado pixel a pixel que o redesenho completo. Por cima, a cada quadro, `visuals.js` aplica a camada de luz (1 px por pixel do mundo): escuridão do tema, luz direcional suave do canto de cima/esquerda, poças de luz dos postes e velas com chama que tremula, brilho aditivo dos tiros na cor da arma e, na Queda de energia, lanterna em cone para onde cada jogador mira e luzes vermelhas de emergência.

As coordenadas estão em tiles. `loadMap()` passa zones, pickups, sites e bases por `snapFloor` (chão mais próximo) e expõe `G.ZONES`, `G.PICKUPS`, `G.SITES`, `G.BASES` e `G.LANES`. A troca de mapa reaproveita o mesmo array `MAP`, então quem guardou a referência continua vendo o mapa certo. As paredes quebradas são devolvidas antes da troca (`walls.reset()`).

**Mapa inicial:** `game.map` escolhido ao criar a sala. `partida.js` chama `G.loadMap(game.map)` antes de criar zona, curas e bases. O treino com o bot usa o mesmo mapa.

**Votação:** no fim da partida, `choices` traz até 6 mapas (`voteChoices`: nunca o atual; sorteio com os 3 últimos jogados por último; em ordem crescente) e o `-1` do cartão SURPRESA. A tela mostra até 3 opções em cartões grandes; acima disso, uma grade (4 por linha com mais de 6 cartões). As teclas 1–9 votam.

## 5. Modos e modificadores

As definições estão em `C.MODES` e `C.MODS` (`shared.js`). Cada modo tem `id, name, short, teams, limit, time` (0 = sem relógio), `unit, desc` e, no domínio, `zone`. `C.modsFor(id)` diz quais modificadores valem no modo; na `corrida`, só `umtiro` e `vidabaixa`.

`modos.js → createRules(game, ctx, practice)` devolve o objeto `rules`, que a partida consulta:

| Gancho | Uso na partida |
|---|---|
| `start()` | Nova partida: zera placar, equilibra times, posiciona bandeiras, prepara a rodada 1 |
| `join(p, ghost)`, `joined(p)`, `leave(p)` | Entrada (time, pontos guardados de quem reconecta), espera na eliminação, bandeira solta ao sair |
| `beforeSpawn`, `spawned`, `canRespawn` | Rebalanceamento, arma da corrida, proteção na preparação, sem renascer na eliminação |
| `canFire`, `canMelee`, `canThrow`, `canSwap`, `knifeHand` | O que cada jogador pode fazer agora |
| `friendly(a, b)`, `colorOf(p)` | Fogo amigo e cor no feed |
| `onKill(k, v, como)` | Placar dos times, subida e queda de arma na corrida, bandeira caída |
| `hold(dono, dentro, dt)` | Pontos do domínio |
| `update(dt)` | Bandeiras e rodadas |
| `finished()`, `rank`, `score`, `winner`, `why`, `teamScores`, `state()` | Fim da partida, ordem do resultado, pontuação mostrada e dados `md` |
| `bonus(p, n)` | Pontos extras (chapéu): no `ffa` somam aos abates (`p.bonus`; `score` passa a mostrar abates + bônus), nos times vão ao placar do time e no domínio a `p.score` |
| Propriedades | `hp, lethal, supplies, infinite, strictSides, zonePoints, zoneTime, zoneGap` |

No **treino** (sozinho com o bot), `practice = true`: vale sempre "todos contra todos", mas com os modificadores da sala. Quando entra o segundo humano, o bot sai e começa uma partida nova com o modo da sala.

### Cartão SURPRESA

- `C.SURPRESAS` (`shared.js`) descreve cada surpresa com `gun`, `infinite`, `blade`, `clima`, `mods`, `caos` e `not` (modos em que não sai). `C.surprisesFor(game)` filtra por modo e pelo "Só faca". **Novas sempre no fim.**
- `endMatch` põe `-1` no fim de `match.choices` quando há surpresa possível. Se `-1` vencer, `startMatch(mapa sorteado, surpresa sorteada)`. A surpresa dura até a próxima `startMatch`.
- Durante a surpresa, `partida.js` cria as regras com o jogo "efetivo" (`effective()`: modificadores da sala + os da surpresa), aplica `gun`/`blade` em `spawn`, recarrega a arma infinita e usa `G.climaBase` (clima que os eventos do caos não apagam). O caos recebe `rate` 2 no caos dobrado. `_startMatch(mapa, surpresa)` existe para os testes.
- Cliente: cartão "?" na votação (`surpriseCard`), anúncio no `matchstart` e pílula no topo. As pílulas (surpresa, caos, chapéu) se empilham embaixo do painel.

### Chapéu roubável

- `C.HAT = { first, every, reach }` e `C.HAT_MODES` (`shared.js`); `C.modsFor` só oferece `chapeu` nesses modos (nunca na horda).
- `partida.js` cria o chapéu com `openSpot()` (tile aberto longe dos jogadores), chama `chapeu.onKill(vítima, assassino)` depois de cada abate e `reset()` no início e no fim da partida. Quem sai da sala ou morre sem assassino derruba o chapéu onde estava.
- Prêmio `REI DO CHAPÉU` em `AWARDS` (`hatTime`). `bonus` e `hatTime` voltam com quem reconecta (`ghostOf`).
- Cliente: `visuals.js` desenha o balde no chão (com queda ao aparecer), o "+1", os anúncios e a pílula do topo; `game.js → drawTag` põe o balde na cabeça (`FX.drawBucket`) e sobe nome e vida. O radar mostra o chapéu para todos.

### Eventos do caos e clima

- `C.CAOS` (`shared.js`) lista os eventos: `id, name, desc, color` e, se mudam a física, `clima`. **Eventos novos entram no fim** (o estado manda o índice).
- `C.clima` vale para a partida inteira (cada sala tem a sua instância de `createGame`). `C.step` usa `slip` (aceleração por segundo; 0 = velocidade imediata, como antes), `jump` (multiplica a duração e a altura do pulo) e `speed`. Com o clima normal, `step` dá exatamente o mesmo resultado de antes.
- `caos.js` chama `G.setClima` só durante o evento e no fim da partida (`reset`) devolve o normal. `partida.js` expõe `_caos` (com `start(i)`) para os testes forçarem um evento.
- No cliente, `caos-visual.js` cuida dos anúncios, sons, gelo, rave e café; `visuals.js` desenha a contagem no topo e o apagão (pela camada de luz: lanterna em cone na direção da mira e luzes de emergência); `game.js` desenha a granada caindo.

### Armas e lâminas

- **Armas de fogo** ficam em `C.GUNS` (`shared.js`). **Armas novas entram no fim**, porque a arma inicial da sala, as caixas e o estado guardam o índice. Campos opcionais: `pellets`, `bounces`, `pierce`, `aimSpread` (espalha mesmo mirando), `slap` (faísca com "tlec"), `flame` (sem faísca na parede), `explode` + `power` (o projétil vira explosão em `partida.js`), `splash` (bexiga: sem dano; `splash()` em `partida.js` empurra com `kx, ky` e cria poça, ver `C.SPLASH`) e `tag` (rótulo no feed). Arma com o cano dentro da parede não solta bala, mas `explode`/`splash` estouram ali mesmo.
- **Empurrão e poças** ficam no `C.step` (como o clima): `kx, ky` somam ao movimento e caem rápido; dentro de `C.puddles` a aceleração escorrega. A arrancada é reconhecida pela recarga armada no passo (`dc === DASH_CD`), não pela distância.
- **Lâminas** ficam em `C.BLADES`, e a faca é o índice 0 (`C.KNIFE`). Cada uma tem `damage, reach, arc, cd, anim`; as da caixa têm também `uses`, e a motosserra tem `hold`, para o cliente mandar `KNIFE` enquanto F estiver apertado. O jogador guarda `blade`/`bladeUses`; `stab()` usa a lâmina atual e gasta 1 uso por golpe.
- **Caixas** (`arsenal.js`): o saco sorteia todas as armas especiais e as lâminas antes de repetir. Lâmina usa índice negativo no item, e `C.itemOf` resolve os dois casos. Pegar lâmina troca só a faca; morrer derruba a arma especial e a lâmina.
- **Cliente** (`game.js`): desenho na mão (`drawPlayer`), projétil (`drawBullet`), golpe (`drawSlash`), lâmina nas costas (`drawBackBlade`), som do tiro (`audio.js → sfxShot` → `Som.SHOT[arma]`) e sons de ação (`action.js` → `Som.CUES`). **Arma nova precisa de uma receita no fim de `SHOT` e de um ganho no fim de `GUN_GAIN` (`som.js`)**; o `som.test.js` falha se faltar.

### Bots nas salas

- **Opção da sala:** `game.bots` (4 ou 6 = total de jogadores que a sala mantém; ausente = desligado) e `game.level` (`facil`, `normal`, `dificil`; `C.BOT_LEVELS`: tempo de reação, ritmo de tiro e erro da mira). Validada em `modos.js → normalize`. Com bots não existe treino: uma pessoa sozinha já joga a partida de verdade.
- **Entrar e sair:** chegou gente, um bot sai na hora (do time maior; de preferência caído e sem a bandeira). Alguém saiu, o bot volta depois de 2 s, tempo de a pessoa reconectar. A partida não reinicia. Nunca passa das vagas da sala.
- **Estatísticas:** bots aparecem na tabela e podem vencer, mas não entram nos prêmios, no Hall nem nas conquistas. Abates em bots e mortes por bots são descontados do que se grava (`botKills`, `botDeaths`, `cleanBest`). Partida de uma pessoa só contra bots não é gravada (a horda é).
- **Comportamento:** alvo reavaliado a cada 0,25 s (distância, se está à vista e quantos bots já o escolheram). Domínio: vai para a zona. Bandeira: pega, traz, devolve, persegue; com dois ou mais bots no time, um fica na base. Horda: fica perto da equipe e recua dos zumbis. Com o alvo à vista, anda reto até ele (`straight`); sem vê-lo, segue a busca pelas casas do mapa. Bots não usam granada, pulo nem dash.
- **Medido por simulação (22/12/2026, 8 mapas; as "pessoas" são simuladas):** com 2 pessoas em todos contra todos, o tempo em pausas de mais de 4 s sem tiro cai de 70% para 2% a 5% com 2 bots (times 17%, domínio 11%, bandeira 15%, corrida 1%; eliminação 50%, por causa da preparação e do intervalo entre rodadas). Abates por minuto, pessoa × bot: fácil 5,7 × 4,2; normal 4,5 × 6,3; difícil 3,6 × 8,0. Na horda, as ondas alcançadas são as mesmas com pessoas ou com bots no nível normal (4 a 5).

## 6. Personagens (skins)

- O visual é uma lista de **10 inteiros**, na ordem dos eixos de `OPTIONS` em `skins.js`: pele, cabelo, cor do cabelo, barba, roupa, calça, acessório, chapéu, calçado, costas.
- O servidor aceita até 10 valores, cada um limitado a 0–31 (`partida.js → join`). Por isso cada eixo tem no máximo 32 opções e só cabem 10 eixos sem mudar o protocolo. **Eixos novos sempre entram no fim.**
- `norm(sk, id)` normaliza o visual:
  - Com 7 a 9 valores (formato antigo), `migrate` converte: os cabelos 6–8 (boné, gorro, bandana) viram chapéu 1–3 sobre cabelo curto, e os cabelos 9–11 passam a 6–8. Os eixos novos começam em 0.
  - Valores fora da faixa dão a volta.
  - Sem visual ou com menos de 7 valores, usa `hashSkin(id)`, um sorteio estável pelo id.
- **Arte em PNG.** O jogador é montado a partir de folhas PNG (`public/arte/personagens/`, uma por opção, 55 quadros por camada) com cores marcadoras trocadas pela pele, cabelo e roupa escolhidos. O guia completo (formato, alfas, marcadores, molde → IA → importar) está em [`ARTE-PERSONAGENS.md`](ARTE-PERSONAGENS.md). As folhas atuais são o **estilo v3** (`ferramentas/personagem-v3.js`), no espírito dos fliperamas dos anos 90: cada parte é uma forma com volume pintada em 5 tons (`HD2D.tons`), rosto de três quartos com olhos grandes e sorriso, tênis enormes, dobras de tecido, mechas e corrida com joelhos dobrados. As folhas já saem sombreadas (`"luz": false`); `buildPlayer` acrescenta o risco escuro de contato entre as camadas (`risco` no manifesto) e corta o cabelo que sairia por cima de chapéu fechado (`prendeCabelo`). A grade, as poses, as camadas e a hitbox não mudaram.
- **Estilo HD-2D (`hd2d.js`).** O sprite é desenhado numa grade autoral **33 × 54** (3 subpixels por pixel do mundo = 11 × 18 do mundo; a hitbox não muda), virado para a direita. Cada pixel guarda cor e **região** (cabeça, tronco, perna…); `D` pinta detalhe de cor exata (olho, boca, estampa). `finish` faz o resto:
  1. espelha antes da luz (a luz vem sempre de cima/esquerda do mundo);
  2. (só em pixels de material: cenário e ícones; jogadores, zumbis e armas já vêm sombreados) cada região ganha topo quente e base fria (três tons de volume);
  3. a silhueta virada para a luz ganha luz de contorno;
  4. contorno colorido (cor vizinha escurecida, nunca preto);
  5. cantos diagonais com pixel de contorno meio transparente (AA manual).
- Proporção chibi: cabeça ~40% da altura, rosto quase de frente com olhos grandes 2 × 3 com brilho, bochechas e sorriso. O braço da arma é desenhado pelo `game.js` com `SKINS.arm(ctx, cor, pele, flip, jogador)`, porque gira com a mira: mesmo volume em 5 tons, refeito para 16 direções (a luz continua vindo de cima e da esquerda da tela) e guardado em cache. A manga segue a roupa: longa (jaqueta, moletom, terno), curta ou, de regata, braço de fora com uma fita da cor; com cor de time a regata também ganha manga, para o time continuar fácil de ver.
- **Poses** (`poseOf(o)`, em ordem de prioridade): `dash` (recarga do dash acabou de encher; o `game.js` desenha um rastro de 3 cópias), `dor` (careta ao levar tiro), `jump`/`fall` (no ar, subindo ou caindo), `land` (amortece por 0,11 s depois do pulo), emote (`EMOTE_ANIM`: pose, ordem dos quadros, velocidade e altura do pulinho de cada um dos 12; `quadroEmote(i, idade)` parte do começo do emote, com a idade de `FX.emoteT`; os pedacinhos que voam — confete, HA, notas, raios — ficam em `PEDACINHOS`, `visuals.js`, e diminuem com efeitos leves), `walk` (8 quadros a 20 por segundo; com `back`, quando o jogador recua em relação à mira, toca ao contrário), `piscar` (0,13 s a cada duas respirações) e `idle` (respiração em 6 quadros, 2,4 s). O `draw` desloca o tempo de cada jogador pelo id, para não animarem todos juntos; `passoDe(id, t)` dá o número do passo, e o `visuals.js` solta a poeira (na cor do lugar, `Cenario.dust`) quando ele muda. Cabelo, capa e barba têm atraso em relação ao corpo, já desenhado nas folhas (`atraso`, `onda` e `vento` em `personagem-v3.js`). Tudo é só visual: nada disso vai para o servidor. Em `idle`, `walk` e `dash` os olhos seguem a mira (`look` −1/0/1).
- **Zumbis:** desenhados por código em `zumbis.js` (não usam as folhas PNG), no estilo v3 dos personagens (`volume.js`: partes com volume em 5 tons). Quadros: 0 parado, 1–8 andando, 9 e 10 mordendo (boca aberta e fechada); `painel.js` escolhe o quadro, com ritmo por tipo e fase por zumbi. Quatro variações de roupa e cabelo por tipo. Zumbi (pele verde, um olho arregalado e outro caído, língua de fora, braços esticados com garras, um pé descalço e o outro de sapato; variação com o cérebro à mostra), Corredor (pele azulada, inclinado, braços para trás, faixa na testa, olhos vermelhos, costelas aparecendo) e Brutamontes (grade 45 × 66, roxo, corcunda, colete, presas, algemas com corrente; variação com capacete de obra). Os olhos (`grade.eyes`) ganham um halo aditivo ao desenhar.
- **Sombra** de jogadores e zumbis: `HD2D.shadow` (oval em 1/3 de pixel que encolhe e clareia com a altura do pulo).
- **Fio claro:** onde o chão é escuro como o contorno (Cemitério, Porto e Cidade), `SKINS.draw` e `SKINS.zombie` recebem `fio` (0 a 1, de `Temas.fio(tema)`) e desenham uma silhueta clara de 1 subpixel atrás do boneco. Os valores vêm de `ferramentas/medir-contraste.js`; o roteiro do teste com pessoas está em [`ROTEIRO-PLAYTEST.md`](ROTEIRO-PLAYTEST.md).
- Os sprites prontos ficam em cache (até 3600 canvas). A chave inclui o visual, a cor, a pose (tipo, quadro e olhar), o lado, o flash e a cor do time. Montar um sprite custa ~0,5 ms.
- O nome, a barra de vida, o balde do chapéu, o balão de emote e o zzz do dorminhoco ficam 3 pixels mais altos que antes, acompanhando o sprite.
- Nos modos com times, `SKINS.draw` recebe `team`: a roupa, o braço e o corpo caído ficam na cor do time (fora dos times, a cor pessoal), e há uma faixa no ombro. O anel do time no chão (`game.js`) é grosso e tem contorno escuro, para aparecer na areia e com daltonismo. O `game.js` (também no reflexo da água) e a câmera de abate passam o `team`.
- **Cores da roupa:** a lista única é `C.COLORS` em `shared.js` (com `C.COLOR_NAMES`); `skins.js` e `partida.js` leem a mesma lista. O servidor só aceita cores da lista no `join` e evita repetir a cor de outro jogador. Acima de 10 jogadores na sala, `C.corDistinta(usadas)` gera uma cor nova (matiz em ângulo áureo) que não está na lista nem em uso.
- Em `skins.js`, `COLORS` e `COLOR_NAMES` vêm de `shared.js` (`require('./shared')` em Node, `window.GAME` no navegador).
- O editor salva o visual em `localStorage` (`pp_skin`, `pp_color`). Uma cor salva da paleta antiga (`C.OLD_COLORS`) vira a nova de mesmo índice e nome.
- **Acessibilidade das cores:** `C.COLORS` foi escolhida para continuar distinguível com protanopia e deuteranopia (pior par ΔE2000 ≈ 14,6; antes 3,1, Rosa × Cinza) e, quase sempre, tritanopia, com contraste ≥ 4,5 sobre o painel `#151124` (os nomes no feed usam a cor). A vida usa `Hud.hpColor(fração, t)`: verde-azulado, amarelo-limão e laranja (`Hud.HP_COLORS`), que diferem também no claro/escuro; com ≤ 25% a cor pulsa devagar (1,5 vez/s), um aviso que não depende de cor. Vale no HUD, na barra sobre a cabeça e no radar. O `acessibilidade.test.js` simula daltonismo (Machado 2009) e falha se uma mudança deixar cores confusas. Para conferir na tela, use no Chrome DevTools → Rendering → *Emulate vision deficiencies*.
- Em Node, `skins.js` exporta a parte de dados e as grades puras (`OPTIONS, N, norm, migrate, hashSkin, COLORS, COLOR_NAMES, poseOf, buildPlayer, buildZombie, QUADROS, FOLHAS, ORDEM, arquivoDe, arquivos, usarArte, carregarDaPasta, temArte`…), usadas nos testes e nas ferramentas. Ao ser carregado no Node, lê as folhas da pasta.

### 6.1 Armas, impactos e interface (Etapa 3 do HD-2D)

- **Tiro e recarga (`arsenal.js`):** `clarao` desenha o clarão na ponta do cano por 0,075 s, em 3 quadros, com forma e tamanho por arma (`CLARAO`; besta, chinelo, lança-chamas e bexiga não têm; ricochete e plasma usam a cor da arma). `RECUO` é o coice de cada arma. `recarga(u)` e `pente` animam a recarga da pistola (cano para cima, pente cai, outro entra, ferrolho volta); o servidor só manda `rl`, e o `game.js` conta o andamento com `RELOAD_TIME`.
- **Armas (`arsenal.js`):** mesma grade de 3 subpixels por pixel e mesmo acabamento dos personagens. Antes do contorno, `HD2D.volume` sombreia cada peça em 5 tons (claro em cima, brilho nas peças grossas, risco escuro onde uma passa por cima da outra), depois do espelho, para a luz continuar vindo de cima. Desenho no estilo dos mockups v2 (aço com quinas claras, madeira com veio, parafusos, miras e serrilhados), com a peça na cor da arma ainda como a parte mais visível. Kit de cura, orbe do raio, caixa de suprimento (tábuas, cantoneiras e estrela na faixa da cor do item) e galinhas ficam em `cenario.js`. A grade começa em x = 4 do mundo e a linha 12 é a mão (y = 0); a largura de cada arma é a do desenho antigo (`LEN`), então o cano termina no mesmo lugar (o tiro sai de onde sempre saiu). Com a mira para a esquerda o `game.js` espelha o contexto; `hand` desfaz o espelho e usa a grade espelhada de cima para baixo **antes** da luz, para o topo continuar claro. A chama-piloto do lança-chamas e a corrente da motosserra são animadas.
- **Granada:** o mesmo sprite no chão (com a luz do pavio piscando) e girando na chuva de granadas. **Arma solta** (de quem morreu): deitada, com sombra e um reflexo passando.
- **Impactos (`impacto.js`):** bala na parede = faíscas + lascas na cor do entulho do lugar (`Cenario.dust`) + fio de fumaça; escudo = TONG! + faíscas azuis; chinelada = PLAFT!; facada = faíscas brancas; explosão = fumaça escura, fogo, faíscas e lascas; parede abrindo = lascas e poeira; caixa pousando = poeira; tiro = baforada no cano. Limpos no `matchstart`. Cada círculo de fumaça é pré-desenhado uma vez por cor e raio (`blob`) e reaproveitado com `globalAlpha`: com 90 baforadas o desenho caiu de ~3 ms para ~0,9 ms por quadro.
- **HUD:** os espaços de baixo usam `Hud.panel` + ícone + `Hud.bar` (a vida tem rastro do dano que encolhe devagar); os **textos não mudaram** (os testes leem `fillText`). Acima do primeiro espaço fica o cartão com o desenho da arma na mão. No canto de cima à esquerda fica o cartão do jogador (`playerCard` no `game.js`): retrato com o rosto do seu personagem (`SKINS.draw` ampliado e recortado; caveira por cima quando morto), nome (com reticências se não couber), barra de vida com rastro do dano e barra de escudo; a faixa de cima tem a cor do time. Fica transparente quando o seu boneco passa por baixo (`hudFade`). A escala dos sprites no HUD passa por `crisp(s)` para cada subpixel cair num número inteiro de pixels da tela. Feed de abates: moldura (destacada quando envolve você) e o desenho da arma no lugar do `[tag]`. Barra de vida sobre a cabeça, painel do topo, pílulas, placar (TAB), minimapa (topo das paredes iluminado, você pulsando), roda de emotes, aviso de conquista (com o emblema) e prêmios do vexame no resultado (com o emblema) usam as mesmas molduras. Tela de resultado: título numa faixa (`Hud.ribbon`) com confete caindo, pódio em pedestais de ouro/prata/bronze com placa da colocação e feixe de luz no campeão, tabela em painel, cartões de voto com moldura, miniatura afundada, fichas douradas por voto e brilho com o selo VOTADO! no seu voto (só nos cartões grandes); as áreas de clique dos cartões não mudaram. Prêmios do vexame em pódio (`vexamePodium`): até 3 por vez (com mais, alternam a cada 3 s), o primeiro no meio e mais alto em ouro com brilho, os outros em prata e cobre; cada um tem medalhão, faixa de metal com o título, nome e motivo (nomes longos encolhem ou ganham reticências). O tamanho se adapta ao espaço que sobra embaixo da tabela (com 7 a 11 jogadores as linhas ficam um pouco mais juntas); sem espaço, volta à lista compacta. Sem `hud.js`/`arsenal.js` tudo volta ao desenho antigo.
- **Tela inicial:** CSS em pixel art (contorno `#0a0712`, luz em cima/esquerda com `box-shadow` em camadas, botões em três tons), um mapa sorteado com as sombras da Etapa 2 ao fundo (`#homebg`, passeio lento desligado com `prefers-reduced-motion`), armas desenhadas na lista de suprimentos, emblemas nas conquistas do perfil (bloqueadas em cinza), nos vexames e no Hall da Vergonha.

### 6.2 Sons (`som.js`)

Tudo é sintetizado com Web Audio na hora, sem arquivos de áudio. Só `audio.js` cria o `AudioContext`; `som.js` recebe o contexto (`Som.play(nome, opções, ac)`) ou usa `AudioJogo.context`.

- **Caminho do som:** cada som passa por `chan` (filtro de distância → volume → `StereoPanner`) e entra num compressor no fim (`bus`), que vai para `Painel.output(ac)` (volume e mudo do painel). Uma parte vai também para um eco curto (convolver com resposta gerada na hora). Ruídos, curvas e ondas ficam em cache por contexto.
- **Opções de `Som.play`:** `vol` (0–1), `pan` (−1 esquerda, 1 direita), `far` (0 perto, 1 longe: abaixa e abafa), `delay` (s) e campos próprios de alguns sons (`gun`, `kill`, `surface`, `last`, `hat`, `n`, `empate`).
- **Tabelas:** `SHOT` (um tiro por arma, mesmo índice de `C.GUNS`), `SURFACE` (tema do mapa → `terra`, `areia`, `pedra` ou `grama`, para os passos), `CUES` (`nome: [função, quanto vai para o eco]`), `GAIN` e `GUN_GAIN` (ganho de cada som, calibrado para ficar no nível da explosão da granada).
- **Limitador de vozes (`admit`):** som de longe (`far > 0`) do mesmo tipo (no tiro, da mesma arma) toca no máximo a cada 60 ms, e há teto de vozes ao mesmo tempo (20 de longe, 36 no total; quem está longe perde primeiro). Medido com áudio offline: 8 lança-chamas atirando juntos caíram de ~90% para ~12% de um núcleo; 8 SMGs, de ~40% para ~10%. Som cortado devolve `true`, para quem chamou não tocar o som antigo no lugar.
- **Som novo:** acrescente em `CUES` (e em `GAIN` se precisar), chame com `Som.play('nome', {...})` ou `actionSound(ac, 'nome', pan, vol)` e coloque um botão em `sons.html`. O `som.test.js` confere que todo nome pedido no código existe.
- **`Som.tone`:** substitui os bipes antigos (`FX`, tutorial, chapéu, caos, emotes) com o mesmo jeito de chamar, mas timbre suave (onda quadrada vira pulso filtrado, triângulo ganha uma oitava).
- **Granada mantida de propósito:** a granada armada (`armed` em `action.js`) e a explosão (`noise` + `tone` crus em `game.js`) continuam com o som antigo. O teste garante isso.
- **Mesa de som:** `/sons.html` tem um botão para cada som, com volume, distância e lado.

## 7. Outras chaves de `localStorage`/`sessionStorage`

| Chave | Conteúdo |
|---|---|
| `pp_name` | Último nome usado |
| `pp_mode`, `pp_map` | Último modo e mapa escolhidos ao criar sala |
| `pp_token` (sessão) | Identifica a aba, para trocar uma conexão velha pela nova |
| `pp_build`, `pp_autojoin`, `pp_room` (sessão) | Recarga automática ao detectar versão nova; `pp_room` guarda `{name, game}` da sala |
| `pp_browse` (sessão) | Abrir a lista de salas depois de sair de uma |
| `pp_tutorial` | `feito` ou `pulado`: o tutorial do treino não abre de novo sozinho (o botão "Rever o tutorial do treino" apaga a chave) |
| `pp_volume`, `pp_mute`, `pp_zoeira`, `pp_killcam`, `pp_radar`, `pp_reverse`, `pp_lightFx`, `pp_numbers` | Preferências do painel (`painel.js`). `pp_mute` (tecla **N**) zera o volume; `pp_zoeira=false` cala vaia, trombone, coro e o bipe das falas da Faísca, mas mantém os sons do jogo; `pp_killcam=false` desliga a câmera de abate |

### 7.1 Estatísticas no servidor (`.dados/`)

`server.js` cria `createStats(.dados/estatisticas.json)` (a sala de teste, `PP_TEST=1`, usa `estatisticas-teste.json`) e passa ao `Lobby`, que repassa a cada `createMatch(send, game, { stats })`. Sem `stats` (os testes) nada é gravado.

- **Onde:** `pastaDados()` sobe a partir da pasta do servidor até achar `salas.js` + `desenvolvimento/`; vale para `desenvolvimento/` e para `.salas/<versão>/`. `PP_DADOS` troca a pasta. `.dados/` está no `.gitignore`.
- **Quando:** no `endMatch`, para cada jogador presente (`record`). O treino nunca chega ao `endMatch`.
- **Formato:** `{versao: 1, jogadores: {<nome em minúsculas>: registro}}`. Registro: `n` (último nome usado), `partidas`, `vitorias`, `abates`, `mortes`, `tiros`, `acertos`, `melhorSequencia`, `lanterna` (último de 3 ou mais fora dos times), `armas {NOME: abates}`, `premios {TÍTULO: vezes}`, `modos {id: partidas}`, `horda {partidas, vitorias, zumbis, mortes, melhorOnda}`, `desde`, `ultima`.
- **Soma (`juntar`):** números somam; `melhorSequencia`, `melhorOnda` e `ultima` guardam o maior; `desde` e as datas em `conquistas` guardam o menor.
- **Gravação:** `flush()` é assíncrono (retorna `Promise<boolean>`): espera um debounce de 40 ms, junta os pedidos da rajada, roda uma escrita por vez (`fs.promises`), relê o arquivo, soma o pendente e grava num `.tmp` único renomeado por cima (o rename final é síncrono para não disputar com o desligamento). Duas salas (ou dois processos) não apagam o trabalho da outra. Se falhar, o pendente fica para a próxima partida. `flushSync()` grava na hora o pendente e o lote em andamento (usado em SIGINT/SIGTERM/disconnect); a geração invalida um rename atrasado do flush assíncrono.
- **Arquivo quebrado:** vira `estatisticas.json.corrompido-<ms>` e a contagem recomeça.
- **Conquistas:** `C.CONQUISTAS` (`shared.js`, `{id, n, d}`; só acrescente no fim, o `id` fica gravado). O servidor desbloqueia em `unlock(p, id)`: nunca no treino nem para bots; `p.conq` (lido das estatísticas na primeira vez) impede repetir. Na hora do abate (`killAchievements`), no `splash`, no coro, no roubo do chapéu e no fim (`endAchievements`). Cada uma grava `conquistas: {id: data}` e faz `flush` no fim do passo.
- Abates por arma: `weaponName` usa o nome da lâmina (`FACA`, `CHICOTE`...), da arma (`G.GUNS[w].name`), `GRANADA` ou `PISTOLA`.

## 8. Versões com `salas.js`

| Comando | O que faz |
|---|---|
| `testar` | Calcula o digest (SHA-256 de nomes e conteúdos) de `desenvolvimento/` e copia para `.salas/<digest>`. Roda `node --check` em cada `.js` e `node --test` na cópia, sobe a cópia na porta 37300 (`PP_TEST=1`) e confere que `/` responde. Grava o digest em `.salas/validada`. |
| `publicar` | Exige que o digest atual de `desenvolvimento/` seja igual ao validado e grava em `.salas/ativa`. |
| `iniciar` | Supervisor: sobe `.salas/<ativa>/server.js` na porta 37310 (`PP_TEST=0`) e reinicia quando `.salas/ativa` muda. |

- O servidor recebe a versão em `PP_BUILD` e a envia no `welcome`. Se o cliente já viu outra versão nesta aba, recarrega e entra de novo na mesma sala (`pp_autojoin`, `pp_room`).
- `server.js` executado direto, sem `PP_TEST=0`, sobe em modo de teste (127.0.0.1:37300).
- Qualquer arquivo novo em `desenvolvimento/`, inclusive testes, muda o digest.
- **Atualização simulada na prévia (dez/2026, 3 abas Chromium numa sala, sem publicar):** reiniciar com a mesma versão → as abas reconectam em ~10 s, voltam para a sala pelo nome, com o mesmo id e sem recarregar. Reiniciar com versão nova → cada aba recebe o `welcome`, vê o build diferente, recarrega e entra de novo; as 3 acabam na mesma sala, sem jogador duplicado (o token troca a conexão velha) e com compressão. O que se perde no reinício: a partida em andamento (a sala volta para a espera) e, por um instante, a sala pode ser criada duas vezes (a primeira aba entra antes de recarregar e sai logo depois), sem efeito para os jogadores.

## 9. Testes

Rode `node --test` dentro de `desenvolvimento/`. Os testes não usam rede nem navegador de verdade.

| Arquivo | Cobre |
|---|---|
| `arena.test.js` | Dash bloqueado e recarga; destruição e reconstrução de paredes |
| `arsenal.test.js` | Entregas de caixas, coleta e troca de armas, munição, ricochete |
| `combate.test.js` | Nascimento longe do agressor e de granadas; direção do dano; spawn cooperativo na horda (perto de companheiros vivos e longe dos zumbis; o segundo jogador nasce junto do primeiro) |
| `emotes.test.js` | Lista e limites dos emotes, intervalo por jogador, coro, coro da Faísca no treino |
| `expansao.test.js` | Sala de espera (administrador, troca de líder, só ele muda as opções), queda no duelo pausa e restaura sem reiniciar, voto mantido ao reconectar, precisão (um acerto por disparo; a besta atravessa 3 alvos), horda cooperativa (sem treino nem fogo amigo, derrota, votação, 10 ondas, retorno de aliado, corredores, chefes e vitória) e carga local com 16 jogadores |
| `faca.test.js` | Alcance, arco, recarga, abate e esquiva da faca |
| `armas.test.js` | Chicote, espada longa e motosserra (alcance, arco, usos, quebra, segurar F); lâmina cai ao morrer e outro pega; lança-granadas (também encostado na parede), lança-chamas e chinelo; `itemOf` e `bl/bu` no estado |
| `lobby.test.js` | Salas independentes, treino, fechamento, retomada; limite de 4 salas criadas por IP (fechar uma libera; entrar em sala existente não conta) |
| `ws.test.js` | Parser WebSocket puro: quadro simples e pedaço a pedaço, fragmentação com continuação/FIN e controle no meio, limite de 64 KB somando fragmentos e por quadro, rejeição de frame sem máscara/continuação órfã, controle >125 ou fragmentado, fila sem `Buffer.concat` por pedaço; compressão: negociação, envio comprimido que volta igual (pequeno ou sem negociação vai cru), recebimento comprimido também fragmentado, rejeição de RSV1 sem negociação, RSV2, controle comprimido, deflate inválido e bomba acima de 64 KB |
| `limites.test.js` | Servidor real com sockets simulados: 12 conexões simultâneas por IP (a 13ª recebe `roomError`), 4 salas criadas por IP (a 5ª recebe `roomError`; fechar libera), pong só com buffer <64 KB, close ecoado e frame inválido derruba |
| `modos.test.js` | Validação de `game`; treino solo; times (divisão, fogo amigo, vitória, rebalanceamento); domínio; corrida; eliminação; bandeira; modificadores |
| `partida.test.js` | Formato e conectividade de todos os mapas; bases, nascimentos por lado e itens; mapa inicial e retorno ao primeiro mapa; treino no mapa escolhido; votação com até 6 outros mapas (nunca o atual, os recentes por último) e o cartão SURPRESA; bandeira e eliminação em cada mapa |
| `temas.test.js` | Todo mapa tem tema, nomes únicos, cada objeto tem desenho e a pintura cobre o mapa, também com parede quebrada |
| `skins.test.js` | Eixos e limites; migração do visual antigo; normalização e sorteio |
| `arte.test.js` | Folhas PNG dos personagens: todo arquivo esperado existe com o tamanho certo e nenhum sobra; manifesto coerente (marcadores únicos, opções válidas); só os alfas combinados; todas as opções em todas as poses, olhares e com time; marcadores trocam pela cor escolhida e nunca aparecem crus; PNG (volta igual, filtros 1–4, paleta, 16 bits, recusa arquivo estranho ou gigante); molde ampliado → `importar-arte.js` devolve a mesma folha (numa cópia da pasta, `PP_ARTE_PASTA`) |
| `hd2d.test.js` | Acabamento HD-2D (contorno colorido, AA, luz e sombra também espelhado, detalhe e flash), sombra oval, prioridade das poses, todas as opções das 10 camadas em todas as poses, zumbis (tipos, variações, quadros, olhos) |
| `cenario.test.js` | Cenário HD-2D sem navegador: luz própria para cada um dos 8 mapas (a Cidade com a sombra mais longa), todas as aves em todos os quadros e lados, cura e raio acesos/recarregando no lugar certo, caixa com paraquedas só enquanto cai |
| `interface.test.js` | Etapa 3 sem navegador: as 14 armas e as lâminas têm desenho próprio com a cor da arma e o comprimento antigo, versão espelhada de cima para baixo, acabamento sem preto puro; emblema próprio para cada conquista, prêmio do vexame e categoria do Hall (títulos lidos de `partida.js` e `estatisticas.js`), bloqueado sem cor; ícones do HUD; impactos somem sozinhos, modo leve e limites |
| `som.test.js` | Cada som do `som.js` monta o grafo de áudio sem erro (todas as armas, chãos e avisos, com pan/distância), há eco e compressor, todo som pedido no código existe, cada mapa tem tipo de chão, limitador de vozes (tiros de longe espaçados por arma, os de perto sempre tocam, teto) e a granada (armada e explosão) continua com o som antigo |
| `acessibilidade.test.js` | Cores dos jogadores, times e vida distinguíveis com visão normal, protanopia e deuteranopia (e tritanopia com margem menor), simuladas com Machado 2009 e ΔE2000; contraste como texto; migração da paleta antiga; pouca vida pulsa |
| `cliente.test.js` | O cliente inteiro (`public/*.js`, na ordem do `index.html`) num navegador falso (`navegador-falso.js`: DOM, canvas, áudio e WebSocket de mentira) ligado a partidas reais de cada modo, com teclas e mouse; fim de partida e voto; todos os eventos do protocolo; tecla N e "Sons de zoeira"; câmera de abate (abre ao morrer, fecha ao renascer, respeita a preferência); tutorial da Faísca (cada passo pelas teclas, Faísca calma com ele aberto, Enter pula); aviso de conquista (também por cima do resultado); perfil, conquistas e Hall da Vergonha na tela inicial (`abrir({ fetch })` troca a resposta do servidor); a tela inicial de acordo com o jogo (contagem de mapas, modos e armas, cada arma e lâmina da caixa com a cor certa, teclas). Falha se o cliente mandar qualquer `err` |
| `surpresa.test.js` | Cartão SURPRESA vence: outro mapa e surpresa só na próxima partida; filtros por modo; só chinelo (infinito, sem caixas); motosserra e lança-granadas para todos; gelo por cima do caos; caos dobrado |
| `bexiga.test.js` | Bexiga sem dano empurra o alvo e deixa poça; poça escorrega e seca; quem joga encostado leva o banho; predição com `kx, ky` e poças igual ao servidor |
| `chapeu.test.js` | Chapéu desligado por padrão e só nos modos certos; aparece em lugar aberto; pegar; +1 a cada 30 s; roubo no abate; queda ao morrer sozinho ou sair; ponto para o time; fim de partida pelos pontos e prêmio REI DO CHAPÉU |
| `bots.test.js` | Marca `p.bot`; dois bots com caminhos do mesmo tamanho se encontram; fogo amigo da horda. Completar a sala: opção validada, entra e sai sem reiniciar, times iguais, vagas, nada nas estatísticas nem conquistas, todo modo com bots ativos (também só faca), níveis, lobby sem pausa |
| `caos.test.js` | Caos desligado por padrão; ciclo aviso/evento/fim com clima só durante o evento; saco com todos os eventos; fim de partida limpa o clima; chuva de granadas em lugar aberto e abate do CÉU; gelo, mola e café no `step`; predição no gelo igual ao servidor |
| `fogo.test.js` | Queimadura: duração e ritmo, não acumula, água apaga (pulando, não), dono do abate, dono que saiu, renascer, zumbi queimando com o dano próprio (`mob`) |
| `balanco.test.js` | Tempo para abater de cada arma que machuca e de cada lâmina, medido no servidor (faixas largas); alcance do lança-chamas e duelo com a pistola (encostado ganha, a 60 px perde); pente e usos suficientes |
| `estatisticas.test.js` | Soma, gravação e leitura, duas instâncias no mesmo arquivo, arquivo quebrado (também na leitura assíncrona), nomes anônimos, falha de disco, debounce/uma escrita por vez/tmp+rename, `flushSync`, pasta `.dados`, Hall da Vergonha; partida de verdade grava vitória, abates por arma (facada), prêmio e lanterna; empate nos times; treino não grava |
| `desenho.test.js` | Teto de comandos de desenho por quadro em três cenas (medido com `ferramentas/medir-desenho.js`), para o jogo não voltar a ficar pesado |
| `resultado.test.js` | Clique depois do resultado não vota. Miniaturas da votação pintadas no máximo uma por quadro (juntas travavam o jogo no fim da partida) |
| `paredes.test.js` | Todo tema tem muro e todo objeto grande tem material de destroço; os desenhos cobrem o bloqueio, chegam à beirada do lado ligado e cabem na margem do lado livre; vizinhos concordam se estão ligados, também com objetos abertos |
| `objetos.test.js` | Cada objeto de `objetos.js` existe num mapa e tem desenho de reserva, cobre o tamanho de colisão, não é cortado na borda e sai sempre igual; preparo de um por vez (com prioridade para o mapa da sala) e pintura do mapa sem erro |
| `queda.test.js` | Trajetória da morte e do chapéu, poses `dor` e de morte, pedaços que somados dão o zumbi inteiro, clarão e coice por arma, recarga; no cliente, o corpo fica até renascer e nada sobra na partida nova |
| `conquistas.test.js` | Lista sem ids repetidos; primeiro sangue, troco e regicida, soneca, imparável, chinelada, tiro no pé, coral, chapeleiro; fim de partida (queijo suíço, pacifista, lanterninha); treino não dá conquista; uma vez por nome com as estatísticas (gravada na hora, lembrada em outra sala) e veterano |
| `treino.test.js` | Faísca: vai à caixa e prefere lâmina; ignora caixa caindo, bexiga e caixa quando já está armada; recua de lança-chamas e motosserra (e não da pistola); lança-granadas de meia distância e pistola de perto; encosta com lâmina; busca o chapéu; calma não ataca |
| `horda.test.js` | Quantidade por jogador e vida +45%; mordida igual com 1 ou 4; `onWave` nas 10 ondas; caixa garantida que machuca no começo da onda (e nada com `semcaixas`); simulação de 1 a 4 jogadores parados atirando chega à mesma onda (dano por segundo fraco, médio e forte) |
| `abate.test.js` | `kill` leva `kid`/`vid` mantendo os nomes; monstro contra jogador e jogador contra jogador; jogador chamado "Zumbi" na horda não se confunde com o monstro "Zumbi" (sequência, `killedBy` e câmera de abate usam ids; granada do céu continua `kid: 0`) |
| `limpeza.test.js` | Feed de abates envelhece na tela de resultado e é limpo no `matchstart`; um único `AudioContext` por aba (só `audio.js` cria, `visuals.js`/`action.js` reutilizam); cores vêm de `shared.js` e 12 jogadores recebem 12 cores distintas |
| `revisao.test.js` | Regressões da revisão: nomes `__proto__`/`constructor` não poluem as estatísticas; `join` com visual e nome malformados; mensagens malformadas não lançam; pulo e gatilho soltam sem comandos; reconexão volta com vida, lugar e estatísticas da partida; `replaced` na conexão antiga; voto de quem saiu não conta; abate do lança-granadas; `configure` em rajada; a prévia solo (`previa.js`) ainda acha os textos que troca |
| `zoeira.test.js` | Vingança e vingança dupla; derrubar o rei; sequência perdida; escudo no `hit`; prêmios do vexame; falas da Faísca; dorminhoco; horda sem vingança nem rei para monstros |

### Globais do cliente

Os scripts são clássicos (sem módulos). `const Painel`, `const Temas` etc. no topo de um arquivo ficam visíveis pelo nome nos outros arquivos, mas **não** viram `window.Painel`. Para testar se existem, use `typeof Painel !== 'undefined'`. O que precisa estar em `window` é atribuído de propósito (`window.FX`, `window.GAME`, `window.HD2D`, `window.SKINS`, `window.Arsenal`, `window.Impacto`, `window.Hud`, `window.Som`, `window.Killcam`, `window.Tutorial`, `window.Perfil`, `window.NET`).

### Navegador falso

`navegador-falso.js` carrega os scripts num `vm` e devolve `abrir()` → `{ frame(ms), tick(ms), open(), receive(msg), key(code, tipo), mouse(tipo, ev), eval(código), socket, errors, audioContexts, window, document }`. Os desenhos não geram imagem: o objetivo é pegar erro de JavaScript (campo novo no estado, evento novo, tecla nova). Para conferir desenho sem pixels, cada canvas guarda em `canvas.texts` os textos passados a `fillText`; `audioContexts` conta quantos `AudioContext` a aba criou. Evento ou campo novo no protocolo? Acrescente um exemplo em `cliente.test.js`.

### Memória e navegadores (verificado em dez/2026)

- **Servidor:** 400 salas abertas e fechadas em processo (todos os modos, ~67 min de jogo simulado) mais uma sala que nunca fecha com gente entrando e saindo: o heap fica em ~8 MB (começa em ~5). Ao medir, não guarde sessões em `Map` no script de teste (use `WeakMap`), senão é o teste que segura as partidas.
- **Cliente:** 20 min de horda e mata-mata com troca de mapa: heap JS de ~4,5 para ~5,7 MB, zero erros. Os canvas fora da página crescem até encher os caches (`skins.js` até 2400, `cenario.js` 400, fumaça do `impacto.js` 600) e param; os elementos da página não mudam.
- **Firefox:** tela inicial, mesa de som (71 sons), horda, roda de emotes, placar e resultado sem erros, 59 FPS e áudio funcionando. Dá para automatizar o Firefox do sistema com o Playwright pelo WebDriver BiDi: `firefox.launch({ channel: 'moz-firefox', executablePath: '/usr/lib/firefox/firefox' })`. Em modo headless a tela cheia usa 1366 px de largura: tire as fotos com essa largura. Safari (WebKit) não foi testado.

### Mensagens maliciosas (verificado em dez/2026)

- **Em processo:** 3 sementes × 60 mil passos de mensagens aleatórias (tipos e campos trocados, números infinitos/negativos, textos enormes, `__proto__`, comandos fora de hora) direto no `lobby`/`partida`: nenhuma exceção e nenhum estado inválido (posição, vida e mira sempre finitas e dentro do mapa).
- **Na prévia (127.0.0.1:37300):** HTTP malformado e lixo binário (400/404/431, travessia de pasta dá 404), handshakes sem chave ou de outra origem (fechados), cabeçalhos de extensão estranhos, 400 conexões com quadros quebrados (opcodes e bits RSV aleatórios, deflate inválido, bomba de compressão, tamanho de 2^40, quadro sem máscara, fragmento sem fim, ping grande ou comprimido) e 24 mil mensagens JSON aleatórias, metade comprimidas, de dentro de uma sala. O servidor seguiu respondendo e aceitando jogadores; conexões sem `join` caem em 10 s; o limite de 12 conexões por IP vale; o `err` do navegador continua limitado (1 por segundo, 300 caracteres). A memória (RSS) sobe para ~200 MB no primeiro fuzz e para ali: é reserva do Node, não vazamento.
- Ao testar conexões penduradas com `net`, leia o socket (`on('data')`), senão o cliente não percebe o fechamento e parece que o servidor não derrubou.

### Primeira vez e aba em segundo plano (verificado em dez/2026)

- **Jogador novo:** navegador sem nada salvo → nome → CRIAR SALA → lobby ("Sozinho, você treina com a Faísca") → partida com o tutorial 1/8 e o aviso PROTEGIDO, sem erros. Corrigido: o nome da sala era obrigatório e vinha vazio (agora vira "Sala de <nome>"); quem nascia nos cantos de baixo ficava escondido atrás das dicas do HUD, e no canto de cima atrás da caixa da Faísca (agora elas ficam transparentes).
- **Aba em segundo plano:** escondida (sem quadros, rede funcionando) por 30 s e 2 min, e congelada pelo navegador por 30 s e 2 min. Ao voltar: nenhum tiro próprio fantasma (tecla/botão soltos fora da aba não ficam presos), no máximo ~8 sons no primeiro segundo (sem rajada acumulada), sem reconexão e sem erros. No treino a Faísca abate quem ficou parado ("dormiu no ponto"); o replay da última morte aparece ao voltar.
- Para simular aba escondida no Chrome headless: sobrescreva `document.hidden`/`visibilityState`, dispare `visibilitychange` e segure os `requestAnimationFrame`; para congelar use CDP `Page.setWebLifecycleState`.

### Telas e textos (verificado em dez/2026)

- **Telas:** 1366×768, 1280×720, 1536×864 a 125%, 1280×720 a 150%, 2560×1080 (ultrawide), 1024×768 (4:3), 1024×600, 1920×1080 a 200% e 175% de zoom: página inicial sem nada transbordando, jogo com faixas laterais no ultrawide e em cima/embaixo no 4:3, HUD inteiro, placar e menus sem erro. Corrigido: em telas baixas (até 760 px de altura) os diálogos rolavam e escondiam o botão principal; agora CRIAR E ENTRAR, INICIAR PARTIDA e Continuar/Sair da sala ficam presos no pé do diálogo (`position: sticky`). Detalhe conhecido: em telas onde a escala do HUD fica entre 2,5 e 3 (1920×1080) o ícone da arma no cartão fica menor, porque `crisp()` só usa múltiplos inteiros do pixel.
- **Textos:** revisados os textos da página, do jogo, do servidor e da mesa de som. Corrigido: "o Faísca" → "a Faísca" (lobby e prévia solo) e a nota de desenvolvimento da mesa de som. A prévia solo (`previa.js`) trocava o subtítulo da página por texto exato e tinha parado de funcionar depois que o subtítulo mudou; agora as trocas são conferidas e falham alto, com teste em `revisao.test.js`. A prévia solo também embute todos os scripts (antes `hd2d.js` ficava de fora e o jogo quebrava) e os módulos `caos` e `chapeu` do servidor, e o teste confere que não sobra `<script src=`.

### Checklist de playtest (antes de pedir a publicação)

Os testes não veem a tela. Depois de `node salas.js testar`, abra http://127.0.0.1:37300 e confira:

1. Treino com a Faísca: andar, mirar, atirar, F, G, pular, dash, pegar caixa (E), trocar (Q), emote (T), som liga/desliga (N).
2. Uma sala de cada modo com duas abas: placar, anúncio de abate e de vingança, fim de partida, voto e troca de mapa.
3. Armas novas na mão (pegar de caixa): som, desenho do tiro e do golpe, quebra da lâmina.
4. Tela pequena (janela estreita) e tela cheia: HUD sem sobreposição.
5. Recarregar a aba no meio da partida: volta para a mesma sala sem boneco duplicado.
6. Sons: abra http://127.0.0.1:37300/sons.html e toque os sons novos ou alterados ao lado dos vizinhos (volume parecido, sem estalo), também com distância e lado.
7. Console do navegador sem erros. No servidor, nenhuma linha `[erro no navegador ...]`.

## 10. Limitações conhecidas

- No máximo **10 eixos** de visual, com **32 opções** cada, sem mudar o protocolo (`join` e a validação em `partida.js`).
- **Votação de mapa:** limitada a 6 mapas sorteados mais o SURPRESA, cabe nas teclas 1–9 mesmo com mais mapas.
- **Emotes:** 12 (`C.EMOTES`); as teclas 1–9 só alcançam os 9 primeiros (os ícones só pela roda, tecla T) e votam na tela de resultado.
- **Nomes nos abates:** `killer`/`victim` continuam no evento, mas só para exibição (feed, anúncios, cartão); a identidade (sequência, abate múltiplo, `killedBy`, câmera de abate) usa `kid`/`vid`.
- A partida da sala principal recomeça a cada publicação, porque o servidor reinicia.
- O bot só existe no treino e não conhece bandeiras nem zonas de domínio.
