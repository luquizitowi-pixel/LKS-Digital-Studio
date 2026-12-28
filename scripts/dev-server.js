'use strict';
/**
 * Servidor local para desenvolvimento e testes (sem dependências).
 * Serve os arquivos estáticos e executa as funções de /api como na Vercel.
 * Uso: node scripts/dev-server.js [porta]
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.otf': 'font/otf', '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon',
};
const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
const globalHeaders = (vercelCfg.headers.find((h) => h.source === '/(.*)') || { headers: [] }).headers;
const ROUTES = { '/api/chat': '../api/chat.js', '/api/builder': '../api/builder.js', '/api/photos': '../api/photos.js', '/api/conversa': '../api/conversa.js', '/api/auth': '../api/auth.js',
  '/api/projetos': '../api/projetos.js', '/api/conta': '../api/conta.js', '/api/publicacao': '../api/publicacao.js', '/api/pagamentos': '../api/pagamentos.js', '/api/admin': '../api/admin.js', '/api/processar': '../api/processar.js' };

function start(port = 3000) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (ROUTES[url.pathname]) {
      const chunks = [];
      let size = 0;
      req.on('data', (c) => { size += c.length; if (size > 4608 * 1024) req.destroy(); else chunks.push(c); });
      req.on('end', async () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        if (String(req.headers['content-type'] || '').includes('application/json')) {
          try { req.body = raw ? JSON.parse(raw) : undefined; } catch (_) { req.body = raw; }
        }
        res.status = (code) => { res.statusCode = code; return res; };
        res.json = (obj) => { if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
        try { await require(ROUTES[url.pathname])(req, res); }
        catch (e) { console.error(e); res.statusCode = 500; res.end('{"error":{"code":"internal","message":"Erro interno."}}'); }
      });
      return;
    }
    /* Com o Supabase no .env.local, o login funciona no computador local sem editar js/auth-config.js. */
    const local = process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY;
    if (local && url.pathname === '/js/auth-config.js') {
      res.setHeader('Content-Type', MIME['.js']);
      return res.end(`window.LKS_AUTH_CONFIG = ${JSON.stringify({ url: process.env.SUPABASE_URL, anonKey: process.env.SUPABASE_ANON_KEY })};`);
    }
    let p = decodeURIComponent(url.pathname);
    if (p === '/' ) p = '/index.html';
    if (p === '/admin' || p === '/recuperar') p += '.html'; /* como o cleanUrls da Vercel */
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || /(^|[\\/])(api|scripts|tests|node_modules|\.)/.test(path.relative(ROOT, file))) {
      res.statusCode = 404; return res.end('Não encontrado');
    }
    fs.readFile(file, (err, data) => {
      if (err) { res.statusCode = 404; return res.end('Não encontrado'); }
      globalHeaders.forEach((h) => res.setHeader(h.key, local && h.key === 'Content-Security-Policy' ? h.value.replace("connect-src 'self'", `connect-src 'self' ${new URL(process.env.SUPABASE_URL).origin}`) : h.value));
      res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

if (require.main === module) {
  /* Sem o banco no .env.local, a IA funciona neste computador com o controle na memória. Na internet isto não existe. */
  if (!process.env.SUPABASE_URL && !process.env.LKS_AI_CONTROL) process.env.LKS_AI_CONTROL = 'memoria';
  const port = Number(process.argv[2]) || 3000;
  start(port).then(() => {
    console.log(`LKS Digital Studio em http://localhost:${port}`);
    /* Na internet quem acorda a fila é o Worker; neste computador é este relógio. */
    const secret = process.env.LKS_CRON_SECRET;
    const tick = () => fetch(`http://localhost:${port}/api/processar`, { method: 'POST', headers: { Authorization: `Bearer ${secret}` } }).catch(() => { /* tenta no próximo minuto */ });
    if (secret) { tick(); setInterval(tick, 60000); }
  });
}
module.exports = { start };
