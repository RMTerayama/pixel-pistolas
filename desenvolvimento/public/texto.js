// Pixel Pistolas — texto no canvas, usado por todo o cliente.
//   sombra(ctx, s, x, y, cor, tamanho, lado)      sombra preta de 1 pixel (HUD, tutorial, câmera de abate)
//   contorno(ctx, s, x, y, cor, tamanho, borda)   contorno preto, centralizado (anúncios, placar, resultado)
window.Texto = (() => {
  const fonte = size => `bold ${size}px "Courier New", monospace`;
  function sombra(ctx, s, x, y, cor = '#fff', size = 8, align = 'left') {
    ctx.font = fonte(size); ctx.textAlign = align;
    ctx.fillStyle = '#000'; ctx.fillText(s, x + 1, y + 1);
    ctx.fillStyle = cor; ctx.fillText(s, x, y);
  }
  function contorno(ctx, s, x, y, cor, size, borda = 3) {
    ctx.font = fonte(size); ctx.textAlign = 'center';
    ctx.fillStyle = '#000';
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (dx || dy) ctx.fillText(s, x + dx * borda / 2, y + dy * borda / 2);
    ctx.fillStyle = cor; ctx.fillText(s, x, y);
  }
  return { fonte, sombra, contorno };
})();
