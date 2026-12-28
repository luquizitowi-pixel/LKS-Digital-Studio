'use strict';
/**
 * Define o domínio público do site (SEO e compartilhamento).
 * Uso: node scripts/set-domain.js https://www.seudominio.com.br
 * Atualiza: canonical, og:url, URLs absolutas de og:image/twitter:image e do JSON-LD,
 * e cria sitemap.xml + linha "Sitemap" no robots.txt. Pode ser executado de novo (idempotente).
 */
const fs = require('fs');
const path = require('path');
const HTTPS = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i;

/** Escreve o endereço nos arquivos da pasta: o repositório (pela linha de comando) ou a cópia que vai para a Cloudflare. */
function apply(root, address) {
const site = address.replace(/\/$/, '');
if (!HTTPS.test(site)) throw new Error('endereço inválido');
const file = path.join(root, 'index.html');
let html = fs.readFileSync(file, 'utf8');
const abs = (p) => `${site}/${p}`;

html = html
  .replace(/<link rel="canonical"[^>]*>\n?\s*/g, '')
  .replace(/<meta property="og:url"[^>]*>\n?\s*/g, '')
  .replace(/(<meta name="robots"[^>]*>)/, `$1\n  <link rel="canonical" href="${site}/">`)
  .replace(/(<meta property="og:type"[^>]*>)/, `$1\n  <meta property="og:url" content="${site}/">`)
  .replace(/(<meta property="og:image" content=")[^"]*(")/, `$1${abs('assets/og-lks.jpg')}$2`)
  .replace(/(<meta name="twitter:image" content=")[^"]*(")/, `$1${abs('assets/og-lks.jpg')}$2`)
  .replace(/("image": ")[^"]*(")/, `$1${abs('assets/og-lks.jpg')}$2`)
  .replace(/("url": ")[^"]*(")/, `$1${site}/$2`)
  .replace(/("logo": ")[^"]*(")/, `$1${abs('assets/perfil-lks.png')}$2`);
fs.writeFileSync(file, html);

const areas = ['']; // as áreas usam #hash, que buscadores ignoram: basta a raiz
const urls = areas.map((a) => `  <url><loc>${site}/${a}</loc></url>`).join('\n');
fs.writeFileSync(path.join(root, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
let robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8').replace(/^Sitemap:.*\n?/gm, '');
fs.writeFileSync(path.join(root, 'robots.txt'), `${robots.trimEnd()}\nSitemap: ${site}/sitemap.xml\n`);
return site;
}

if (require.main === module) {
  try { console.log(`Domínio configurado: ${apply(path.resolve(__dirname, '..'), process.argv[2] || '')}`); } catch (_) {
    console.error('Informe o domínio com https, por exemplo: node scripts/set-domain.js https://www.seudominio.com.br');
    process.exit(1);
  }
}
module.exports = { apply };
