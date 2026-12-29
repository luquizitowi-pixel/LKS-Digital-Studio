'use strict';
/**
 * Monta nuvem/publico: só os arquivos públicos do site, mais os cabeçalhos no formato da Cloudflare.
 * As listas são as mesmas da Vercel (.vercelignore e vercel.json), para as duas hospedagens nunca divergirem.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'nuvem/publico');
const SERVER = new Set(['api', 'vercel.json', 'package.json', 'package-lock.json']);

const lines = fs.readFileSync(path.join(ROOT, '.vercelignore'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
if (!lines.includes('/*')) throw new Error('.vercelignore precisa começar bloqueando tudo (/*)');
const allowed = lines.filter((l) => l.startsWith('!/')).map((l) => l.slice(2)).filter((l) => !SERVER.has(l));
const refused = lines.filter((l) => !/^[!/]/.test(l)).map((l) => new RegExp(`^${l.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`));
const ok = (name) => !refused.some((r) => r.test(name));

/** "/(css|js)/(.*)" vira "/css/*" e "/js/*". Um formato que ele não conhece para tudo, em vez de sumir com uma proteção. */
function patterns(source) {
  const star = source.replace(/\(\.\*\)$/, '*'), group = /\(([a-z|]+)\)/.exec(star);
  const list = group ? group[1].split('|').map((v) => star.replace(group[0], v)) : [star];
  for (const p of list) if (!/^\/[a-z/]*\*?$/.test(p)) throw new Error(`cabeçalho do vercel.json sem tradução: ${source}`);
  return list;
}
function headers() {
  const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')).headers;
  /* regras com condição (has) não têm tradução em _headers: aplicadas sem a condição, guardariam o arquivo errado */
  return `${rules.filter((r) => !r.has).flatMap((r) => patterns(r.source).map((p) => [p, ...r.headers.map((h) => `  ${h.key}: ${h.value}`)].join('\n'))).join('\n\n')}\n`;
}

/**
 * Só quando quem chama é scripts/conectar-dominio.js: escreve na cópia pública o endereço e os dados públicos do login.
 * O repositório não muda, então a prévia e a Vercel continuam como estão.
 */
function connected() {
  const { LKS_LIGAR_DOMINIO: domain, LKS_LIGAR_LOGIN_URL: url, LKS_LIGAR_LOGIN_KEY: anonKey } = process.env;
  if (!domain) return '';
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url || '') || !isPublicKey(anonKey)) throw new Error('dados públicos do login ausentes ou inválidos');
  require('./set-domain').apply(OUT, `https://www.${domain}`);
  fs.writeFileSync(path.join(OUT, 'js/auth-config.js'), `/* Dados públicos do login. */\nwindow.LKS_AUTH_CONFIG = ${JSON.stringify({ url, anonKey })};\n`);
  return `\nhttps://teste.${domain}/*\n  X-Robots-Tag: noindex\n`;
}
/** Uma chave secreta aqui iria parar no navegador de todo mundo: só passa a que se declara pública. */
function isPublicKey(key) {
  if (/^sb_publishable_[\w-]+$/.test(key || '')) return true;
  try { return JSON.parse(Buffer.from(String(key).split('.')[1], 'base64url')).role === 'anon'; } catch (_) { return false; }
}

function prepare() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  for (const name of allowed) {
    const from = path.join(ROOT, name);
    if (fs.existsSync(from)) fs.cpSync(from, path.join(OUT, name), { recursive: true, filter: (f) => ok(path.basename(f)) });
  }
  fs.writeFileSync(path.join(OUT, '_headers'), headers() + connected());
}
if (require.main === module) prepare();
module.exports = { prepare, OUT, patterns, isPublicKey };
