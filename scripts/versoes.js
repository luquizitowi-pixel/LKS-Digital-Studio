'use strict';
/**
 * O ?v= de cada CSS e JS nas páginas é a marca do conteúdo do arquivo. Como o navegador guarda esses
 * arquivos por um ano, a marca precisa mudar junto com o arquivo.
 * Depois de mudar qualquer CSS ou JS: node scripts/versoes.js
 * Só conferir (usado nos testes):      node scripts/versoes.js --conferir
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const conferir = process.argv.includes('--conferir');
const velhas = [];

for (const page of fs.readdirSync(ROOT).filter((f) => f.endsWith('.html'))) {
  const file = path.join(ROOT, page);
  const before = fs.readFileSync(file, 'utf8');
  const after = before.replace(/\b(href|src)="(\/?(?:css|js)\/[^"?]+\.(?:css|js))(?:\?v=[^"]*)?"/g, (_, attr, ref) => {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, ref))).digest('hex').slice(0, 8);
    return `${attr}="${ref}?v=${hash}"`;
  });
  if (after === before) continue;
  velhas.push(page);
  if (!conferir) fs.writeFileSync(file, after);
}

if (conferir && velhas.length) {
  console.error(`Versões desatualizadas em ${velhas.join(', ')}. Rode: node scripts/versoes.js`);
  process.exit(1);
}
console.log(conferir ? 'Versões em dia.' : `Atualizadas: ${velhas.join(', ') || 'nenhuma'}`);
