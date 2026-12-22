# Pixel Pistolas

Jogo de tiro em pixel art, visto de cima, para jogar no navegador numa rede local (LAN). Um computador roda o servidor (Node.js, sem dependências) e os amigos entram pelo navegador no endereço dele. Cada sala tem sua partida, seu modo de jogo e seus mapas. Quem está sozinho numa sala treina contra o bot Faísca.

Detalhes de arquitetura, protocolo e formatos de dados estão em [docs/MANUAL-TECNICO.md](docs/MANUAL-TECNICO.md).

## Estrutura do repositório

| Caminho | O que é |
|---|---|
| `desenvolvimento/` | **O jogo atual.** Todas as mudanças são feitas aqui. |
| `desenvolvimento/public/` | Cliente (HTML, canvas, sons) servido ao navegador. |
| `salas.js` | Valida, testa e publica versões de `desenvolvimento/`; supervisiona a sala principal. |
| `.salas/` | Cópias das versões geradas pelo `salas.js` (fora do git). **Não edite.** |
| `.dados/` | Estatísticas dos jogadores (`estatisticas.json`; a sala de teste usa `estatisticas-teste.json`). Fora do git e fora das versões: sobrevive a cada publicação. |
| `server.js`, `public/`, `*.js` e `*.test.js` da raiz | Versão antiga do jogo, mantida para a sala original. Não recebe novidades. |
| `iniciar.bat`, `liberar-firewall.bat` | Atalhos para Windows: iniciar o servidor e liberar a porta no firewall. |
| `previas/` | Imagens e sons de referência. |
| `AGENTS.md` | Regras para quem (pessoa ou agente) mexe no projeto. |

## Portas

| Porta | Uso | Acesso |
|---|---|---|
| **37310** | Sala principal, onde os jogadores jogam | Toda a rede local |
| **37300** | Prévia de teste | Só o próprio computador (`127.0.0.1`) |

## Testar e ver a prévia

Requer Node.js 20 ou mais recente.

```sh
node salas.js testar
```

O comando copia `desenvolvimento/` para `.salas/<versão>`, confere a sintaxe de todos os `.js`, roda os testes e abre a prévia em **http://127.0.0.1:37300**. Ele fica rodando até ser interrompido.

Para rodar só os testes, sem rede:

```sh
cd desenvolvimento
node --test
```

Antes de reutilizar a porta 37300, verifique se não há alguém jogando nela.

## Publicação

Publicar troca a versão da sala principal e **reinicia a partida de todos os jogadores**. Por isso só acontece quando o Richard pede explicitamente a atualização. Autorização para desenvolver ou testar não vale para publicar.

Visão geral (detalhes no `AGENTS.md`):

- `node salas.js publicar` seleciona para a porta 37310 a mesma versão que passou no `testar`. Se `desenvolvimento/` mudou depois do teste, o comando recusa.
- `node salas.js iniciar` é o supervisor da sala principal. Ele reinicia o jogo sozinho quando a versão selecionada muda.
- O navegador de cada jogador percebe a versão nova, recarrega e entra de novo com o mesmo nome. O placar da partida recomeça.

## Controles

O jogo precisa de **teclado e mouse**. No celular ou tablet sem mouse, a tela inicial avisa isso; lá ainda dá para montar o personagem e ver o perfil e o Hall da Vergonha.

| Ação | Tecla |
|---|---|
| Andar | **W A S D** ou setas |
| Mirar (tiro preciso, anda mais devagar) | **Botão esquerdo** (segurar) |
| Atirar | **Botão direito** |

Quem prefere atirar com o botão esquerdo pode inverter no menu (**Esc**); a lista de controles da tela inicial acompanha a escolha.
| Faca ou lâmina da caixa (golpe de perto; a motosserra corta enquanto segura) | **F** ou **botão do meio** |
| Pular (esquiva das balas) | **Espaço** |
| Arrancada (dash) | **Shift** em movimento |
| Granada (abre passagens nas paredes por 15 s) | **G** |
| Recarregar | **R** |
| Pegar caixa ou arma no chão | **E** |
| Alternar pistola e arma especial | **Q** |
| Placar | **Tab** (segurar) |
| Emotes: GG, risada, provocar, dancinha, F, vacilou, foi mal, bora, calma e os ícones caveira, fogo e coração partido | **T** (segure, aponte com o mouse e solte; clique esquerdo também escolhe e o direito cancela) ou **1** a **9** (os ícones só pela roda) |
| Votar no próximo mapa (tela de resultado) | **1 a 9** ou clique |
| Ligar e desligar o som | **N** |
| Sair da sala | **Esc** |

