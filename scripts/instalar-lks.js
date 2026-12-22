/* Liga no index.html os extras presentes em js/extras e css/extras. Pode rodar várias vezes. */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'index.html');
let html = fs.readFileSync(file, 'utf8');
for (const [dir, end, tag] of [
  ['css/extras', '</head>', (u) => `<link rel="stylesheet" href="${u}">`],
  ['js/extras', '</body>', (u) => `<script src="${u}" defer></script>`],
]) {
  for (const name of fs.readdirSync(path.join(root, dir)).sort()) {
    const url = `${dir}/${name}`;
    if (!/\.(css|js)$/.test(name) || html.includes(`"${url}"`)) continue;
    html = html.replace(end, () => `${tag(url)}\n${end}`);
    console.log('instalado:', url);
  }
}
fs.writeFileSync(file, html);
console.log('Pronto.');
