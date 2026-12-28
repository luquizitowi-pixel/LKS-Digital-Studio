/**
 * Hospedagem dos sites dos clientes da LKS: um Worker da Cloudflare e um banco D1 (os dois no plano grátis, sem cartão).
 * O banco é usado como uma pasta de arquivos, pela mesma API do R2: quem preferir liga um bucket em BUCKET e nada mais muda.
 *
 * Chaves
 *   hosts/<endereço>.json              para onde cada endereço aponta: { state, site, release, rev }
 *   sites/<site>/releases/<id>.json    lista conferida dos arquivos de uma publicação
 *   sites/<site>/files/<sha256>.<ext>  arquivos, com o nome tirado do próprio conteúdo
 *   assets/<site>/<sha256>.<ext>       fotos enviadas pelo cliente, ainda não publicadas
 *   usage/<dia>/<site>/<parte>.json    acessos e bytes medidos
 *
 * Publicar é gravar arquivos novos e só depois trocar o ponteiro: uma falha no meio não toca no site que está no ar.
 * Nada enviado por cliente é executado aqui: o Worker só lê e devolve arquivos. As lojas passam por /loja/, que só repassa o pedido ao servidor da LKS.
 */
const TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', js: 'text/javascript; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp',
  woff: 'font/woff', woff2: 'font/woff2', otf: 'font/otf',
};
const SAFE = {
  'X-LKS': 'sites', /* é assim que o servidor da LKS confere se um endereço chega até aqui */
  'Content-Security-Policy': "default-src 'none'; img-src 'self' https://images.pexels.com; style-src 'self'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Strict-Transport-Security': 'max-age=31536000',
};
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FILE = /^[0-9a-f]{64}\.(?:html|css|js|svg|png|jpg|webp|woff2?|otf)$/;
const HOST = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/;
const MAX_FILE = 8 * 1024 * 1024;
const POINTER_MS = 5000;
const FULL = 450 * 1024 * 1024; /* o banco grátis para em 500 MB; aqui para antes, com aviso, e o que está no ar continua no ar */

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': TYPES.js.replace('text/javascript', 'application/json'), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const fail = (status, code) => json({ error: code }, status);