## Armas

Todo mundo começa com a **pistola** (8 balas, recarga sem limite), a **faca** e a **granada**. As outras armas caem nas **caixas de suprimento**: você carrega uma arma especial por vez (**E** pega, **Q** troca com a pistola) e volta para a pistola quando a munição acaba.

| Arma | Pente | Dano | Como é |
|---|---|---|---|
| Escopeta | 6 | 19 × 6 | Espalha muito, de perto |
| SMG | 32 | 15 | A mais rápida |
| Precisão | 5 | 82 | Bala muito veloz, de longe |
| Ricochete | 12 | 38 | Quica 2 vezes na parede |
| Fuzil | 24 | 25 | Rápido e preciso |
| Revólver | 6 | 58 | Forte e certeiro |
| Besta | 7 | 74 | Atravessa 2 alvos |
| Gêmeas | 16 | 22 × 2 | Dois tiros por vez |
| Plasma | 10 | 34 | Quica 3 vezes e atravessa 1 alvo |
| **Chinelo** | 5 | 40 | O chinelo da mãe: gira no ar, quica 3 vezes ("tlec") e acerta com "PLAFT!" |
| **Lança-chamas** | 60 | 11 por chama (6 em zumbi) | Jato curto de fogo que atravessa até 4 alvos e deixa queimando: mais 3 de vida a cada 0,25 s por 1,5 s, sem acumular. Entrar no mar da Praia ou numa poça de bexiga apaga |
| **Lança-granadas** | 4 | explosão | Granada que explode ao bater em alguém, na parede ou no fim do alcance (75% do dano da granada de mão) |
| **Bexiga d'água** | 6 | nenhum | Estoura empurrando quem estiver perto (inclusive você) e deixa uma poça que escorrega por 8 s |

As caixas também trazem **lâminas**, que **substituem a faca** (tecla **F**) sem mexer na arma de fogo. Cada golpe gasta um uso. Quando acabam, a lâmina quebra e a faca volta. Quem morre deixa cair a arma especial e a lâmina, com o que sobrou.

| Lâmina | Usos | Dano | Como é |
|---|---|---|---|
| Faca | ∞ | 50 | A de sempre: perto e à frente |
| **Chicote** | 18 | 34 | Alcance longo (mais que o dobro da faca), mas estreito; estala na ponta |
| **Motosserra** | 90 | 8 por corte | Segure **F**: corta sem parar enquanto o motor ronca |
| **Espada longa** | 14 | 70 | Golpe lento e largo, que pega até quem está do lado |

## Criar uma sala

No diálogo **Criar sala**, escolha:

- **Nome da sala**, que aparece na lista para os amigos (em branco, vira "Sala de <seu nome>");
- **Mapa inicial** (os próximos são votados no fim de cada partida: a votação mostra até 6 mapas sorteados, nunca o atual, deixando por último os que saíram há pouco, e o cartão SURPRESA);
- **Modo de jogo**;
- **Modificadores**, que podem ser combinados.

O modo e os modificadores ficam fixos na sala. Se você estiver sozinho, treina contra o bot Faísca em "Todos contra todos", com placar separado. A partida do modo escolhido começa quando entra o segundo jogador.

**Completar com bots:** ao criar a sala (ou no lobby), dá para manter a sala com 4 ou 6 jogadores. Os bots ocupam as vagas que faltam, têm `[BOT]` no nome, saem quando chega gente e voltam quando alguém sai, sem reiniciar a partida. Funciona em todos os modos, em três níveis (fácil, normal e difícil). Vem desligado. Abate em bot não conta para o Hall, as estatísticas nem as conquistas, e jogar sozinho contra bots não é gravado (só a horda).

A Faísca sabe se virar: sem arma especial, vai buscar a caixa boa mais perto (prefere lâminas e ignora a bexiga); recua de quem está com lança-chamas ou motosserra; com o lança-granadas, só atira de meia distância e troca para a pistola quando você chega perto; com lâmina, encosta para golpear; e, com o chapéu roubável ligado, corre atrás dele e caça quem está de chapéu.

