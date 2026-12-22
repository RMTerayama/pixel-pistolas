# Arte dos personagens (folhas PNG)

Os bonecos dos jogadores são montados no jogo a partir de folhas PNG em
`desenvolvimento/public/arte/personagens/`. Cada opção do editor (cabelo "Longo", roupa "Terno", chapéu "Cauboi"…)
é um arquivo. Para trocar o desenho de uma peça, basta trocar o PNG dela. Os zumbis (`zumbis.js`) e o braço da arma (que
gira com a mira, em `skins.js`) continuam desenhados por código.

A arte atual (estilo v3, no espírito dos fliperamas dos anos 90) é desenhada por código em
`ferramentas/personagem-v3.js` e convertida em PNG por `ferramentas/exportar-personagens.js`. Cada parte do corpo é uma
forma com volume (elipse, cápsula), iluminada de cima e da esquerda e pintada em **5 tons** (`HD2D.tons`: sombra puxada
para o roxo, luz para o amarelo claro), com dobras de tecido, mechas e um risco escuro onde uma parte encosta na outra.
A arte já sai sombreada, por isso todas as folhas têm `"luz": false`. É o ponto de partida: troque peça por peça.

## O que não muda

- A grade de cada quadro é **33 × 54** (3 subpixels por pixel do mundo = 11 × 18 do mundo). A hitbox não depende da arte.
- O boneco olha para a **direita**. O jogo espelha sozinho para a esquerda.
- O contorno colorido e o antisserrilhado vêm do `hd2d.js` (`finish`), por cima da arte. A luz automática também, mas só
  nas folhas sem `"luz": false` (nenhuma das atuais).
- Não é preciso mexer em código para trocar uma folha que já existe. Opção nova no editor exige código (`OPTIONS` em
  `skins.js`) e respeita o limite de 32 opções por eixo.

## Formato de uma folha

- **Colunas:** os 55 quadros, lado a lado, cada um com 33 px de largura, nesta ordem:
  `idle0`–`idle5`, `piscar0`, `walk0`–`walk7`, `jump0 fall0 land0 dash0`, `up0`–`up3`, `laugh0`–`laugh3`, `dance0`–`dance5`, `sad0`–`sad3`, `chama0`–`chama2`, `calma0`–`calma2`,
  `respeito0 respeito1`, `marra0`–`marra2`, `treme0 treme1`, `dor0 voo0 voo1 caido0 caido1`
  (respiração, piscada, corrida, pulo, queda, amortecer o pouso, dash, comemorar, risada, dancinha, mão no rosto,
  chamar, pedir calma, mão no peito, mostrar o muque, tremer, careta ao levar tiro, voando ao morrer, caindo no chão e estirado). Em `walk0` e `walk4` um pé toca o chão: é nesses quadros que o jogo solta a poeira. `piscar0` tem o corpo
  igual ao de `idle0`. Os quadros de morte (`voo`, `caido`) são desenhados **em pé**: o jogo gira o boneco, até 90° de
  costas para o chão, por isso a luz deles vem de outro lado (de cima e da direita em `caido`).
- **Linhas:** uma por camada da categoria, cada uma com 54 px de altura:

| Arquivo | Camadas (de cima para baixo na folha) |
|---|---|
| `corpo.png` | `mao`, `cabeca`, `olhos`, `orelha` |
| `cabelo/N-nome.png` | `cabeloTras`, `cabelo` |
| `barba/N-nome.png` | `barbaPeito`, `barba` |
| `roupa/N-nome.png` | `capuz`, `manga`, `tronco` |
| `calca/N-nome.png` | `pernaTras`, `pernaFrente`, `quadril` |
| `acessorio/N-nome.png` | `acessorio` |
| `chapeu/N-nome.png` | `chapeu` |
| `calcado/N-nome.png` | `peTras`, `peFrente` |
| `costas/N-nome.png` | `costas`, `alca` |

Uma folha de roupa tem, portanto, 1056 × 162 px. O número no nome é o índice da opção no editor; o nome vem do texto
da opção, sem acento.

- **Ordem de desenho no jogo** (de trás para a frente):
  `costas, cabeloTras, capuz, pernaTras, peTras, manga, mao, pernaFrente, peFrente, quadril, tronco, alca, TIME, barbaPeito, cabeca, olhos, barba, cabelo, orelha, chapeu, acessorio`.
  Na risada e na mão no rosto, `manga` e `mao` vão para a frente de tudo. `TIME` é a faixa do time no ombro,
  desenhada pelo código na posição `ombro` do manifesto.

## Transparência (alfa)

| Alfa | Significado |
|---|---|
| 255 | **Material**: a cor é a base e o jogo aplica a luz (topo quente, base fria, luz de contorno). |
| 254 | **Detalhe sobre o material** desta camada (costura, botão, listra): cor exata, mas conta como a mesma parte para a luz. |
| 128–253 | **Detalhe solto** (olho, boca, brilho): cor exata, sem luz. |
| abaixo de 128 | Vazio. |

Para a luz, uma "parte" é a mesma camada com a mesma cor no PNG. Arte já sombreada (feita por IA ou à mão com
sombras pintadas) deve ficar sem luz automática: o importador marca isso no manifesto com `"luz": false`.

## Cores marcadoras (pele, cabelo e roupa do jogador)

Algumas cores não aparecem no jogo: viram a cor que o jogador escolheu. A troca é `cor escolhida × a + k`, em cada canal.