async function sameSecret(a, b) {
  if (!a || !b) return false;
  const hash = async (v) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
  const [x, y] = await Promise.all([hash(a), hash(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
/* ---------- Arquivos no banco D1 ---------- */
/* O binário viaja como texto hexadecimal: do jeito comum o D1 troca listas de números, e uma foto gastaria mais processador do que o plano grátis dá. */
const PART = 900000;
const TABLES = ['CREATE TABLE IF NOT EXISTS arquivos (chave TEXT NOT NULL, parte INTEGER NOT NULL, tamanho INTEGER NOT NULL, etag TEXT NOT NULL, gravado INTEGER NOT NULL, dados BLOB NOT NULL, PRIMARY KEY (chave, parte))',
  'CREATE TABLE IF NOT EXISTS uso (dia TEXT NOT NULL, site TEXT NOT NULL, acessos INTEGER NOT NULL, bytes INTEGER NOT NULL, PRIMARY KEY (dia, site)) WITHOUT ROWID'];
export function d1Bucket(db) {
  let used = 0;
  /* Na primeira vez as tabelas ainda não existem: cria e repete. */
  const run = async (work) => {
    try { return await work(); } catch (e) {
      if (!/no such table/i.test(String(e && e.message))) throw e;
      await db.batch(TABLES.map((t) => db.prepare(t)));
      return work();
    }
  };
  const ask = (sql, ...args) => run(async () => { const r = await db.prepare(sql).bind(...args).all(); if (r.meta && r.meta.size_after) used = r.meta.size_after; return r; });
  const info = (key, row) => ({ key, size: row.tamanho, etag: row.etag, uploaded: new Date(row.gravado) });
  const range = (prefix) => [prefix, `${prefix}\uffff`];
  const api = {
    full: async () => { if (!used) await ask('SELECT 1'); return used; },
    async head(key) { const { results: [row] } = await ask('SELECT tamanho, etag, gravado FROM arquivos WHERE chave = ? AND parte = 0', key); return row ? info(key, row) : null; },
    async get(key) {
      const { results: [first] } = await ask('SELECT tamanho, etag, gravado, hex(dados) AS h FROM arquivos WHERE chave = ? AND parte = 0', key);
      if (!first) return null;
      let data = Uint8Array.fromHex(first.h);
      if (first.tamanho > data.length) {
        const all = new Uint8Array(first.tamanho);
        all.set(data);
        for (let n = 1, at = data.length; at < all.length; n++) {
          const { results: [row] } = await ask('SELECT hex(dados) AS h FROM arquivos WHERE chave = ? AND parte = ? AND etag = ?', key, n, first.etag);
          if (!row) throw new Error('arquivo incompleto');
          const piece = Uint8Array.fromHex(row.h);
          all.set(piece, at); at += piece.length;
        }
        data = all;
      }
      return { ...info(key, first), body: data, json: async () => JSON.parse(new TextDecoder().decode(data)) };
    },
    async put(key, value, { sha256, onlyIf } = {}) {
      const data = new Uint8Array(typeof value === 'string' ? new TextEncoder().encode(value) : await new Response(value).arrayBuffer());
      const etag = new Uint8Array(await crypto.subtle.digest('SHA-256', data)).toHex(), now = Date.now(), saved = { tamanho: data.length, etag, gravado: now };
      if (sha256 && sha256 !== etag) throw new Error('sha256 não confere');
      if (onlyIf) {
        const hex = data.toHex();
        const { meta } = onlyIf.etagMatches
          ? await ask('UPDATE arquivos SET tamanho = ?, etag = ?, gravado = ?, dados = unhex(?) WHERE chave = ? AND parte = 0 AND etag = ?', data.length, etag, now, hex, key, onlyIf.etagMatches)
          : await ask('INSERT INTO arquivos VALUES (?, 0, ?, ?, ?, unhex(?)) ON CONFLICT DO NOTHING', key, data.length, etag, now, hex);
        return meta.changes ? info(key, saved) : null;
      }
      /* O nome vem do conteúdo: se já existe, é igual. Só renova a data, e a limpeza não o apaga no meio de uma publicação. */
      if (sha256 && (await ask('UPDATE arquivos SET gravado = ? WHERE chave = ? AND parte = 0', now, key)).meta.changes) return info(key, saved);
      await run(() => {
        const list = [db.prepare('DELETE FROM arquivos WHERE chave = ?').bind(key)];
        for (let n = 0; n === 0 || n * PART < data.length; n++) list.push(db.prepare('INSERT INTO arquivos VALUES (?, ?, ?, ?, ?, unhex(?))').bind(key, n, data.length, etag, now, data.subarray(n * PART, (n + 1) * PART).toHex()));
        return db.batch(list);
      }).then((done) => { used = done.at(-1).meta.size_after || used; });
      return info(key, saved);
    },
    /* Os três abaixo fazem de uma vez o que seria uma consulta por arquivo: o plano grátis aceita 50 consultas por pedido. */
    async headMany(keys) {
      const found = new Map();
      for (let i = 0; i < keys.length; i += 90) { const some = keys.slice(i, i + 90); for (const row of (await ask(`SELECT chave, tamanho, etag, gravado FROM arquivos WHERE parte = 0 AND chave IN (${some.map(() => '?').join(',')})`, ...some)).results) found.set(row.chave, info(row.chave, row)); }
      return keys.map((k) => found.get(k) || null);
    },
    async putMany(list) { /* [[chave, dados, sha256]] */
      const now = Date.now();
      for (const [, data, sha256] of list) if (new Uint8Array(await crypto.subtle.digest('SHA-256', data)).toHex() !== sha256) throw new Error('sha256 não confere');
      const here = new Set((await ask(`UPDATE arquivos SET gravado = ? WHERE parte = 0 AND chave IN (${list.map(() => '?').join(',')}) RETURNING chave`, now, ...list.map((l) => l[0]))).results.map((r) => r.chave));
      const sql = [];
      for (const [key, data, etag] of list.filter((l) => !here.has(l[0]))) for (let n = 0; n === 0 || n * PART < data.length; n++) sql.push(db.prepare('INSERT INTO arquivos VALUES (?, ?, ?, ?, ?, unhex(?)) ON CONFLICT DO NOTHING').bind(key, n, data.length, etag, now, data.subarray(n * PART, (n + 1) * PART).toHex()));
      if (sql.length) used = (await db.batch(sql)).at(-1).meta.size_after || used;
    },
    async copyMany(from, to, names) {
      const now = Date.now();
      for (let i = 0; i < names.length; i += 90) {
        const some = names.slice(i, i + 90), marks = some.map(() => '?').join(',');
        await ask(`UPDATE arquivos SET gravado = ? WHERE parte = 0 AND chave IN (${marks})`, now, ...some.map((n) => to + n));
        await ask(`INSERT INTO arquivos SELECT ? || substr(chave, ?), parte, tamanho, etag, ?, dados FROM arquivos WHERE chave IN (${marks}) ON CONFLICT DO NOTHING`, to, from.length + 1, now, ...some.map((n) => from + n));
      }
      return api.headMany(names.map((n) => to + n));
    },
    async delete(keys) {
      const list = [].concat(keys);
      for (let i = 0; i < list.length; i += 90) { const some = list.slice(i, i + 90); await ask(`DELETE FROM arquivos WHERE chave IN (${some.map(() => '?').join(',')})`, ...some); }
    },
    async list({ prefix = '' } = {}) {
      const { results } = await ask('SELECT chave, tamanho, etag, gravado FROM arquivos WHERE chave >= ? AND chave < ? AND parte = 0', ...range(prefix));
      return { objects: results.map((row) => info(row.chave, row)), truncated: false };
    },
    addUsage: (day, site, total) => ask('INSERT INTO uso VALUES (?, ?, ?, ?) ON CONFLICT (dia, site) DO UPDATE SET acessos = acessos + excluded.acessos, bytes = bytes + excluded.bytes', day, site, total.requests, total.bytes),
    async usage(day) {
      await ask("DELETE FROM uso WHERE dia < date(?, '-10 days')", day);
      const { results } = await ask('SELECT site, acessos, bytes FROM uso WHERE dia = ?', day);
      return Object.fromEntries(results.map((r) => [r.site, { requests: r.acessos, bytes: r.bytes }]));
    },
  };
  return api;
}
let bank = null;
function storage(env) {
  if (env.BUCKET) return env.BUCKET;
  if (!bank || bank.db !== env.BANCO) bank = { db: env.BANCO, api: d1Bucket(env.BANCO) };
  return bank.api;
}
/** Sem espaço para mais um arquivo? Só o D1 tem este teto. */
const crowded = async (env, bucket, more) => Boolean(bucket.full) && await bucket.full() + more > (Number(env.MAX_TOTAL) || FULL);

async function readJson(bucket, key) {
  const object = await bucket.get(key);
  return object ? object.json() : null;
}
async function listAll(bucket, prefix) {
  const out = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix, cursor });
    out.push(...page.objects);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return out;
}
async function removeAll(bucket, keys) {
  for (let i = 0; i < keys.length; i += 500) await bucket.delete(keys.slice(i, i + 500));
  return keys.length;
}

/* ---------- Endereços públicos ---------- */
const pointers = new Map();
async function pointer(env, host) {
  const known = pointers.get(host);
  if (known && Date.now() - known.at < POINTER_MS) return known.value;
  const value = HOST.test(host) ? await readJson(storage(env), `hosts/${host}.json`) : null;
  if (pointers.size > 2000) pointers.clear();
  pointers.set(host, { at: Date.now(), value });
  return value;
}
function notice(status, title, text) {
  const body = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`;
  return new Response(body, { status, headers: { ...SAFE, 'Content-Type': TYPES.html, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
}
/* A lista de uma publicação no ar nunca muda: guardar na memória poupa uma leitura por visita. */
const manifests = new Map();
async function manifestOf(env, site, release, keep) {
  const key = `sites/${site}/releases/${release}.json`;
  if (keep && manifests.has(key)) return manifests.get(key);
  const value = await readJson(storage(env), key);
  if (keep && value) { if (manifests.size > 500) manifests.clear(); manifests.set(key, value); }
  return value;
}
/** Entrega um arquivo de uma publicação. Só sai o que está na lista conferida dela. */
async function serve(env, request, site, release, path, live = false) {
  const index = path === '/' || path === '/index.html';
  let name = null;
  if (index) {
    const manifest = await manifestOf(env, site, release, live);
    name = manifest && manifest.index;
  } else {
    const match = /^\/a\/([^/]+)$/.exec(path);
    name = match && FILE.test(match[1]) && !match[1].endsWith('.html') ? match[1] : null;
  }
  if (!name) return notice(404, 'Página não encontrada', 'Confira o endereço e tente de novo.');
  const etag = `"${name.slice(0, 32)}"`;
  const headers = {
    ...SAFE, ETag: etag, 'Content-Type': TYPES[name.split('.').pop()],
    /* o nome muda quando o conteúdo muda: os arquivos podem ficar guardados, a página nunca */
    'Cache-Control': index ? 'no-cache' : 'public, max-age=31536000, immutable',
  };
  if (index) headers['X-LKS-Release'] = release;
  if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers });
  const object = await storage(env).get(`sites/${site}/files/${name}`);
  if (!object) return notice(404, 'Página não encontrada', 'Confira o endereço e tente de novo.');
  headers['Content-Length'] = String(object.size);
  return new Response(request.method === 'HEAD' ? null : object.body, { headers });
}

/* ---------- Medição de uso ---------- */
/* Soma na memória e grava em blocos: no máximo uma gravação a cada 20 s por site. */
const usage = new Map();
function measure(env, ctx, site, bytes) {
  const entry = usage.get(site);
  if (entry) { entry.requests += 1; entry.bytes += bytes; return; }
  usage.set(site, { requests: 1, bytes });
  ctx.waitUntil((async () => {
    await new Promise((resolve) => { setTimeout(resolve, Number(env.USAGE_FLUSH_MS) || 20000); });
    const total = usage.get(site);
    usage.delete(site);
    const bucket = storage(env), day = new Date().toISOString().slice(0, 10);
    await (bucket.addUsage ? bucket.addUsage(day, site, total) : bucket.put(`usage/${day}/${site}/${crypto.randomUUID()}.json`, JSON.stringify(total)));
  })());
}

/* ---------- Lojas ---------- */
/* O carrinho fala com /loja/ no próprio endereço do site. Aqui o pedido ganha a chave e o número do site, que o visitante não escolhe, e vai ao servidor da LKS. */
const SHOP = { 'GET /loja/vitrine': 'loja_vitrine', 'GET /loja/pedido': 'loja_pedido', 'POST /loja/pedido': 'loja_comprar' };
const windows = new Map(); /* vitrine: 20 s na memória, para uma loja movimentada não virar uma consulta por visita */
async function shop(request, env, url, site) {
  const action = SHOP[`${request.method} ${url.pathname}`];
  if (!action) return fail(404, 'unknown');
  if (!env.LKS_API) return fail(503, 'unavailable');
  const known = action === 'loja_vitrine' && windows.get(site);
  if (known && Date.now() - known.at < 20000) return new Response(known.text, { headers: { ...SAFE, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
  const post = request.method === 'POST', body = post ? await request.text() : undefined;
  if (post && (body.length > 20000 || !/^application\/json/i.test(request.headers.get('Content-Type') || ''))) return fail(400, 'invalid');
  const to = new URL(`${env.LKS_API.replace(/\/$/, '')}/api/publicacao`);
  if (!post) { to.searchParams.set('acao', action); for (const k of ['codigo', 'chave']) if (url.searchParams.has(k)) to.searchParams.set(k, url.searchParams.get(k).slice(0, 80)); }
  let answer;
  try {
    answer = await fetch(to, { method: request.method, redirect: 'manual', signal: AbortSignal.timeout(15000), body: post ? JSON.stringify({ pedido: JSON.parse(body), acao: action }) : undefined,
      headers: { ...(post ? { 'Content-Type': 'application/json' } : {}), 'X-LKS-Loja': env.ADMIN_TOKEN, 'X-LKS-Site': site, 'X-LKS-Visitante': request.headers.get('CF-Connecting-IP') || '' } });
  } catch (e) { return e instanceof SyntaxError ? fail(400, 'invalid') : fail(503, 'unavailable'); }
  const text = await answer.text();
  if (post) windows.delete(site); /* depois de uma compra, ou de uma recusa por estoque, a vitrine vem nova */
  if (action === 'loja_vitrine' && answer.status === 200) { if (windows.size > 500) windows.clear(); windows.set(site, { at: Date.now(), text }); }
  return new Response(text, { status: answer.status, headers: { ...SAFE, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function visit(request, env, ctx, url) {
  if (env.HTTPS === '1' && url.protocol === 'http:') return new Response(null, { status: 301, headers: { Location: `https://${url.host}${url.pathname}${url.search}` } });
  if (url.pathname.startsWith('/loja/')) {
    const to = await pointer(env, url.hostname);
    return to && to.state === 'live' ? shop(request, env, url, to.site) : fail(404, 'unknown');
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Método não permitido', { status: 405, headers: { ...SAFE, Allow: 'GET, HEAD' } });
  const target = await pointer(env, url.hostname);
  /* Domínio próprio sem o www: o site mora no www. */
  if (!target && !url.hostname.startsWith('www.') && ((await pointer(env, `www.${url.hostname}`)) || {}).state === 'live') return new Response(null, { status: 301, headers: { ...SAFE, Location: `${url.protocol}//www.${url.host}${url.pathname}${url.search}`, 'Cache-Control': 'no-cache' } });
  if (!target || target.state === 'off') return notice(404, 'Site não encontrado', 'Não há nenhum site publicado neste endereço.');
  if (target.state === 'suspended') return notice(503, 'Site temporariamente indisponível', 'Se este site é seu, entre na sua conta da LKS Digital Studio para ver o motivo.');
  if (url.pathname === '/robots.txt') return new Response(`User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n`, { headers: { ...SAFE, 'Content-Type': 'text/plain; charset=utf-8' } });
  /* as páginas do site ficam todas no mesmo endereço: o mapa tem uma linha só */
  if (url.pathname === '/sitemap.xml') return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${url.origin}/</loc></url></urlset>\n`, { headers: { ...SAFE, 'Content-Type': 'application/xml; charset=utf-8' } });
  const response = await serve(env, request, target.site, target.release, url.pathname, true);
  measure(env, ctx, target.site, request.method === 'HEAD' || response.status !== 200 ? 0 : Number(response.headers.get('Content-Length')) || 0);
  return response;
}

/* ---------- Administração, só para o servidor da LKS ---------- */
async function admin(request, env, url) {
  const sent = (request.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const reader = request.method === 'GET' && /^\/_lks\/arquivos?$/.test(url.pathname) && await sameSecret(sent, env.BACKUP_TOKEN); /* a chave da cópia de segurança só lê, e só isto */
  if (!reader && !(await sameSecret(sent, env.ADMIN_TOKEN))) return fail(401, 'unauthorized');
  const bucket = storage(env), method = request.method;
  const [area, a, b, c] = url.pathname.slice('/_lks/'.length).split('/').map(decodeURIComponent);

  if (area === 'health') return json({ ok: true, ...(bucket.full ? { used: await bucket.full(), max: Number(env.MAX_TOTAL) || FULL } : {}) });

  /* Cópia de segurança e restauração: lista e arquivos como estão guardados. */
  if (area === 'arquivos' && method === 'GET') return json((await listAll(bucket, url.searchParams.get('prefixo') || '')).map((o) => ({ key: o.key, size: o.size })));
  if (area === 'arquivo') {
    const key = url.searchParams.get('chave') || '', name = key.split('/').pop();
    if (!/^(assets|sites|hosts)\/[\w./-]+$/.test(key) || key.includes('..')) return fail(400, 'invalid');
    if (method === 'PUT') { const data = await request.arrayBuffer(); try { await bucket.put(key, data, FILE.test(name) ? { sha256: name.slice(0, 64) } : {}); } catch (e) { return fail(422, 'checksum'); } return json({ ok: true }); }
    if (method !== 'GET') return fail(405, 'method');
    const object = await bucket.get(key);
    return object ? new Response(object.body, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' } }) : fail(404, 'missing');
  }

  if (area === 'host' && HOST.test(a || '')) {
    const key = `hosts/${a}.json`;
    if (method === 'GET') return json(await readJson(bucket, key));
    if (method !== 'PUT') return fail(405, 'method');
    const next = await request.json().catch(() => null);
    if (!next || !['live', 'suspended', 'off'].includes(next.state) || !Number.isSafeInteger(next.rev) || !ID.test(next.site || '')) return fail(400, 'invalid');
    if (next.state === 'live' && !(ID.test(next.release || '') && await bucket.head(`sites/${next.site}/releases/${next.release}.json`))) return fail(409, 'release_missing');
    const value = { state: next.state, site: next.site, release: next.release || null, rev: next.rev };
    /* rev só cresce: uma ordem atrasada nunca desfaz uma mais nova. */
    for (let i = 0; i < 4; i++) {
      const old = await bucket.get(key);
      const before = old ? await old.json() : null;
      /* Endereço de outro site só muda de dono depois de desligado. */
      if (before && before.site !== next.site && before.state !== 'off') return fail(409, 'host_taken');
      if (before && before.site === next.site && before.rev > next.rev) return json({ ok: true, stale: true, current: before });
      const saved = await bucket.put(key, JSON.stringify(value), { onlyIf: old ? { etagMatches: old.etag } : { etagDoesNotMatch: '*' } });
      if (saved) { pointers.delete(a); return json({ ok: true, current: value }); }
    }
    return fail(409, 'busy');
  }

  if (area === 'asset' && ID.test(a || '') && FILE.test(b || '')) {
    const key = `assets/${a}/${b}`;
    if (method === 'PUT') return store(env, request, bucket, key, b);
    if (method === 'DELETE') { await bucket.delete(key); return json({ ok: true }); }
    const object = await bucket.get(key);
    return object ? new Response(object.body, { headers: { 'Content-Type': TYPES[b.split('.').pop()], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } }) : fail(404, 'missing');
  }

  if (area === 'site' && ID.test(a || '')) {
    if (b === 'file' && FILE.test(c || '') && method === 'PUT') return store(env, request, bucket, `sites/${a}/files/${c}`, c);
    if (b === 'use-asset' && FILE.test(c || '') && method === 'POST') {
      if (await crowded(env, bucket, 0)) return fail(409, 'storage_full');
      const [saved] = await copyAll(bucket, `assets/${a}/`, `sites/${a}/files/`, [c]);
      return saved ? json({ ok: true, bytes: saved.size }) : fail(404, 'asset_missing');
    }
    /* Projeto duplicado: as fotos do outro passam a ser também deste. */
    if (b === 'copy-assets' && method === 'POST') {
      const body = await request.json().catch(() => null), names = body && Array.isArray(body.names) ? body.names : [];
      if (!ID.test((body && body.from) || '') || !names.length || names.length > 200 || !names.every((n) => FILE.test(n))) return fail(400, 'invalid');
      if (await crowded(env, bucket, 0)) return fail(409, 'storage_full');
      return (await copyAll(bucket, `assets/${body.from}/`, `assets/${a}/`, names)).every(Boolean) ? json({ ok: true }) : fail(404, 'asset_missing');
    }
    if (b === 'release' && ID.test(c || '')) {
      if (method === 'PUT') {
        const body = /^application\/x-lks-lote/.test(request.headers.get('Content-Type') || '') ? await unpack(env, request, bucket, a) : await request.json().catch(() => null);
        if (body && body.error) return json(body, body.status);
        const files = body && Array.isArray(body.files) ? body.files : [];
        if (!files.length || files.length > 200 || !files.every((f) => FILE.test(f)) || !files.includes(body.index) || !body.index.endsWith('.html')) return fail(400, 'invalid');
        const paths = files.map((f) => `sites/${a}/files/${f}`), found = bucket.headMany ? await bucket.headMany(paths) : await Promise.all(paths.map((p) => bucket.head(p)));
        const missing = files.filter((_, i) => !found[i]);
        if (missing.length) return json({ error: 'files_missing', missing }, 409);
        const manifest = { index: body.index, files, bytes: found.reduce((n, f) => n + f.size, 0), at: new Date().toISOString() };
        await bucket.put(`sites/${a}/releases/${c}.json`, JSON.stringify(manifest));
        return json({ ok: true, release: c, files: files.length, bytes: manifest.bytes });
      }
      /* Vê a publicação pelo mesmo caminho dos visitantes, antes de trocar o endereço. */
      if (method === 'GET') return serve(env, request, a, c, url.searchParams.get('path') || '/');
    }
    if (b === 'clean' && method === 'POST') {
      const body = await request.json().catch(() => null);
      const keep = new Set(body && Array.isArray(body.keep) ? body.keep : []);
      const releases = await listAll(bucket, `sites/${a}/releases/`), used = new Set(body && Array.isArray(body.files) ? body.files : []), drop = []; /* files: fotos dos produtos da loja, que não fazem parte de uma publicação */
      for (const r of releases) {
        const id = r.key.split('/').pop().slice(0, -5);
        if (keep.has(id)) (await readJson(bucket, r.key)).files.forEach((f) => used.add(f));
        else drop.push(r.key);
      }
      const files = await listAll(bucket, `sites/${a}/files/`);
      /* Arquivo recente sem lista pode ser de uma publicação em andamento. */
      const old = Date.now() - (Number.isFinite(body && body.graceMs) ? body.graceMs : 3600e3);
      drop.push(...files.filter((f) => !used.has(f.key.split('/').pop()) && f.uploaded.getTime() <= old).map((f) => f.key));
      return json({ ok: true, removed: await removeAll(bucket, drop) });
    }
    if (b === 'storage' && method === 'GET') {
      const all = [...await listAll(bucket, `sites/${a}/`), ...await listAll(bucket, `assets/${a}/`)];
      return json({ bytes: all.reduce((n, o) => n + o.size, 0), objects: all.length });
    }
    if (!b && method === 'DELETE') {
      const all = [...await listAll(bucket, `sites/${a}/`), ...await listAll(bucket, `assets/${a}/`)];
      return json({ ok: true, removed: await removeAll(bucket, all.map((o) => o.key)) });
    }
  }

  /* Soma as medições de um dia. O dia pode ser lido de novo: os blocos viram um só por site. */
  if (area === 'usage' && /^\d{4}-\d\d-\d\d$/.test(a || '') && method === 'GET') {
    if (bucket.usage) return json({ day: a, sites: await bucket.usage(a) });
    const sites = {}, groups = {};
    for (const o of await listAll(bucket, `usage/${a}/`)) (groups[o.key.split('/')[2]] ||= []).push(o.key);
    for (const [site, keys] of Object.entries(groups)) {
      const parts = await Promise.all(keys.map((k) => readJson(bucket, k)));
      sites[site] = parts.filter(Boolean).reduce((t, p) => ({ requests: t.requests + p.requests, bytes: t.bytes + p.bytes }), { requests: 0, bytes: 0 });
      if (keys.length > 50 && a < new Date().toISOString().slice(0, 10)) {
        await bucket.put(`usage/${a}/${site}/total.json`, JSON.stringify(sites[site]));
        await removeAll(bucket, keys.filter((k) => !k.endsWith('/total.json')));
      }
    }
    return json({ day: a, sites });
  }
  return fail(404, 'unknown');
}
/** Copia fotos de uma pasta para outra. Devolve, na mesma ordem, o que ficou gravado, ou null para a que não existe. */
async function copyAll(bucket, from, to, names) {
  if (bucket.copyMany) return names.length ? bucket.copyMany(from, to, names) : [];
  return Promise.all(names.map(async (name) => { const photo = await bucket.get(from + name); return photo ? bucket.put(to + name, photo.body, { sha256: name.slice(0, 64) }) : null; }));
}
/**
 * Publicação inteira em um pedido só: 4 bytes com o tamanho da lista, a lista em JSON ({ index, files: [[nome, tamanho]], assets }) e os arquivos em sequência.
 * O servidor da LKS pode fazer no máximo 50 chamadas por vez no plano grátis; um arquivo por chamada não caberia.
 */
async function unpack(env, request, bucket, site) {
  const wrong = { error: 'invalid', status: 400 }, all = new Uint8Array(await request.arrayBuffer());
  if (all.length < 4 || all.length > MAX_FILE) return wrong;
  const size = new DataView(all.buffer).getUint32(0);
  let head = null;
  try { head = JSON.parse(new TextDecoder().decode(all.subarray(4, 4 + size))); } catch (e) { return wrong; }
  const { index, files, assets } = head || {};
  if (!Array.isArray(files) || !Array.isArray(assets) || files.length > 90 || files.length + assets.length > 200 || !files.every((f) => Array.isArray(f) && FILE.test(f[0]) && Number.isSafeInteger(f[1]) && f[1] > 0) || !assets.every((n) => FILE.test(n))) return wrong;
  if (4 + size + files.reduce((n, f) => n + f[1], 0) !== all.length) return wrong;
  if (await crowded(env, bucket, all.length)) return { error: 'storage_full', status: 409 };
  let at = 4 + size;
  const cut = files.map(([name, length]) => { at += length; return [name, all.subarray(at - length, at)]; });
  try {
    const list = cut.map(([name, data]) => [`sites/${site}/files/${name}`, data, name.slice(0, 64)]);
    if (bucket.putMany) { if (list.length) await bucket.putMany(list); } else await Promise.all(list.map(([key, data, sha256]) => bucket.put(key, data, { sha256 })));
  } catch (e) { return { error: 'checksum', status: 422 }; }
  const found = await copyAll(bucket, `assets/${site}/`, `sites/${site}/files/`, assets);
  const lost = assets.filter((_, i) => !found[i]);
  return lost.length ? { error: 'asset_missing', missing: lost, status: 404 } : { index, files: [...files.map((f) => f[0]), ...assets] };
}
/** O sha256 é conferido ao gravar: arquivo corrompido no caminho é recusado. */
async function store(env, request, bucket, key, name) {
  if (Number(request.headers.get('Content-Length')) > MAX_FILE) return fail(413, 'too_large');
  const body = await request.arrayBuffer();
  if (!body.byteLength || body.byteLength > MAX_FILE) return fail(413, 'too_large');
  if (await crowded(env, bucket, body.byteLength)) return fail(409, 'storage_full');
  try { await bucket.put(key, body, { sha256: name.slice(0, 64) }); } catch (e) { return fail(422, 'checksum'); }
  return json({ ok: true, bytes: body.byteLength });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    try {
      /* A administração só existe no endereço próprio dela, nunca nos sites dos clientes. */
      if (url.hostname === env.ADMIN_HOST) return url.pathname.startsWith('/_lks/') ? await admin(request, env, url) : fail(404, 'unknown');
      return await visit(request, env, ctx, url);
    } catch (e) {
      console.error('hospedagem', e && e.message);
      return url.hostname === env.ADMIN_HOST ? fail(500, 'internal') : notice(500, 'Erro temporário', 'Tente de novo em alguns instantes.');
    }
  },
  /* A cada minuto acorda a fila da LKS: publicações, pagamentos, domínios e vencimentos. */
  async scheduled(event, env) {
    if (!env.LKS_URL || !env.CRON_SECRET) return;
    const response = await fetch(`${env.LKS_URL.replace(/\/$/, '')}/api/processar`, { method: 'POST', headers: { Authorization: `Bearer ${env.CRON_SECRET}` } });
    if (!response.ok) console.error('fila', response.status);
  },
};
