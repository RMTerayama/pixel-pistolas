// Funções comuns das ferramentas de arte (molde.js e importar-arte.js).
'use strict';
const fs = require('fs');
const path = require('path');
const PNG = require('../png');
const SK = require('../public/skins');

const PASTA = process.env.PP_ARTE_PASTA || path.join(__dirname, '..', 'public', 'arte', 'personagens');   // PP_ARTE_PASTA: só para testes
const MANIFESTO = path.join(PASTA, 'personagens.json');
const FUNDO = [0, 255, 0];                 // verde de chroma key: fundo do molde (some na importação)

const lerManifesto = () => JSON.parse(fs.readFileSync(MANIFESTO, 'utf8'));
const gravarManifesto = m => {
  const json = JSON.stringify(m, null, 1).replace(/\[\s+([-\d.,\s]+?)\s+\]/g, (_, inner) => '[' + inner.replace(/\s+/g, '') + ']');
  fs.writeFileSync(MANIFESTO, json + '\n');
};

// "cabelo/4-longo.png", "cabelo/4", "cabelo 4" ou "corpo" -> {cat, op, arquivo, camadas}
function folhaDe(nome) {
  const limpo = String(nome).replace(/\\/g, '/').replace(/\.png$/, '').replace(/\s+/g, '/');
  const [cat, resto] = limpo.split('/');
  const def = SK.FOLHAS[cat];
  if (!def) throw Error(`categoria desconhecida: ${cat} (use: ${Object.keys(SK.FOLHAS).join(', ')})`);
  let op = null;
  if (def.eixo !== undefined) {
    const nomes = SK.OPTIONS[def.eixo].names;
    op = resto === undefined ? NaN : parseInt(resto, 10);
    if (!(op >= 0 && op < nomes.length)) throw Error(`opção inválida para ${cat}: use 0 a ${nomes.length - 1} (${nomes.map((n, i) => i + '=' + n).join(', ')})`);
  }
  return { cat, op, arquivo: SK.arquivoDe(cat, op), camadas: def.camadas };
}

const lerPNG = file => PNG.decode(fs.readFileSync(file));
const gravarPNG = (file, img) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, PNG.encode(img)); };
const hex = c => '#' + c.slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('');

module.exports = { PASTA, MANIFESTO, FUNDO, SK, lerManifesto, gravarManifesto, folhaDe, lerPNG, gravarPNG, hex };
