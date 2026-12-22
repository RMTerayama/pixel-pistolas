# Roteiro do teste com pessoas

Perguntas que o teste responde:

1. **O cenário detalhado atrapalha enxergar os jogadores?**
2. **Os bots deixam a sala pequena mais divertida, ou atrapalham?**
3. **O lança-chamas vale a pena pegar, sem ficar forte demais?**

## Antes

- De 4 a 6 pessoas, cada uma no seu computador, de preferência com telas de tamanhos diferentes.
- A prévia local (porta 37300) só abre no próprio computador. Para jogar com outras pessoas, a versão precisa estar na sala
  principal, e só o Richard decide a publicação.
- Uma pessoa não joga: só observa e anota.
- Não diga que os assuntos são enxergar os jogadores, os bots e o lança-chamas. Diga só "joguem normalmente" e pergunte no fim.

## Partidas (cerca de 35 minutos)

| Ordem | Mapa | Modo | Por que este mapa |
|---|---|---|---|
| 1 | Fazenda | todos contra todos | Aquecimento; na medição é um dos mapas em que o boneco mais aparece |
| 2 | Cemitério | todos contra todos | O mais escuro: o pior caso |
| 3 | Cidade | times | Asfalto escuro e muitos objetos |
| 4 | Porto | times | Asfalto escuro e contêineres coloridos |
| 5 | Cemitério | horda | Zumbis no escuro |
| 6 | Velho Oeste | todos contra todos, **só 2 pessoas**, sem bots | Base de comparação dos bots |
| 7 | Velho Oeste | as mesmas 2 pessoas, "Completar com bots": 4, nível normal | O caso para o qual os bots foram feitos |
| 8 | Praia | times, 2 ou 3 pessoas, bots até 6, nível normal | Bot como parceiro de time; mar para apagar o fogo |

Nas partidas 6 e 7, quem sobrar pode assistir. Na 8, peça para uma pessoa entrar no meio e outra sair: o bot deve dar e
retomar a vaga sem ninguém reclamar.

## O que o observador anota

Um risco para cada vez que alguém:

| Situação | Fazenda | Cemitério | Cidade | Porto | Horda |
|---|---|---|---|---|---|
| Perguntou "cadê eu?" ou parou para se achar | | | | | |
| Levou tiro e disse que não viu quem atirou | | | | | |
| Atirou em um objeto achando que era jogador | | | | | |
| Tentou atravessar um muro, uma cerca ou um objeto | | | | | |
| Reclamou de travada | | | | | |
| Usou emote (e alguém reagiu) | | | | | |

Bots e lança-chamas (partidas 6 a 8; para o lança-chamas, vale em todas):

| Situação | Partida 6 | Partida 7 | Partida 8 | Outras |
|---|---|---|---|---|
| Ficou mais de 10 s sem achar ninguém | | | | |
| Riu ou xingou um bot | | | | |
| Bot parado, preso ou andando sem sentido (anote o mapa e o lugar) | | | | |
| Pegou o lança-chamas da caixa | | | | |
| Abateu com o lança-chamas | | | | |
| Trocou o lança-chamas por outra arma, ou reclamou dele | | | | |
| Correu para a água para apagar o fogo | | | | |

## Perguntas no fim (cada um responde sozinho, antes de conversar)

1. Em qual mapa foi mais difícil enxergar os outros? E em qual foi mais fácil?
2. De 1 a 5, quão fácil foi se achar na tela depois de renascer?
3. Alguma coisa do cenário parecia jogador, item ou passagem, mas não era?
4. Alguma parede não parecia parede?
5. Se pudesse tirar uma coisa da tela, o que tiraria?
6. Com 2 pessoas, qual partida foi melhor: sem bots ou com bots? Por quê?
7. O bot estava fácil demais, no ponto ou difícil demais? O que ele fez de mais estranho?
8. Você jogaria de novo com bots no seu time?
9. Qual arma você quer que venha na caixa? E qual dá vontade de largar?
10. Quando você pegou fogo, entendeu o que estava acontecendo e como apagar?

## Como decidir

- **Mexer no mapa:** duas ou mais pessoas citam o mesmo mapa na pergunta 1, ou "não vi quem atirou" aparece nele pelo menos o
  dobro das vezes que aparece na Fazenda.
- **Mexer em um objeto:** duas ou mais pessoas citam o mesmo objeto nas perguntas 3 ou 4.
- **Deixar como está:** nota média 4 ou mais na pergunta 2 e nenhum dos casos acima.

- **Bots:** se a maioria preferir a partida 7 à 6, a opção fica (e dá para discutir se vem ligada). "Difícil demais" ou "fácil demais"
  de duas ou mais pessoas: mexer em `C.BOT_LEVELS` (`shared.js`). Bot preso no mesmo lugar duas vezes: é defeito, corrigir.
- **Lança-chamas:** ninguém quer (pergunta 9) e menos de 1 abate a cada 2 caixas pegas: subir o alcance (`life`). Duas ou mais
  pessoas reclamam de morrer para ele: baixar `C.BURN.damage` de 3 para 2. Ninguém entendeu que a água apaga: avisar na tela.

O que é mais simples de mexer no cenário: a força do fio claro (`FIO`, em `temas.js`), a luz do lugar (`LOOK`, em `temas.js`) e, por
último, as cores do chão.

## O que já foi medido (21/12/2026)

`ferramentas/medir-contraste.js` mede, em todo ponto onde dá para pisar, quanto da beirada do boneco tem cor parecida demais com
o chão ("some"). "Antes" é a versão anterior aos objetos detalhados. A medição não conta as luzes das lâmpadas nem o movimento,
que ajudam a enxergar; ela compara mapas, não substitui o teste.

| Mapa | Antes | Agora | Nos 5% piores pontos: antes | agora |
|---|---|---|---|---|
| Velho Oeste | 0,4% | 0,2% | 4,6% | 2,4% |
| Estação | 1,5% | 1,6% | 11,0% | 11,0% |
| Praia | 0,2% | 0,4% | 1,7% | 3,4% |
| Cemitério | 48,9% | 18,0% | 57,4% | 25,1% |
| Porto | 5,7% | 2,1% | 43,9% | 15,4% |
| Parque | 0,5% | 0,7% | 6,5% | 6,9% |
| Fazenda | 0,4% | 0,2% | 3,8% | 2,8% |
| Cidade | 12,4% | 4,7% | 45,3% | 17,3% |

Os objetos detalhados quase não mudaram esses números. O que pesava era o chão escuro, igual ao contorno do boneco; por isso
Cemitério, Porto e Cidade ganharam um fio claro em volta de jogadores e zumbis.
