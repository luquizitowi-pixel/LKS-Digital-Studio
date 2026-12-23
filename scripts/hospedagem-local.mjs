/**
 * Hospedagem local: roda o mesmo hospedagem/worker.mjs em Node, com uma pasta no lugar do R2.
 * Serve para o Termux e para desenvolvimento. Os sites abrem em http://<endereço>.localhost:<porta>
 * Uso: LKS_HOSTING_TOKEN=... node scripts/hospedagem-local.mjs [porta] [pasta]
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import worker from '../hospedagem/worker.mjs';

const hex = (data) => crypto.createHash('sha256').update(data).digest('hex');

/** A parte da API do R2 que o Worker usa, sobre arquivos comuns. */
export function folderBucket(root) {
  const place = (key) => {
    const file = path.resolve(root, key);
    if (!file.startsWith(path.resolve(root) + path.sep)) throw new Error('chave inválida');
    return file;
  };
  const info = (key, data, stat) => ({
    key, size: data.length, etag: hex(data).slice(0, 32), uploaded: stat.mtime,
    get body() { return new Response(data).body; }, json: async () => JSON.parse(data.toString('utf8')),
  });
  const read = async (key) => {
    try { const file = place(key); const [data, stat] = await Promise.all([fs.readFile(file), fs.stat(file)]); return info(key, data, stat); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  };
  let turn = Promise.resolve(); /* uma gravação por vez: a condição de etag vale de verdade */
  return {
    get: read, head: read,
    put(key, value, opts = {}) {
      const job = turn.then(async () => {
        const data = Buffer.from(await new Response(value).arrayBuffer());
        if (opts.sha256 && hex(data) !== opts.sha256) throw new Error('sha256 não confere');
        if (opts.onlyIf) {
          const now = await read(key);
          if (opts.onlyIf.etagMatches ? !now || now.etag !== opts.onlyIf.etagMatches : now) return null;
        }
        const file = place(key), part = `${file}.${crypto.randomUUID()}.tmp`;
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(part, data);
        await fs.rename(part, file);
        return info(key, data, await fs.stat(file));
      });
      turn = job.catch(() => {});
      return job;
    },
    async delete(keys) { for (const key of [].concat(keys)) await fs.rm(place(key), { force: true }); },
    async list({ prefix = '' }) {
      const names = await fs.readdir(root, { recursive: true, withFileTypes: true }).catch(() => []);
      const keys = names.filter((f) => f.isFile() && !f.name.endsWith('.tmp')).map((f) => path.relative(root, path.join(f.parentPath || f.path, f.name)).split(path.sep).join('/')).filter((k) => k.startsWith(prefix));
      return { objects: (await Promise.all(keys.map(read))).filter(Boolean), truncated: false };
    },
  };
}

export function start({ port, folder, env = {} }) {
  const all = { BUCKET: folderBucket(folder), ADMIN_HOST: '127.0.0.1', ...env };
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const request = new Request(`http://${req.headers.host || 'localhost'}${req.url}`, {
      method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
    });
    const response = await worker.fetch(request, all, { waitUntil: (p) => p.catch((e) => console.error(e.message)) });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(response.body ? Buffer.from(await response.arrayBuffer()) : undefined);
  });
  return new Promise((resolve) => { server.listen(port, '127.0.0.1', () => resolve(server)); });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.argv[2]) || 8787, folder = path.resolve(process.argv[3] || '.hospedagem-local');
  if (!process.env.LKS_HOSTING_TOKEN) { console.error('Defina LKS_HOSTING_TOKEN no .env.local.'); process.exit(1); }
  const env = { ADMIN_TOKEN: process.env.LKS_HOSTING_TOKEN, CRON_SECRET: process.env.LKS_CRON_SECRET, LKS_URL: process.env.LKS_PUBLIC_URL, LKS_API: process.env.LKS_PUBLIC_URL };
  await start({ port, folder, env });
  setInterval(() => worker.scheduled({}, env).catch((e) => console.error('fila', e.message)), 60000);
  console.log(`Hospedagem local em http://127.0.0.1:${port}`);
}