Na primeira vez no treino, a Faísca dá um **tutorial** em 8 passos num painel no canto: andar, atirar, faca, jogar granada, pular, dash, pegar uma arma de caixa e mandar um emote. Cada passo avança sozinho quando você faz a ação. Enquanto o tutorial está aberto, a Faísca anda mas não ataca. **Enter** pula o tutorial; para ver de novo, use "Rever o tutorial do treino" no menu (Esc).

## Modos de jogo

| Modo | Regra | Meta |
|---|---|---|
| Todos contra todos | Cada um por si | 15 abates ou 5 min |
| Times | Vermelho contra azul | 30 abates do time ou 5 min |
| Domínio | Quem está sozinho na zona dourada ganha 1 ponto por segundo; a zona muda de lugar a cada 25 s | 100 pontos ou 5 min |
| Domínio em times | Pontua o time que ocupa a zona sem rivais | 100 pontos ou 5 min |
| Corrida armamentista | Cada abate troca sua arma: pistola, escopeta, SMG, ricochete, precisão e por fim a faca. Munição infinita e sem caixas. Morrer por faca faz voltar uma arma; abate de granada não conta | Abate com a faca |
| Eliminação | Ninguém renasce na rodada (3 s de preparação, até 90 s de rodada). Se o tempo acabar, vence o time com mais vida somada. Quem entra no meio espera a próxima rodada | 4 rodadas |
| Captura de bandeira | Leve a bandeira inimiga até a sua base com a sua em casa. Quem carrega fica 20% mais lento e sem arrancada. A bandeira cai quando o portador morre; um aliado a devolve encostando nela, ou ela volta sozinha em 10 s | 3 capturas ou 8 min |
| Horda zumbi | Todos juntos contra ondas de zumbis (Zumbi, Corredor e Brutamontes). Quem cai volta na onda seguinte, perto dos companheiros vivos; quem entra no meio nasce junto do grupo e longe dos zumbis. **Cada jogador traz a sua parte de zumbis** (5 por pessoa na onda 1), e eles ficam 45% mais resistentes por jogador extra; a mordida é a mesma com 1 ou 8 pessoas. Cada onda começa com uma **caixa garantida** perto da equipe (nunca a bexiga) | Sobreviver a 10 ondas |

**Nos modos com times:**
- A divisão é automática. Quem entra vai para o time menor, e quem reconecta volta para o mesmo time.
- Se um time ficar com 2 jogadores a mais, quem morre nele troca de lado ao renascer. Na eliminação, o ajuste é feito no começo da rodada.
- Não há fogo amigo: balas, faca e granada passam pelos aliados. Só a sua própria granada continua te ferindo.
- O vermelho nasce na metade esquerda do mapa e o azul na direita. Na eliminação e na bandeira isso é obrigatório; nos outros modos é preferência.

### Modificadores

| Modificador | Efeito |
|---|---|
| Só faca | Sem tiros e sem granadas; só a faca. Também desliga as caixas. |
| Sem caixas | Não caem caixas de suprimento. |
| Um tiro mata | Qualquer acerto de bala ou faca mata. A granada continua normal. |
| Vida baixa | Todos começam com 50 de vida; as curas vão até 50. |
| Eventos do caos | A cada ~45 s, um evento de 12 s para todo mundo, avisado 3 s antes no topo da tela (veja abaixo). Vem desligado. |
| Chapéu roubável | Um balde de lata cai no mapa 8 s depois do início. Quem encosta veste; quem abate o dono rouba na hora. Segurar o chapéu dá **+1 ponto a cada 30 s** (soma aos abates no "Todos contra todos" e ao placar do time nos Times). No fim, quem ficou mais tempo com ele ganha o prêmio **REI DO CHAPÉU**. Só em Todos contra todos, Times e Domínio. Vem desligado. |

Na Corrida armamentista só valem **Um tiro mata** e **Vida baixa**, porque o modo já define as armas e não tem caixas.

### Cartão SURPRESA

Na votação do próximo mapa aparece também o cartão **SURPRESA**. Se ele vencer, o mapa é sorteado e a próxima partida (só ela) ganha uma destas regras:

