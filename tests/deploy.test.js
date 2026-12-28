'use strict';
/** Confere o que o .vercelignore deixa ir para o deploy: node tests/deploy.test.js */
const assert = require('assert');
const { execFileSync } = require('child_process');
if (!require('fs').existsSync(require('path').join(__dirname, '..', '.git'))) {
  console.log('  NÃO EXECUTADO: este teste compara com o Git e só roda no repositório, não no ZIP.');
  process.exit(0);
}
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const git = (...args) => execFileSync('git', ['ls-files', '-z', ...args], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const ignored = new Set(git('-ci', '--exclude-from=.vercelignore'));
const deployed = git().filter((f) => !ignored.has(f));

const allowed = /^(index\.html|404\.html|admin\.html|recuperar\.html|robots\.txt|sitemap\.xml|site\.webmanifest|favicon\.ico|vercel\.json|package(-lock)?\.json|(api|assets|css|js)\/.+)$/;
assert.deepEqual(deployed.filter((f) => !allowed.test(f)), [], 'arquivo interno iria para o deploy');
assert.deepEqual(deployed.filter((f) => /\.(sql|md|sh|map)$|\.bak|(^|\/)\.env/.test(f)), [], 'extensão proibida no deploy');
console.log(`  ok   só arquivos públicos vão para o deploy (${deployed.length} de ${git().length})`);

const has = new Set(deployed);
const refs = [];
for (const page of ['index.html', '404.html', 'admin.html', 'recuperar.html']) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="\/?((?:assets|css|js)\/[^"?#]+|site\.webmanifest|favicon\.ico)(?:\?[^"]*)?"/g)) refs.push(m[1]);
}
for (const css of deployed.filter((f) => f.endsWith('.css'))) {
  for (const m of fs.readFileSync(path.join(root, css), 'utf8').matchAll(/url\(["']?(?!data:|#|https?:)([^"')?#]+)/g)) {
    refs.push(path.posix.join(m[1].startsWith('/') ? '' : path.posix.dirname(css), m[1]).replace(/^(\.\.\/|\/)+/, '')); // o navegador não sobe além da raiz
  }
}
assert(refs.length > 20);
assert.deepEqual(refs.filter((f) => !has.has(f)), [], 'arquivo usado pelo site ficaria fora do deploy');
console.log(`  ok   os ${refs.length} arquivos referenciados pelas páginas continuam no deploy`);

const functions = Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8')).functions);
for (const f of [...functions, 'api/auth.js', 'api/_lib/security.js', 'api/_lib/assistants.js']) assert(has.has(f), f);
console.log('  ok   as funções de /api continuam no deploy');

/* A página de resgate abre no endereço sem www, onde estão os projetos antigos; todo o resto desvia. */
const SKIP = '/((?!recuperar$|js/recuperar\\.js$|css/styles\\.css$|assets/).*)', moved = (p) => new RegExp(`^${SKIP}$`).test(p);
for (const p of ['/', '/admin', '/recuperar/x', '/recuperar2', '/js/app.js', '/css/site.css', '/api/publicacao']) assert(moved(p), p);
for (const p of ['/recuperar', '/js/recuperar.js', '/css/styles.css', '/assets/favicon-48.png']) assert(!moved(p), p);
/* "/(.*)" e não "/:path*": na Vercel, o segundo deixa a página inicial de fora.
   Um endereço oficial só: canonical, mapa do site, robots e desvio permanente apontam para o mesmo lugar */
const OFFICIAL = `https://www.${JSON.parse(fs.readFileSync(path.join(root, 'nuvem/ligar.json'), 'utf8')).dominio}`, read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
assert.deepEqual([...read('index.html').matchAll(/<link rel="canonical" href="([^"]+)"/g)].map((m) => m[1]), [`${OFFICIAL}/`]);
assert.match(read('index.html'), new RegExp(`property="og:url" content="${OFFICIAL}/"`));
assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>([^<]+)</g)].map((m) => m[1]), [`${OFFICIAL}/`]);
assert.match(read('robots.txt'), new RegExp(`^Sitemap: ${OFFICIAL}/sitemap\\.xml$`, 'm'));
assert.deepEqual(JSON.parse(read('vercel.json')).redirects, [{ source: SKIP, has: [{ type: 'host', value: OFFICIAL.replace('https://www.', '') }], destination: `${OFFICIAL}/$1`, permanent: true }]);
console.log('  ok   um endereço oficial só: canonical, mapa do site, robots e desvio');