| Canal | Base | Sombra | Luz |
|---|---|---|---|
| roupa (cor do jogador ou do time) | `#ff00ff` | `#b400b4` | `#ff80ff` |
| pele | `#00ffff` | `#00b4b4` | `#80ffff` |
| cabelo | `#ffff00` | `#b4b400` | `#ffff80` |

O manifesto tem outros tons (por exemplo `#ff01ff`, `#ff02ff`) criados pelo exportador (sombras e brilhos calculados a partir da cor escolhida). Quem
desenha precisa só dos nove acima. Qualquer outra cor é usada como está.

## `personagens.json` (manifesto)

- `grade`: `[33, 54]`.
- `quadros`: os 55 nomes, na ordem das colunas.
- `ombro`: posição `[x, y]` da faixa do time em cada quadro.
- `marcadores`: `{cor, canal, a, k}`. `canal` é `roupa`, `pele`, `cabelo` ou `fixo` (cor fixa trocada por `k`).
- `risco`: camadas que, em arte já sombreada, escurecem a borda do que está embaixo delas (o risco de contato entre
  braço e tronco, chapéu e cabelo...). É feito na montagem, porque cada folha não sabe o que haverá embaixo.
- `opcoes`: ajustes por arquivo:
  - `"luz": false`: arte já sombreada, tudo vira detalhe (só ganha contorno);
  - `"olhar": true`: a peça acompanha o olhar (óculos, tapa-olho);
  - `"escondeOrelha": true`: o cabelo ou chapéu cobre a orelha;
  - `"prendeCabelo": true`: chapéu fechado, o cabelo da frente não aparece por cima dele (a coroa deixa passar).

## Ferramentas (rode em `desenvolvimento/`)

1. **Molde:** `node ferramentas/molde.js roupa/5 molde.png [--escala 8] [--sem-corpo]`
   Gera a folha ampliada sobre fundo verde `#00FF00`, com o boneco de referência em tons de verde e as divisões dos
   quadros em verde-escuro. A peça aparece com as cores reais e as marcadoras.
2. **Desenho:** redesenhe a peça por cima do molde (IA ou editor de pixel art). Mantenha:
   - o fundo verde e o tamanho da imagem (qualquer ampliação serve, desde que seja a imagem inteira);
   - a peça dentro de cada quadro, no mesmo lugar;
   - as cores marcadoras nas partes que mudam com a escolha do jogador;
   - poucas cores, sem degradê nem borda borrada.

   Salve em **PNG** (JPG e WebP não servem: a compressão estraga as cores).
3. **Importar:** `node ferramentas/importar-arte.js desenho.png roupa/5 [--luz] [--camada tronco] [--quadro idle0] [--juntar 14] [--teste]`
   - Descobre a ampliação. Cada pixel do jogo vira a cor mais comum no miolo do bloco.
   - Verde e transparência viram vazio.
   - Tons quase iguais se juntam (`--juntar`; 0 desliga).
   - Cores perto das marcadoras viram a marcadora.
   - Sem `--luz` a arte é tratada como já sombreada.
   - `--camada` e `--quadro` trocam só uma linha ou uma coluna da folha.
   - `--teste` mostra o resultado sem gravar.
4. **Conferir:** `node ferramentas/ver-personagens.js ver.png [--folha roupa/5] [--linhas 6] [--escala 4]`
   Gera uma prancha com bonecos sorteados em todas as poses, já com luz e contorno; a última linha tem a faixa do
   time. Depois confira no jogo (`node salas.js testar` na raiz).
5. `node ferramentas/exportar-personagens.js [--forcar] [--gerador personagem-v2] [--saida pasta]` recria as
   folhas a partir do desenho por código (`personagem-v3.js`; com `--gerador personagem-v2` ou `personagem-procedural`, os estilos antigos).
   Sem `--forcar` não sobrescreve nada: serve para recuperar uma folha apagada. `--saida` grava noutra pasta, para
   comparar. Atenção: com `--forcar` na pasta do jogo, folhas redesenhadas à mão ou por IA são substituídas.

## Dicas para pedir a uma IA

- Mande o molde como imagem de referência e peça para **manter o tamanho, o fundo verde e a posição em cada quadro**.
- Peça "pixel art, poucas cores, sem antisserrilhado, sem sombra fora da peça, sem texto".
- Peça a cor marcadora exata (por exemplo "partes da roupa em magenta puro #FF00FF, sombra #B400B4").
- Geradores de imagem costumam errar a grade e mudar o desenho de um quadro para outro. Funciona melhor pedir um
  quadro por vez (`--quadro`) ou desenhar `idle0` e ajustar os outros a partir dele.
- Rode o importador com `--teste` primeiro. Muitas cores ou forma estranha indicam que a imagem saiu borrada.

## Como o jogo carrega

- **Navegador:** `skins.js` busca `arte/personagens/personagens.json` e os PNG e lê os bytes com `png-leitor.js`
  (`DecompressionStream`), sem canvas, porque o canvas alteraria as cores com alfa 253/254. Até a arte chegar, os
  bonecos não aparecem (alguns milissegundos na abertura da página).
- **Prévia solo** (`previa.js`): a arte vai embutida no HTML (`window.PP_ARTE`).
- **Node** (testes e ferramentas): `skins.js` lê a pasta na hora em que é carregado (`carregarDaPasta`).
- O teste `arte.test.js` confere nomes, tamanhos, alfas, manifesto, todas as opções em todas as poses e o
  caminho molde → importar.