| Surpresa | O que muda |
|---|---|
| Só chinelo | Todo mundo nasce com chinelo infinito e não caem caixas. |
| Motosserra para todos | Todo mundo nasce com motosserra no lugar da faca. |
| Gelo | O mapa inteiro escorrega a partida toda. |
| Lança-granadas para todos | Todo mundo nasce com lança-granadas. |
| Caos dobrado | Eventos do caos ligados e duas vezes mais frequentes. |

Na Corrida armamentista só saem Gelo e Caos dobrado. Com "Só faca", não saem as surpresas de arma.

### Eventos do caos

Os eventos saem em ordem embaralhada, sem repetir até todos terem saído.

| Evento | O que acontece |
|---|---|
| Queda de energia | O mapa escurece; só sobra a luz em volta de cada jogador e dos tiros. |
| Festa rave | Canhões de luz, batida e todo mundo dançando, um pouco mais rápido. |
| Chuva de granadas | Granadas caem do céu perto dos jogadores; o círculo no chão avisa onde vão cair. O abate fica na conta do CÉU. |
| Piso escorregadio | Chão de gelo: o boneco demora para acelerar e continua deslizando ao soltar a tecla. |
| Pulo de mola | Pulos mais altos e mais longos (e mais tempo desviando de bala). |
| Hora do café | Todo mundo bem mais rápido. |

## Mapas

Todos têm 40 × 24 tiles e são lugares temáticos, com cenário e bichos próprios:

| Mapa | Lugar |
|---|---|
| **Velho Oeste** | Rua de terra com saloon, delegacia do xerife, poço no meio, carroças, barris, fardos de feno e cactos. |
| **Estação** | Dois trilhos com vagões e uma locomotiva parados, plataforma com pilares, bancos, bancas de jornal e a bilheteria. |
| **Praia** | Mar raso em cima (dá para andar), barcos e pedras, guarda-sóis, coqueiros, castelos de areia, torre do salva-vidas, quiosques e calçadão. |
| **Cemitério** | À noite: capela, cripta, estátua de anjo no cruzamento, lápides, túmulos com velas, árvores secas e abóboras. |
| **Porto** | Contêineres coloridos, guindaste, caixas de madeira, tambores, barreiras e uma avenida de asfalto. |
| **Parque** | Parque de diversões: carrossel no centro, roda-gigante, tenda de circo, barracas, xícaras e carrinhos de balão. |
| **Fazenda** | Celeiro, plantações, cercas e galinhas. |
| **Cidade** | Prédios, ruas com faixa e carros estacionados. |

Os seis primeiros são espelhados: o lado vermelho (esquerda) é igual ao azul (direita).

O cenário segue o mesmo estilo **HD-2D** dos personagens: cada lugar tem a sua luz (sol de tarde no Velho Oeste, sol a pino na Praia, lua no Cemitério, pôr do sol com sombras compridas na Cidade), paredes e objetos projetam sombra no chão e ganham luz no topo. Na Praia, quem anda no mar raso aparece refletido na água, com ondinhas e espuma. No Cemitério, as velas dos túmulos e os postes iluminam a noite. Curas, raio, caixas de suprimento (com paraquedas listrado), granadas e bichos têm sombra própria. Na **Queda de energia**, cada jogador acende uma lanterna para onde mira e as luzes de emergência piscam em vermelho.

Elementos de todo mapa:

- **Nascimentos:** pelo menos 4 em cada metade.
- **Zona:** na maioria dos modos, a zona azul dá 35 de escudo a quem ficar 1,5 s nela sem rivais. No Domínio, a zona é dourada e dá pontos.
- **Curas** (+40 de vida) e o **raio central**, que dá tiro rápido por 6 s.
- **Caixas de suprimento:** caem de paraquedas a cada 7 a 16 s com uma arma especial (escopeta, SMG, precisão ou ricochete). Você guarda uma especial por vez e a deixa no chão ao morrer.
- **Bases das bandeiras:** a vermelha à esquerda e a azul à direita.
- **Paredes quebráveis:** a granada abre passagens que se reconstroem com o tempo.

## Personagem

Na tela inicial, monte o visual com 10 itens: pele, cabelo, cor do cabelo, barba, roupa, calça, acessório, chapéu, calçado e costas (capa, mochila, asas ou jetpack). Também escolha a cor da roupa entre 10.

