# Pixel Pistolas

- Faça mudanças no jogo em `desenvolvimento/`. Os arquivos antigos na raiz e em `public/` ainda atendem a sala original. Nunca edite uma versão em `.salas/`.
- A única sala principal usa a porta 37310. A única porta de teste é 37300, restrita a 127.0.0.1. Verifique conexões e o processo antes de reutilizar a porta de teste. Se houver jogador, preserve a partida e rode os testes sem rede em desenvolvimento enquanto aguarda.
- Valide com `node salas.js testar` na raiz. O comando copia o jogo por versão, verifica a sintaxe, roda os testes e abre uma prévia local. Confira no navegador antes de publicar.
- Só publique quando Richard pedir explicitamente a atualização dos jogadores. A autorização para desenvolver ou testar não autoriza a publicação.
- Após a autorização, rode `node salas.js publicar`. O comando exige a mesma versão que passou nos testes. Na primeira migração, identifique e encerre somente o servidor antigo do jogo na 37310 e inicie `node salas.js iniciar` na raiz, mantendo a porta. Nas próximas publicações o supervisor reinicia o jogo ao mudar a versão selecionada. Se não estiver ativo, inicie o supervisor. Verifique a nova versão e a reconexão. O cliente recarrega ao detectar a mudança de versão no welcome e entra novamente com o nome salvo. O placar da partida é reiniciado.
