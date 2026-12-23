'use strict';
/**
 * Roda qualquer suíte com a API no motor da Cloudflare (workerd): node -r ./tests/plataforma/nuvem.js tests/api.test.js
 * ou LKS_MOTOR=cloudflare node tests/tudo.js. O pacote é o que o wrangler geraria para publicar (--dry-run: nada sai daqui).
 * As páginas continuam vindo do servidor local; /api/* vai para o Worker.
 */
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '../..');
const KEYS = /^(LKS_|SUPABASE_|MP_|RESEND_|ANTHROPIC_|PEXELS_|FORMSPREE_|ALLOWED_|CHAT_|VERCEL$)/;
const S = require('../../api/_lib/security'), dev = require('../../scripts/dev-server');
process.env.LKS_TESTE_MOTOR = 'cloudflare';
const stats = { outbound: 0 };

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name))]));
function bundle(entry, out) {
  /* flock: cada montagem refaz nuvem/publico, então uma espera a outra */
  /* a cópia sai ainda com a trava: outra suíte pode refazer a pasta enquanto esta lê as fotos */
  execFileSync('flock', [path.join(require('os').tmpdir(), 'lks-montagem.lock'), 'sh', '-c', '"$@" && cp -r publico "$COPIA"', 'sh', path.join(ROOT, 'hospedagem/node_modules/.bin/wrangler'), 'deploy', ...(entry ? [entry] : []), '-c', 'wrangler.toml', '--dry-run', '--outdir', out], { cwd: path.join(ROOT, 'nuvem'), stdio: 'pipe', env: { ...process.env, COPIA: `${out}-publico`, NODE_OPTIONS: '', WRANGLER_SEND_METRICS: 'false' } });
}

/* A "internet" dos testes: o DNS simulado e os servidores deste computador. Pede sem compressão: por este caminho o simulador perde o aviso de que a resposta vem comprimida. */
async function internet(request) {
  stats.outbound++;
  const { Response } = require(path.join(ROOT, 'hospedagem/node_modules/miniflare'));
  const url = new URL(request.url), body = request.body ? Buffer.from(await request.arrayBuffer()) : undefined;
  if (url.hostname === 'cloudflare-dns.com') return doh(url, Response);
  const local = /localhost$|^127\./.test(url.hostname) || process.env.LKS_SITES_RESOLVE;
  if (!local) return new Response('sem internet nos testes', { status: 530 });
  return new Promise((resolve) => {
    const out = http.request({ host: '127.0.0.1', port: url.port || 80, path: url.pathname + url.search, method: request.method, agent: false, headers: { ...Object.fromEntries(request.headers), host: url.host, 'accept-encoding': 'identity', ...(body ? { 'content-length': body.length } : {}) } }, (up) => {
      const parts = [];
      up.on('data', (c) => parts.push(c)).on('error', () => resolve(new Response('queda', { status: 520 }))).on('end', () => {
        const headers = { ...up.headers }; delete headers['transfer-encoding']; delete headers.connection;
        resolve(new Response([204, 304].includes(up.statusCode) ? null : Buffer.concat(parts), { status: up.statusCode, headers }));
      });
    });
    out.on('error', (e) => resolve(new Response('sem resposta', { status: e.code === 'ECONNREFUSED' ? 521 : 520 }))); /* é o que a Cloudflare devolve quando o destino não responde */
    out.end(body);
  });
}
async function doh(url, Response) {
  const name = url.searchParams.get('name'), type = url.searchParams.get('type'), number = { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28 }[type];
  const r = new (require('dns').promises.Resolver)({ timeout: 1500, tries: 1 });
  if (process.env.LKS_DNS_SERVER) r.setServers([process.env.LKS_DNS_SERVER]);
  const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/dns-json' } });
  try { return json({ Status: 0, Answer: (await r.resolve(name, type)).map((v) => ({ name, type: number, TTL: 5, data: type === 'TXT' ? `"${v.join('')}"` : type === 'MX' ? `${v.priority} ${v.exchange}` : v })) }); } catch (e) { return json({ Status: e.code === 'ENOTFOUND' ? 3 : e.code === 'ENODATA' ? 0 : 2 }); }
}

let engine, folder;
async function boot() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'lks-nuvem-'));
  process.on('exit', () => { for (const d of [out, `${out}-publico`]) fs.rmSync(d, { recursive: true, force: true }); });
  folder = `${out}-publico`;
  bundle(path.join(__dirname, 'nuvem-entrada.mjs'), out);
  const main = 'nuvem-entrada.js', { Miniflare, convertV4MiniflareOptions } = require(path.join(ROOT, 'hospedagem/node_modules/miniflare'));
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: [{ type: 'ESModule', path: main, contents: fs.readFileSync(path.join(out, main), 'utf8') }, ...walk(out).filter((f) => /\.(css|woff2?|otf)$/.test(f)).map((f) => ({ type: 'Data', path: f, contents: fs.readFileSync(path.join(out, f)) }))],
    /* A pasta pública de verdade, a mesma que o preparo escreve. */
    serviceBindings: { PUBLICO: publicFolder },
    compatibilityDate: '2026-08-01', compatibilityFlags: ['nodejs_compat', 'global_fetch_strictly_public'], host: '127.0.0.1', port: 0, outboundService: internet, unsafeTriggerHandlers: true,
  }));
  return { mf, port: Number((await mf.ready).port) };
}

async function publicFolder(request) {
  const { Response } = require(path.join(ROOT, 'hospedagem/node_modules/miniflare')), base = folder, name = path.join(base, path.normalize(new URL(request.url).pathname));
  return name.startsWith(base + path.sep) && fs.existsSync(name) ? new Response(fs.readFileSync(name)) : new Response('não existe', { status: 404 });
}

let reset = false;
const resetHere = S.resetRateLimits;
S.resetRateLimits = () => { reset = true; resetHere(); };
function forward(req, res, port) {
  const vars = Object.fromEntries(Object.entries(process.env).filter(([k]) => KEYS.test(k))), ip = S.clientIp(req);
  const headers = { ...req.headers, 'x-teste-env': Buffer.from(JSON.stringify({ ...vars, LKS_PROXY: 'cloudflare' })).toString('base64') };
  if (vars.LKS_PROXY !== 'cloudflare') headers['x-teste-memoria'] = '1';
  if (reset) { headers['x-teste-zerar'] = '1'; reset = false; }
  delete headers['cf-connecting-ip'];
  if (ip !== 'desconhecido') headers['cf-connecting-ip'] = ip.replace('::/64', '::1'); /* faz o papel da borda, que escreve este cabeçalho */
  const out = http.request({ host: '127.0.0.1', port, method: req.method, path: req.url, headers, agent: false }, (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res); });
  out.on('error', () => res.destroy());
  res.on('close', () => { if (!res.writableEnded) out.destroy(); });
  req.pipe(out);
}
const pages = dev.start;
dev.start = async (port = 3000) => {
  engine = engine || boot();
  const { mf, port: inside } = await engine, inner = await pages(0), local = inner.address().port;
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/api/')) return forward(req, res, inside);
    const out = http.request({ host: '127.0.0.1', port: local, method: req.method, path: req.url, headers: req.headers, agent: false }, (up) => { res.writeHead(up.statusCode, up.headers); up.pipe(res); });
    out.on('error', () => res.destroy());
    return req.pipe(out);
  });
  server.on('close', () => { inner.closeAllConnections(); inner.close(); engine = null; mf.dispose().catch(() => { /* já parou */ }); });
  return new Promise((resolve) => { server.listen(port, () => resolve(server)); });
};
module.exports = { bundle, stats, ROOT };