O **🎲 Aleatório** sorteia tudo. O visual fica salvo no navegador (`localStorage`). Visuais salvos antes da chegada do chapéu são convertidos sozinhos: quem usava boné, gorro ou bandana como "cabelo" mantém o chapéu sobre cabelo curto.

Nos modos com times, a roupa fica na **cor do time** (fora deles, volta a cor escolhida), com uma faixa no ombro e um anel grosso no chão.

**Daltonismo:** as 10 cores de roupa foram escolhidas para continuar diferentes com os tipos mais comuns de daltonismo, e os times (vermelho e azul) também. A barra de vida vai de verde-azulado (cheia) a amarelo-limão e laranja (pouca); com pouca vida ela pulsa devagar, um aviso que não depende de cor. Quem tinha escolhido uma cor antes continua com a cor de mesmo nome, no tom novo.

O visual segue o estilo **HD-2D** (pixel art moderna): bonecos *chibi* com cabeça grande, contorno escuro colorido, luz vinda de cima e da esquerda com luz de contorno e uma sombra oval no chão que encolhe no pulo. O corpo anima ao respirar, andar, pular (subindo e caindo), no dash (com rastro), olha para onde a mira aponta e faz pose em alguns emotes (GG, risada, dancinha, mão no rosto). Os zumbis da horda seguem o mesmo estilo, com olhos que brilham. Cada peça dos bonecos (cabelo, roupa, chapéu…) é um PNG em `desenvolvimento/public/arte/personagens/` que pode ser redesenhado sem mexer no código: veja [docs/ARTE-PERSONAGENS.md](docs/ARTE-PERSONAGENS.md).

As armas também são HD-2D: cada uma das 14 armas, a faca, as lâminas da caixa e a granada têm desenho próprio, com a peça principal na cor da arma (a mesma do HUD e da caixa). Tiros na parede soltam faíscas, lascas e fumaça; o escudo segurando um golpe mostra um **TONG!**, a chinelada um **PLAFT!**, e as explosões deixam fumaça escura subindo. O HUD da partida tem molduras de pixel art com ícones (vida com rastro do dano, escudo, munição, granada, dash, pulo, sinal), o desenho da arma na mão, o feed de abates com o desenho da arma usada, minimapa e roda de emotes no mesmo estilo. Cada conquista e cada prêmio do vexame tem um emblema próprio (no aviso da partida, na tela de resultado, no perfil e no Hall da Vergonha), e a tela inicial mostra um mapa do jogo ao fundo e as armas desenhadas na lista de suprimentos.

## Zoeira

- **VINGANÇA!**: quando você abate quem te matou. Se acertar as contas com dois de uma vez, vira **VINGANÇA DUPLA!**.
- **DERRUBOU O REI!**: quando você abate quem lidera sozinho em abates. Quando muda o líder, a torcida aplaude.
- **Sequência perdida**: morrer depois de 3 ou mais abates seguidos toca um trombone triste. Se explodir com a própria granada, leva vaia.
- **Escudo**: o tiro que bate no escudo faz "TONG!" e solta faíscas azuis.
- **Tontura**: quem dá dash direto na parede fica com estrelinhas na cabeça.
- **Coro**: se duas pessoas mandam o mesmo emote em até 1 segundo, a sala canta junto e chovem balões. No treino, a Faísca às vezes repete o seu emote e faz coro com você.
- **Dorminhoco**: quem passa 3 segundos sem fazer nada (nem mexer a mira) solta "zzz". Se morrer assim, o feed avisa que dormiu no ponto.
- **Faísca falante**: no treino, o bot provoca quando abate, reclama quando morre e chama quem fica parado.
- **Prêmios do vexame**: na tela de resultado, aparecem Peneira de Chumbo (mais mortes), Mão de Alface (pior pontaria, com 10 tiros ou mais), Tatu do Escudo (mais escudos), Coveiro (mais abates de granada), Faca de Pau (mais facadas) e, com o chapéu, Rei do Chapéu (mais tempo com ele).
- **Câmera de abate**: quando você morre, a tela escurece com um holofote em quem te abateu, um cartão mostra a arma e quanta vida sobrou para ele, e uma janelinha repete os 2 segundos antes da morte. Dá para desligar no menu (Esc).

Os sons são sintetizados na hora, sem arquivos: cada arma tem o seu tiro, os passos mudam com o chão do mapa (terra, areia, pedra/asfalto, grama), quem está longe soa mais baixo e abafado e cada som vem do lado certo. Na tela inicial, o quadro **SOM** tem o volume e o "sem som" (os mesmos do menu da partida) e botões para ouvir tiro, recarga, granada e passos antes de jogar. O link **ouvir todos os sons do jogo** abre a mesa de som (**/sons.html**), com um botão para cada som.

No menu da partida (**Esc**) também dá para desligar os **sons de zoeira** (vaia, trombone, coro e falas da Faísca) sem tirar os sons do jogo, e o som inteiro com **N**.

## Estatísticas e Hall da Vergonha

Cada partida que termina fica guardada pelo **nome** do jogador (maiúsculas não importam). Na tela inicial, ao digitar o nome, aparece o **perfil**: partidas, vitórias, K/D, abates, mortes, melhor sequência, pontaria, vezes em último lugar ("lanterna"), as armas que mais abateram, os prêmios do vexame e a melhor onda da horda.

- O treino com a Faísca não conta. Quem sai antes do fim da partida também não leva aquela partida, nem quem entrou e não fez nada até o fim.
- Horda tem números separados (partidas, vitórias, zumbis, melhor onda): os zumbis não entram no K/D.
- "Jogador" (sem nome) e o bot não são guardados.
- O botão **HALL DA VERGONHA** mostra as piores marcas do servidor: mais mortes, mais vezes em último, mais prêmios do vexame, pior K/D (mínimo de 3 partidas), pior pontaria (mínimo de 100 tiros) e mais mortes na horda.
- As estatísticas são gravadas no servidor de forma assíncrona (uma escrita por vez, arquivo temporário renomeado por cima) e também no desligamento do servidor, sem perder o que estava pendente.

Limites por computador: no máximo **12 conexões abertas** e **4 salas criadas** ao mesmo tempo; ao passar do limite aparece um aviso pedindo para fechar uma aba ou sala.

### Conquistas

São 17 conquistas bobas. Cada uma vale uma vez por nome e aparece num aviso dourado com trombetinha. No perfil, as ganhas ficam em dourado; passe o mouse para ver a descrição e a data. O treino com a Faísca não dá conquista.

| Conquista | Como ganhar |
|---|---|
| PRIMEIRO SANGUE | Fazer o primeiro abate de uma partida |
| CHINELADA DA MÃE | Abater alguém com o chinelo |
| CHURRASQUEIRO | Abater alguém com o lança-chamas |
| BANHO COLETIVO | Molhar 3 pessoas com uma bexiga só |
| O TROCO | Abater quem te abateu |
| REGICIDA | Derrubar o rei (quem lidera sozinho) |
| TIRO NO PÉ | Morrer com a própria explosão |
| CASTIGO DIVINO | Morrer com uma granada do céu (eventos do caos) |
| SONECA FATAL | Ser abatido dormindo |
| CHAPELEIRO MALUCO | Roubar o chapéu de alguém |
| IMPARÁVEL | 5 abates seguidos sem morrer |
| CORAL DA FIRMA | Entrar num coro de emotes |
| QUEIJO SUÍÇO | Morrer 10 vezes numa partida |
| PACIFISTA | Terminar uma partida sem atirar, esfaquear nem jogar granada |
| LANTERNINHA | Terminar em último (3 ou mais jogadores, fora dos times) |
| SOBREVIVENTE | Vencer as 10 ondas da horda |
| VETERANO | Jogar 10 partidas |

Os números ficam em `.dados/estatisticas.json` na raiz do repositório. Para zerar, apague o arquivo com o servidor parado. Se o arquivo estragar, o servidor guarda uma cópia `estatisticas.json.corrompido-<data>` e recomeça do zero.

## Problemas comuns

- **Os amigos não conseguem entrar:** confira o endereço mostrado pelo servidor (`http://<ip-do-computador>:37310`) e libere a porta no firewall. No Windows, use `liberar-firewall.bat`.
- **A prévia não abre:** a porta 37300 só aceita o próprio computador. Veja se outro `node salas.js testar` já está rodando.
- **"Há mudanças sem validar":** `desenvolvimento/` mudou depois do último teste. Rode `node salas.js testar` de novo.
- **O jogo recarregou sozinho:** o servidor recebeu uma versão nova. O navegador volta para a sala com o mesmo nome, mas o placar recomeça.
